const db = require("../config/db");
const crypto = require("crypto");

const adminRoles = ["owner", "admin", "manager"];

// ==========================================
// COMMON HELPERS
// ==========================================

async function getMembership(userId) {
  const [rows] = await db.execute(
    `SELECT restaurant_id, branch_id, role
     FROM restaurant_memberships
     WHERE user_id = ? AND status = 'active'
     ORDER BY id ASC
     LIMIT 1`,
    [userId]
  );

  return rows[0] || null;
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

  const [branches] = await db.execute(
    `SELECT id
     FROM branches
     WHERE id = ? AND restaurant_id = ?`,
    [branchId, membership.restaurant_id]
  );

  return branches[0] || null;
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

    const [purchases] = await db.execute(
      `SELECT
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
       WHERE p.restaurant_id = ?
         AND p.branch_id = ?
       ORDER BY p.id DESC`,
      [membership.restaurant_id, branch.id]
    );

    return res.json({
      success: true,
      count: purchases.length,
      purchases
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

    const [purchases] = await db.execute(
      `SELECT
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
       WHERE p.id = ?
         AND p.restaurant_id = ?
         AND (? IS NULL OR p.branch_id = ?)
       LIMIT 1`,
      [
        req.params.id,
        membership.restaurant_id,
        membership.branch_id,
        membership.branch_id
      ]
    );

    if (!purchases.length) {
      return res.status(404).json({
        success: false,
        message: "Purchase not found."
      });
    }

    const purchase = purchases[0];

    const [items] = await db.execute(
      `SELECT *
       FROM purchase_items
       WHERE purchase_id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       ORDER BY id ASC`,
      [
        purchase.id,
        membership.restaurant_id,
        purchase.branch_id
      ]
    );

    const [payments] = await db.execute(
      `SELECT *
       FROM purchase_payments
       WHERE purchase_id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       ORDER BY id DESC`,
      [
        purchase.id,
        membership.restaurant_id,
        purchase.branch_id
      ]
    );

    return res.json({
      success: true,
      purchase,
      items,
      payments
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
  let connection;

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

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Verify supplier belongs to this restaurant.
    const [suppliers] = await connection.execute(
      `SELECT id
       FROM suppliers
       WHERE id = ?
         AND restaurant_id = ?
         AND is_active = 1
       FOR UPDATE`,
      [supplier_id, membership.restaurant_id]
    );

    if (!suppliers.length) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Supplier not found or inactive."
      });
    }

    let subtotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    const preparedItems = [];

    // Validate items and calculate totals.
    for (const item of items) {
      if (
        !item ||
        !validId(item.inventory_item_id) ||
        !validNumber(item.quantity, 0.001) ||
        !validNumber(item.unit_cost) ||
        !validNumber(item.gst_rate ?? 0) ||
        !validNumber(item.discount_amount ?? 0)
      ) {
        await connection.rollback();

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
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: "Purchase item values exceed allowed limits."
        });
      }

      const [inventoryItems] = await connection.execute(
        `SELECT id, item_name, unit
         FROM inventory_items
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1
         FOR UPDATE`,
        [item.inventory_item_id, membership.restaurant_id]
      );

      if (!inventoryItems.length) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: `Inventory item ${item.inventory_item_id} not found or inactive.`
        });
      }

      const inventoryItem = inventoryItems[0];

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
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Purchase discount cannot exceed the amount after item discounts."
      });
    }

    const grandTotal = money(
      subtotal - totalDiscount - purchaseDiscount + totalTax
    );

    // Generate purchase number ONCE.
    const purchaseNumber = generatePurchaseNumber();

    const [result] = await connection.execute(
      `INSERT INTO purchases (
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
       ) VALUES (?, ?, ?, ?, ?, ?, 'DRAFT', 'UNPAID',
                 ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        membership.restaurant_id,
        branch.id,
        supplier_id,
        purchaseNumber,
        supplier_invoice_number || null,
        date,
        subtotal,
        money(totalDiscount + purchaseDiscount),
        totalTax,
        grandTotal,
        grandTotal,
        notes || null,
        req.user.userId
      ]
    );

    const purchaseId = result.insertId;

    // Insert purchase items.
    for (const item of preparedItems) {
      await connection.execute(
        `INSERT INTO purchase_items (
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
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          membership.restaurant_id,
          branch.id,
          purchaseId,
          item.inventory_item_id,
          item.item_name,
          item.quantity,
          item.unit,
          item.unit_cost,
          item.gst_rate,
          item.discount_amount,
          item.taxable_amount,
          item.tax_amount,
          item.line_total
        ]
      );
    }

    await connection.commit();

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
    if (connection) {
      await connection.rollback();
    }

    console.error("Create purchase error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create purchase."
    });
  } finally {
    if (connection) connection.release();
  }
};

