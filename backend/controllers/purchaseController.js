
const { sql, getPool } = require("../config/sqlServer");
const crypto = require("crypto");

const adminRoles = ["owner", "admin", "manager"];

// ==========================================
// COMMON HELPERS
// ==========================================

async function getMembership(userId) {
  const pool = await getPool();

  const result = await pool.request()
    .input("userId", sql.BigInt, userId)
    .query(`
      SELECT TOP (1) restaurant_id, branch_id, role
      FROM restaurant_memberships
      WHERE user_id = @userId
        AND status = 'active'
      ORDER BY id ASC
    `);

  return result.recordset[0] || null;
}

function hasAdminAccess(membership) {
  return membership && adminRoles.includes(membership.role);
}

function validId(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function validNumber(value, minimum = 0) {
  return (
    value !== "" &&
    value !== null &&
    value !== undefined &&
    Number.isFinite(Number(value)) &&
    Number(value) >= minimum
  );
}

function money(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function generatePurchaseNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `PUR-${date}-${random}`;
}

async function getBranch(membership, requestedBranchId) {
  const branchId = membership.branch_id || requestedBranchId;

  if (!validId(branchId)) {
    return null;
  }

  const pool = await getPool();

  const result = await pool.request()
    .input("branchId", sql.BigInt, branchId)
    .input("restaurantId", sql.BigInt, membership.restaurant_id)
    .query(`
      SELECT TOP (1) id
      FROM branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
    `);

  return result.recordset[0] || null;
}

function branchCondition(membership) {
  return membership.branch_id == null;
}

// ==========================================
// GET PURCHASES
// GET /api/purchases
// ==========================================

exports.getPurchases = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view purchases."
      });
    }

    const branch = await getBranch(membership, req.query.branchId);

    if (!branch) {
      return res.status(400).json({
        success: false,
        message: "Valid branch not found."
      });
    }

    const pool = await getPool();

    const result = await pool.request()
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branch.id)
      .query(`
        SELECT
          p.id,
          p.purchase_number,
          p.supplier_invoice_number,
          p.purchase_date,
          p.status,
          p.payment_status,
          p.subtotal,
          p.discount_amount,
          p.tax_amount,
          p.grand_total,
          p.amount_paid,
          p.balance_due,
          p.notes,
          p.created_at,
          s.supplier_name,
          s.phone AS supplier_phone
        FROM purchases p
        INNER JOIN suppliers s
          ON s.id = p.supplier_id
          AND s.restaurant_id = p.restaurant_id
        WHERE p.restaurant_id = @restaurantId
          AND p.branch_id = @branchId
        ORDER BY p.id DESC
      `);

    return res.json({
      success: true,
      count: result.recordset.length,
      purchases: result.recordset
    });
  } catch (error) {
    console.error("Get purchases error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve purchases."
    });
  }
};

// ==========================================
// GET PURCHASE DETAILS
// GET /api/purchases/:id
// ==========================================

exports.getPurchaseById = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view purchases."
      });
    }

    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase ID."
      });
    }

    const pool = await getPool();

    const request = pool.request()
      .input("id", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id);

    let branchFilter = "";

    if (!branchCondition(membership)) {
      request.input("branchId", sql.BigInt, membership.branch_id);
      branchFilter = "AND p.branch_id = @branchId";
    }

    const purchaseResult = await request.query(`
      SELECT TOP (1)
        p.*,
        s.supplier_name,
        s.contact_person,
        s.phone AS supplier_phone,
        s.email AS supplier_email,
        s.gst_number,
        s.address AS supplier_address
      FROM purchases p
      INNER JOIN suppliers s
        ON s.id = p.supplier_id
        AND s.restaurant_id = p.restaurant_id
      WHERE p.id = @id
        AND p.restaurant_id = @restaurantId
        ${branchFilter}
    `);

    if (!purchaseResult.recordset.length) {
      return res.status(404).json({
        success: false,
        message: "Purchase not found."
      });
    }

    const purchase = purchaseResult.recordset[0];

    const itemsResult = await pool.request()
      .input("purchaseId", sql.BigInt, purchase.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, purchase.branch_id)
      .query(`
        SELECT *
        FROM purchase_items
        WHERE purchase_id = @purchaseId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id ASC
      `);

    const paymentsResult = await pool.request()
      .input("purchaseId", sql.BigInt, purchase.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, purchase.branch_id)
      .query(`
        SELECT *
        FROM purchase_payments
        WHERE purchase_id = @purchaseId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id DESC
      `);

    return res.json({
      success: true,
      purchase,
      items: itemsResult.recordset,
      payments: paymentsResult.recordset
    });
  } catch (error) {
    console.error("Get purchase details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve purchase details."
    });
  }
};