// ==========================================
// RECEIVE PURCHASE AND UPDATE STOCK
// POST /api/purchases/:id/receive
// ==========================================

exports.receivePurchase = async (req, res) => {
  let connection;

  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to receive purchases."
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    // Lock purchase to prevent duplicate receiving.
    const [purchases] = await connection.execute(
      `SELECT *
       FROM purchases
       WHERE id = ?
         AND restaurant_id = ?
         AND (? IS NULL OR branch_id = ?)
       FOR UPDATE`,
      [
        req.params.id,
        membership.restaurant_id,
        membership.branch_id,
        membership.branch_id
      ]
    );

    if (!purchases.length) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Purchase not found."
      });
    }

    const purchase = purchases[0];

    if (purchase.status !== "DRAFT") {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Only draft purchases can be received. This purchase may already have been received."
      });
    }

    const [items] = await connection.execute(
      `SELECT *
       FROM purchase_items
       WHERE purchase_id = ?
         AND restaurant_id = ?
         AND branch_id = ?
       FOR UPDATE`,
      [
        purchase.id,
        membership.restaurant_id,
        purchase.branch_id
      ]
    );

    if (!items.length) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "This purchase has no items."
      });
    }

    // Update stock for each purchase item.
    for (const item of items) {
      const [inventoryItems] = await connection.execute(
        `SELECT id, minimum_stock
         FROM inventory_items
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1
         FOR UPDATE`,
        [item.inventory_item_id, membership.restaurant_id]
      );

      if (!inventoryItems.length) {
        throw new Error(
          `Inventory item ${item.inventory_item_id} is unavailable.`
        );
      }

      const [stockRows] = await connection.execute(
        `SELECT *
         FROM branch_inventory
         WHERE restaurant_id = ?
           AND branch_id = ?
           AND inventory_item_id = ?
         FOR UPDATE`,
        [
          membership.restaurant_id,
          purchase.branch_id,
          item.inventory_item_id
        ]
      );

      let quantityBefore = 0;
      let averageCostBefore = 0;

      if (stockRows.length) {
        quantityBefore = Number(stockRows[0].current_quantity);
        averageCostBefore = Number(stockRows[0].average_cost);
      }

      const quantityAdded = Number(item.quantity);

      const quantityAfter = Number(
        (quantityBefore + quantityAdded).toFixed(3)
      );

      // Calculate weighted average purchase cost.
      const newAverageCost = money(
        (
          quantityBefore * averageCostBefore +
          quantityAdded * Number(item.unit_cost)
        ) / quantityAfter
      );

      if (stockRows.length) {
        await connection.execute(
          `UPDATE branch_inventory
           SET current_quantity = ?,
               average_cost = ?,
               is_active = 1
           WHERE id = ?
             AND restaurant_id = ?
             AND branch_id = ?`,
          [
            quantityAfter,
            newAverageCost,
            stockRows[0].id,
            membership.restaurant_id,
            purchase.branch_id
          ]
        );
      } else {
        await connection.execute(
          `INSERT INTO branch_inventory (
              restaurant_id,
              branch_id,
              inventory_item_id,
              current_quantity,
              reorder_level,
              average_cost,
              is_active
           ) VALUES (?, ?, ?, ?, ?, ?, 1)`,
          [
            membership.restaurant_id,
            purchase.branch_id,
            item.inventory_item_id,
            quantityAfter,
            inventoryItems[0].minimum_stock,
            newAverageCost
          ]
        );
      }

      // Record stock transaction.
      await connection.execute(
        `INSERT INTO stock_transactions (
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
         ) VALUES (?, ?, ?, 'PURCHASE', ?, ?, ?, ?, 'PURCHASE', ?, ?, ?)`,
        [
          membership.restaurant_id,
          purchase.branch_id,
          item.inventory_item_id,
          quantityAdded,
          quantityBefore,
          quantityAfter,
          item.unit_cost,
          purchase.id,
          `Purchase received: ${purchase.purchase_number}`,
          req.user.userId
        ]
      );

      // Update inventory item's default purchase price.
      await connection.execute(
        `UPDATE inventory_items
         SET purchase_price = ?
         WHERE id = ? AND restaurant_id = ?`,
        [
          item.unit_cost,
          item.inventory_item_id,
          membership.restaurant_id
        ]
      );
    }

    // Mark purchase as received.
    await connection.execute(
      `UPDATE purchases
       SET status = 'RECEIVED',
           received_at = NOW()
       WHERE id = ?
         AND restaurant_id = ?
         AND status = 'DRAFT'`,
      [purchase.id, membership.restaurant_id]
    );

    await connection.commit();

    return res.json({
      success: true,
      message: "Purchase received and inventory stock updated successfully.",
      purchase_id: purchase.id,
      status: "RECEIVED"
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Receive purchase error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to receive purchase. No stock changes were committed."
    });
  } finally {
    if (connection) connection.release();
  }
};