// ==========================================
// CREATE DRAFT PURCHASE
// POST /api/purchases
// ==========================================

exports.createPurchase = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to create purchases."
      });
    }

    const {
      branch_id,
      supplier_id,
      supplier_invoice_number,
      purchase_date,
      discount_amount = 0,
      notes,
      items
    } = req.body;

    const branch = await getBranch(membership, branch_id);

    if (!branch) {
      return res.status(400).json({
        success: false,
        message: "Valid branch is required."
      });
    }

    if (!validId(supplier_id)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid supplier."
      });
    }

    if (
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Add between 1 and 200 purchase items."
      });
    }

    if (!validNumber(discount_amount)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase discount."
      });
    }

    const date = purchase_date || new Date().toISOString().slice(0, 10);

    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase date."
      });
    }

    if (
      supplier_invoice_number != null &&
      (typeof supplier_invoice_number !== "string" ||
        supplier_invoice_number.length > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Supplier invoice number is too long."
      });
    }

    if (
      notes != null &&
      (typeof notes !== "string" || notes.length > 5000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase notes."
      });
    }

    const pool = await getPool();

    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const supplierResult = await new sql.Request(transaction)
      .input("supplierId", sql.BigInt, supplier_id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        SELECT TOP (1) id
        FROM suppliers WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @supplierId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!supplierResult.recordset.length) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Supplier not found or inactive."
      });
    }

    let subtotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    const preparedItems = [];

    for (const item of items) {
      if (
        !item ||
        !validId(item.inventory_item_id) ||
        !validNumber(item.quantity, 0.001) ||
        !validNumber(item.unit_cost) ||
        !validNumber(item.gst_rate ?? 0) ||
        !validNumber(item.discount_amount ?? 0)
      ) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: "One or more purchase items contain invalid values."
        });
      }

      const quantity = Number(item.quantity);
      const unitCost = money(item.unit_cost);
      const gstRate = Number(item.gst_rate || 0);
      const itemDiscount = money(item.discount_amount || 0);

      if (
        quantity > 1000000000 ||
        unitCost > 1000000000 ||
        gstRate > 100 ||
        itemDiscount > money(quantity * unitCost)
      ) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: "Purchase item values exceed allowed limits."
        });
      }

      const inventoryResult = await new sql.Request(transaction)
        .input("itemId", sql.BigInt, item.inventory_item_id)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT TOP (1) id, item_name, unit
          FROM inventory_items WITH (UPDLOCK, HOLDLOCK)
          WHERE id = @itemId
            AND restaurant_id = @restaurantId
            AND is_active = 1
        `);

      if (!inventoryResult.recordset.length) {
        await transaction.rollback();

        return res.status(400).json({
          success: false,
          message: `Inventory item ${item.inventory_item_id} not found or inactive.`
        });
      }

      const inventoryItem = inventoryResult.recordset[0];

      const grossAmount = money(quantity * unitCost);
      const taxableAmount = money(grossAmount - itemDiscount);
      const taxAmount = money(taxableAmount * gstRate / 100);
      const lineTotal = money(taxableAmount + taxAmount);

      subtotal = money(subtotal + grossAmount);
      totalDiscount = money(totalDiscount + itemDiscount);
      totalTax = money(totalTax + taxAmount);

      preparedItems.push({
        inventory_item_id: inventoryItem.id,
        item_name: inventoryItem.item_name,
        quantity,
        unit: inventoryItem.unit,
        unit_cost: unitCost,
        gst_rate: gstRate,
        discount_amount: itemDiscount,
        taxable_amount: taxableAmount,
        tax_amount: taxAmount,
        line_total: lineTotal
      });
    }

    const purchaseDiscount = money(discount_amount);

    if (purchaseDiscount > money(subtotal - totalDiscount)) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Purchase discount cannot exceed the amount after item discounts."
      });
    }

    const grandTotal = money(
      subtotal - totalDiscount - purchaseDiscount + totalTax
    );

    const purchaseNumber = generatePurchaseNumber();

    const purchaseResult = await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, branch.id)
      .input("supplierId", sql.BigInt, supplier_id)
      .input("purchaseNumber", sql.NVarChar(60), purchaseNumber)
      .input(
        "invoiceNumber",
        sql.NVarChar(100),
        supplier_invoice_number || null
      )
      .input("purchaseDate", sql.Date, date)
      .input("subtotal", sql.Decimal(18, 2), subtotal)
      .input(
        "discount",
        sql.Decimal(18, 2),
        money(totalDiscount + purchaseDiscount)
      )
      .input("tax", sql.Decimal(18, 2), totalTax)
      .input("grandTotal", sql.Decimal(18, 2), grandTotal)
      .input("balance", sql.Decimal(18, 2), grandTotal)
      .input("notes", sql.NVarChar(5000), notes || null)
      .input("userId", sql.BigInt, req.user.userId)
      .query(`
        INSERT INTO purchases (
          restaurant_id,
          branch_id,
          supplier_id,
          purchase_number,
          supplier_invoice_number,
          purchase_date,
          status,
          payment_status,
          subtotal,
          discount_amount,
          tax_amount,
          grand_total,
          amount_paid,
          balance_due,
          notes,
          created_by_user_id
        )
        OUTPUT INSERTED.id
        VALUES (
          @restaurantId,
          @branchId,
          @supplierId,
          @purchaseNumber,
          @invoiceNumber,
          @purchaseDate,
          'DRAFT',
          'UNPAID',
          @subtotal,
          @discount,
          @tax,
          @grandTotal,
          0,
          @balance,
          @notes,
          @userId
        )
      `);

    const purchaseId = purchaseResult.recordset[0].id;

    for (const item of preparedItems) {
      await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, branch.id)
        .input("purchaseId", sql.BigInt, purchaseId)
        .input("itemId", sql.BigInt, item.inventory_item_id)
        .input("itemName", sql.NVarChar(150), item.item_name)
        .input("quantity", sql.Decimal(18, 3), item.quantity)
        .input("unit", sql.NVarChar(30), item.unit)
        .input("unitCost", sql.Decimal(18, 2), item.unit_cost)
        .input("gstRate", sql.Decimal(8, 2), item.gst_rate)
        .input("discount", sql.Decimal(18, 2), item.discount_amount)
        .input("taxable", sql.Decimal(18, 2), item.taxable_amount)
        .input("tax", sql.Decimal(18, 2), item.tax_amount)
        .input("lineTotal", sql.Decimal(18, 2), item.line_total)
        .query(`
          INSERT INTO purchase_items (
            restaurant_id,
            branch_id,
            purchase_id,
            inventory_item_id,
            item_name,
            quantity,
            unit,
            unit_cost,
            gst_rate,
            discount_amount,
            taxable_amount,
            tax_amount,
            line_total
          )
          VALUES (
            @restaurantId,
            @branchId,
            @purchaseId,
            @itemId,
            @itemName,
            @quantity,
            @unit,
            @unitCost,
            @gstRate,
            @discount,
            @taxable,
            @tax,
            @lineTotal
          )
        `);
    }

    await transaction.commit();

    return res.status(201).json({
      success: true,
      message: "Draft purchase created successfully.",
      purchase_id: purchaseId,
      purchase_number: purchaseNumber,
      subtotal,
      discount_amount: money(totalDiscount + purchaseDiscount),
      tax_amount: totalTax,
      grand_total: grandTotal,
      status: "DRAFT"
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (_) {}
    }

    console.error("Create purchase error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create purchase."
    });
  }
};

// ==========================================
// RECEIVE PURCHASE AND UPDATE STOCK
// POST /api/purchases/:id/receive
// ==========================================

exports.receivePurchase = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to receive purchases."
      });
    }

    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase ID."
      });
    }

    const pool = await getPool();

    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const purchaseRequest = new sql.Request(transaction)
      .input("id", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id);

    let branchFilter = "";

    if (!branchCondition(membership)) {
      purchaseRequest.input("branchId", sql.BigInt, membership.branch_id);
      branchFilter = "AND branch_id = @branchId";
    }

    const purchaseResult = await purchaseRequest.query(`
      SELECT TOP (1) *
      FROM purchases WITH (UPDLOCK, HOLDLOCK)
      WHERE id = @id
        AND restaurant_id = @restaurantId
        ${branchFilter}
    `);

    if (!purchaseResult.recordset.length) {
      await transaction.rollback();

      return res.status(404).json({
        success: false,
        message: "Purchase not found."
      });
    }

    const purchase = purchaseResult.recordset[0];

    if (purchase.status !== "DRAFT") {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Only draft purchases can be received. This purchase may already have been received."
      });
    }

    const itemsResult = await new sql.Request(transaction)
      .input("purchaseId", sql.BigInt, purchase.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, purchase.branch_id)
      .query(`
        SELECT *
        FROM purchase_items WITH (UPDLOCK, HOLDLOCK)
        WHERE purchase_id = @purchaseId
          AND restaurant_id = @restaurantId
          AND branch_id = @branchId
        ORDER BY id ASC
      `);

    const items = itemsResult.recordset;

    if (!items.length) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "This purchase has no items."
      });
    }

    for (const item of items) {
      const inventoryResult = await new sql.Request(transaction)
        .input("itemId", sql.BigInt, item.inventory_item_id)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          SELECT TOP (1) id, minimum_stock
          FROM inventory_items WITH (UPDLOCK, HOLDLOCK)
          WHERE id = @itemId
            AND restaurant_id = @restaurantId
            AND is_active = 1
        `);

      if (!inventoryResult.recordset.length) {
        throw new Error(
          `Inventory item ${item.inventory_item_id} is unavailable.`
        );
      }

      const inventoryItem = inventoryResult.recordset[0];

      const stockResult = await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, purchase.branch_id)
        .input("itemId", sql.BigInt, item.inventory_item_id)
        .query(`
          SELECT TOP (1) *
          FROM branch_inventory WITH (UPDLOCK, HOLDLOCK)
          WHERE restaurant_id = @restaurantId
            AND branch_id = @branchId
            AND inventory_item_id = @itemId
        `);

      let quantityBefore = 0;
      let averageCostBefore = 0;
      let stockId = null;

      if (stockResult.recordset.length) {
        const stock = stockResult.recordset[0];
        stockId = stock.id;
        quantityBefore = Number(stock.current_quantity || 0);
        averageCostBefore = Number(stock.average_cost || 0);
      }

      const quantityAdded = Number(item.quantity);
      const quantityAfter = Number(
        (quantityBefore + quantityAdded).toFixed(3)
      );

      const newAverageCost = quantityAfter > 0
        ? money(
            (
              quantityBefore * averageCostBefore +
              quantityAdded * Number(item.unit_cost)
            ) / quantityAfter
          )
        : Number(item.unit_cost);

      if (stockId !== null) {
        await new sql.Request(transaction)
          .input("id", sql.BigInt, stockId)
          .input("restaurantId", sql.BigInt, membership.restaurant_id)
          .input("branchId", sql.BigInt, purchase.branch_id)
          .input("quantity", sql.Decimal(18, 3), quantityAfter)
          .input("averageCost", sql.Decimal(18, 2), newAverageCost)
          .query(`
            UPDATE branch_inventory
            SET current_quantity = @quantity,
                average_cost = @averageCost,
                is_active = 1
            WHERE id = @id
              AND restaurant_id = @restaurantId
              AND branch_id = @branchId
          `);
      } else {
        await new sql.Request(transaction)
          .input("restaurantId", sql.BigInt, membership.restaurant_id)
          .input("branchId", sql.BigInt, purchase.branch_id)
          .input("itemId", sql.BigInt, item.inventory_item_id)
          .input("quantity", sql.Decimal(18, 3), quantityAfter)
          .input("reorderLevel", sql.Decimal(18, 3), inventoryItem.minimum_stock)
          .input("averageCost", sql.Decimal(18, 2), newAverageCost)
          .query(`
            INSERT INTO branch_inventory (
              restaurant_id,
              branch_id,
              inventory_item_id,
              current_quantity,
              reorder_level,
              average_cost,
              is_active
            )
            VALUES (
              @restaurantId,
              @branchId,
              @itemId,
              @quantity,
              @reorderLevel,
              @averageCost,
              1
            )
          `);
      }

      await new sql.Request(transaction)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .input("branchId", sql.BigInt, purchase.branch_id)
        .input("itemId", sql.BigInt, item.inventory_item_id)
        .input("quantity", sql.Decimal(18, 3), quantityAdded)
        .input("before", sql.Decimal(18, 3), quantityBefore)
        .input("after", sql.Decimal(18, 3), quantityAfter)
        .input("unitCost", sql.Decimal(18, 2), item.unit_cost)
        .input("purchaseId", sql.BigInt, purchase.id)
        .input(
          "notes",
          sql.NVarChar(500),
          `Purchase received: ${purchase.purchase_number}`
        )
        .input("userId", sql.BigInt, req.user.userId)
        .query(`
          INSERT INTO stock_transactions (
            restaurant_id,
            branch_id,
            inventory_item_id,
            transaction_type,
            quantity,
            quantity_before,
            quantity_after,
            unit_cost,
            reference_type,
            reference_id,
            notes,
            created_by_user_id
          )
          VALUES (
            @restaurantId,
            @branchId,
            @itemId,
            'PURCHASE',
            @quantity,
            @before,
            @after,
            @unitCost,
            'PURCHASE',
            @purchaseId,
            @notes,
            @userId
          )
        `);

      await new sql.Request(transaction)
        .input("unitCost", sql.Decimal(18, 2), item.unit_cost)
        .input("itemId", sql.BigInt, item.inventory_item_id)
        .input("restaurantId", sql.BigInt, membership.restaurant_id)
        .query(`
          UPDATE inventory_items
          SET purchase_price = @unitCost
          WHERE id = @itemId
            AND restaurant_id = @restaurantId
        `);
    }

    await new sql.Request(transaction)
      .input("id", sql.BigInt, purchase.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE purchases
        SET status = 'RECEIVED',
            received_at = SYSDATETIME()
        WHERE id = @id
          AND restaurant_id = @restaurantId
          AND status = 'DRAFT'
      `);

    await transaction.commit();

    return res.json({
      success: true,
      message: "Purchase received and inventory stock updated successfully.",
      purchase_id: purchase.id,
      status: "RECEIVED"
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (_) {}
    }

    console.error("Receive purchase error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to receive purchase. No stock changes were committed."
    });
  }
};

// ==========================================
// RECORD PURCHASE PAYMENT
// POST /api/purchases/:id/payments
// ==========================================

exports.addPurchasePayment = async (req, res) => {
  let transaction;

  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to record payments."
      });
    }

    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase ID."
      });
    }

    const {
      payment_method,
      amount,
      payment_date,
      transaction_reference,
      payment_notes
    } = req.body;

    const allowedMethods = [
      "CASH",
      "UPI",
      "CARD",
      "BANK_TRANSFER",
      "CHEQUE",
      "OTHER"
    ];

    if (!allowedMethods.includes(payment_method)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method."
      });
    }

    if (!validNumber(amount, 0.01)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid payment amount."
      });
    }

    if (
      transaction_reference != null &&
      (typeof transaction_reference !== "string" ||
        transaction_reference.length > 150)
    ) {
      return res.status(400).json({
        success: false,
        message: "Transaction reference is too long."
      });
    }

    if (
      payment_notes != null &&
      (typeof payment_notes !== "string" ||
        payment_notes.length > 5000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment notes."
      });
    }

    const paymentAmount = money(amount);
    const pool = await getPool();

    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    const purchaseRequest = new sql.Request(transaction)
      .input("id", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id);

    let branchFilter = "";

    if (!branchCondition(membership)) {
      purchaseRequest.input("branchId", sql.BigInt, membership.branch_id);
      branchFilter = "AND branch_id = @branchId";
    }

    const purchaseResult = await purchaseRequest.query(`
      SELECT TOP (1) *
      FROM purchases WITH (UPDLOCK, HOLDLOCK)
      WHERE id = @id
        AND restaurant_id = @restaurantId
        ${branchFilter}
    `);

    if (!purchaseResult.recordset.length) {
      await transaction.rollback();

      return res.status(404).json({
        success: false,
        message: "Purchase not found."
      });
    }

    const purchase = purchaseResult.recordset[0];

    if (purchase.status !== "RECEIVED") {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Payments can only be recorded for received purchases."
      });
    }

    const balanceDue = Number(purchase.balance_due);

    if (paymentAmount > balanceDue) {
      await transaction.rollback();

      return res.status(400).json({
        success: false,
        message: "Payment cannot exceed the outstanding balance."
      });
    }

    const newAmountPaid = money(
      Number(purchase.amount_paid) + paymentAmount
    );

    const newBalance = money(
      Number(purchase.grand_total) - newAmountPaid
    );

    const paymentStatus = newBalance <= 0
      ? "PAID"
      : newAmountPaid > 0
        ? "PARTIAL"
        : "UNPAID";

    await new sql.Request(transaction)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .input("branchId", sql.BigInt, purchase.branch_id)
      .input("purchaseId", sql.BigInt, purchase.id)
      .input("method", sql.NVarChar(30), payment_method)
      .input("amount", sql.Decimal(18, 2), paymentAmount)
      .input("paymentDate", sql.DateTime2, payment_date || new Date())
      .input(
        "reference",
        sql.NVarChar(150),
        transaction_reference || null
      )
      .input("notes", sql.NVarChar(5000), payment_notes || null)
      .input("userId", sql.BigInt, req.user.userId)
      .query(`
        INSERT INTO purchase_payments (
          restaurant_id,
          branch_id,
          purchase_id,
          payment_method,
          amount,
          payment_date,
          transaction_reference,
          payment_notes,
          received_by_user_id
        )
        VALUES (
          @restaurantId,
          @branchId,
          @purchaseId,
          @method,
          @amount,
          @paymentDate,
          @reference,
          @notes,
          @userId
        )
      `);

    await new sql.Request(transaction)
      .input("amountPaid", sql.Decimal(18, 2), newAmountPaid)
      .input("balance", sql.Decimal(18, 2), newBalance)
      .input("paymentStatus", sql.NVarChar(30), paymentStatus)
      .input("purchaseId", sql.BigInt, purchase.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id)
      .query(`
        UPDATE purchases
        SET amount_paid = @amountPaid,
            balance_due = @balance,
            payment_status = @paymentStatus
        WHERE id = @purchaseId
          AND restaurant_id = @restaurantId
      `);

    await transaction.commit();

    return res.json({
      success: true,
      message: "Purchase payment recorded successfully.",
      amount_paid: newAmountPaid,
      balance_due: newBalance,
      payment_status: paymentStatus
    });
  } catch (error) {
    if (transaction) {
      try {
        await transaction.rollback();
      } catch (_) {}
    }

    console.error("Purchase payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to record purchase payment."
    });
  }
};

// ==========================================
// CANCEL DRAFT PURCHASE
// POST /api/purchases/:id/cancel
// ==========================================

exports.cancelPurchase = async (req, res) => {
  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to cancel purchases."
      });
    }

    if (!validId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid purchase ID."
      });
    }

    const pool = await getPool();

    const request = pool.request()
      .input("id", sql.BigInt, req.params.id)
      .input("restaurantId", sql.BigInt, membership.restaurant_id);

    let branchFilter = "";

    if (!branchCondition(membership)) {
      request.input("branchId", sql.BigInt, membership.branch_id);
      branchFilter = "AND branch_id = @branchId";
    }

    const result = await request.query(`
      UPDATE purchases
      SET status = 'CANCELLED'
      WHERE id = @id
        AND restaurant_id = @restaurantId
        ${branchFilter}
        AND status = 'DRAFT'
    `);

    if (!result.rowsAffected[0]) {
      return res.status(400).json({
        success: false,
        message: "Purchase not found or cannot be cancelled. Only draft purchases can be cancelled."
      });
    }

    return res.json({
      success: true,
      message: "Draft purchase cancelled successfully."
    });
  } catch (error) {
    console.error("Cancel purchase error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to cancel purchase."
    });
  }
};