// ==========================================
// RECORD PURCHASE PAYMENT
// POST /api/purchases/:id/payments
// ==========================================

exports.addPurchasePayment = async (req, res) => {
  let connection;

  try {
    const membership = await getMembership(req.user.userId);

    if (!hasAdminAccess(membership)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to record payments."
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

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [purchases] = await connection.execute(
      `SELECT *
       FROM purchases
       WHERE id = ?
         AND restaurant_id = ?
         AND (? IS NULL OR branch_id = ?)
       FOR UPDATE`,
      [
        req.params.id,
        membership.restaurant_id,
        membership.branch_id,
        membership.branch_id
      ]
    );

    if (!purchases.length) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Purchase not found."
      });
    }

    const purchase = purchases[0];

    if (purchase.status !== "RECEIVED") {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Payments can only be recorded for received purchases."
      });
    }

    const balanceDue = Number(purchase.balance_due);

    if (paymentAmount > balanceDue) {
      await connection.rollback();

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

    const paymentStatus =
      newBalance <= 0
        ? "PAID"
        : newAmountPaid > 0
          ? "PARTIAL"
          : "UNPAID";

    await connection.execute(
      `INSERT INTO purchase_payments (
          restaurant_id,
          branch_id,
          purchase_id,
          payment_method,
          amount,
          payment_date,
          transaction_reference,
          payment_notes,
          received_by_user_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        membership.restaurant_id,
        purchase.branch_id,
        purchase.id,
        payment_method,
        paymentAmount,
        payment_date || new Date(),
        transaction_reference || null,
        payment_notes || null,
        req.user.userId
      ]
    );

    await connection.execute(
      `UPDATE purchases
       SET amount_paid = ?,
           balance_due = ?,
           payment_status = ?
       WHERE id = ?
         AND restaurant_id = ?`,
      [
        newAmountPaid,
        newBalance,
        paymentStatus,
        purchase.id,
        membership.restaurant_id
      ]
    );

    await connection.commit();

    return res.json({
      success: true,
      message: "Purchase payment recorded successfully.",
      amount_paid: newAmountPaid,
      balance_due: newBalance,
      payment_status: paymentStatus
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Purchase payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to record purchase payment."
    });
  } finally {
    if (connection) connection.release();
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

    const [result] = await db.execute(
      `UPDATE purchases
       SET status = 'CANCELLED'
       WHERE id = ?
         AND restaurant_id = ?
         AND (? IS NULL OR branch_id = ?)
         AND status = 'DRAFT'`,
      [
        req.params.id,
        membership.restaurant_id,
        membership.branch_id,
        membership.branch_id
      ]
    );

    if (!result.affectedRows) {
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