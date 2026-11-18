const db = require("../config/db");

const {
    recordIncome,
    recordExpense,
    createJournalEntry,
    recordAccountFunding,
    transferBetweenAccounts
} = require("../services/accountingService");

// Validate a real calendar date in YYYY-MM-DD format.
const validDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
};

// Verify that the branch belongs to the selected restaurant.
async function verifyBranch(connection, restaurantId, branchId) {
    if (!Number.isSafeInteger(branchId) || branchId <= 0) {
        throw new Error("Invalid branch selected.");
    }

    const [rows] = await connection.execute(
        `SELECT id, branch_name
         FROM branches
         WHERE id = ?
           AND restaurant_id = ?
           AND is_active = 1
         LIMIT 1`,
        [branchId, restaurantId]
    );

    if (!rows.length) {
        throw new Error("Invalid branch selected.");
    }

    return rows[0];
}

// Consistent API error handling.
function sendError(res, error) {
    console.error("Finance controller:", error);

    const message = String(error.message || "");

    const knownErrors = [
        "Invalid branch selected.",
        "Bank or cash account not found.",
        "Income amount must be greater than zero.",
        "Expense amount must be greater than zero.",
        "Funding amount must be greater than zero.",
        "Transfer amount must be greater than zero.",
        "Choose a supported funding source.",
        "Select two different bank/cash accounts.",
        "Invalid transaction amount.",
        "Invalid branch.",
        "Missing or invalid journal entry details.",
        "At least two journal lines are required.",
        "Invalid journal line.",
        "A line cannot contain both debit and credit.",
        "Journal line amount cannot be zero.",
        "Debit and credit amounts are not balanced.",
        "Journal account is required.",
        "Invalid accounting account.",
        "Invalid branch bank/cash account.",
        "Bank account does not match its linked ledger account.",
        "Unable to post journal entry."
    ];

    const isKnownError =
        knownErrors.includes(message) ||
        (message.startsWith("Account ") && message.endsWith(" not found.")) ||
        message.startsWith("Ledger account ");

    return res.status(isKnownError ? 400 : 500).json({
        success: false,
        message: isKnownError
            ? message
            : "Finance operation failed."
    });
}

// GET /api/finance/branches/:branchId/overview
exports.getOverview = async (req, res) => {
    let connection;

    try {
        connection = await db.getConnection();

        const { restaurantId } = req.finance;
        const branchId = Number(req.params.branchId);

        await verifyBranch(connection, restaurantId, branchId);

        // Load bank and cash accounts with their ledger movements.
        const [accounts] = await connection.execute(
            `SELECT
                b.id,
                b.account_name,
                b.account_kind,
                b.bank_name,
                b.opening_balance,
                b.opening_balance_date,
                c.account_code,
                c.account_name AS ledger_account_name,
                COALESCE(
                    SUM(
                        CASE
                            WHEN je.status = 'POSTED'
                            THEN jl.debit_amount - jl.credit_amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS ledger_movement
             FROM bank_accounts b
             INNER JOIN chart_of_accounts c
                ON c.id = b.linked_chart_account_id
             LEFT JOIN journal_entry_lines jl
                ON jl.bank_account_id = b.id
             LEFT JOIN journal_entries je
                ON je.id = jl.journal_entry_id
               AND je.restaurant_id = b.restaurant_id
               AND je.branch_id = b.branch_id
             WHERE b.restaurant_id = ?
               AND b.branch_id = ?
               AND b.is_active = 1
             GROUP BY
                b.id,
                b.account_name,
                b.account_kind,
                b.bank_name,
                b.opening_balance,
                b.opening_balance_date,
                c.account_code,
                c.account_name
             ORDER BY b.account_kind, b.account_name`,
            [restaurantId, branchId]
        );

        /*
         * Opening balances are already posted to the journal ledger
         * when a bank/cash account is created.
         *
         * Therefore, current_balance must use ledger_movement only.
         * Do not add opening_balance again.
         */
        const bankAccounts = accounts.map((account) => ({
            ...account,
            current_balance: Number(
                Number(account.ledger_movement).toFixed(2)
            )
        }));

        const totalBalance = bankAccounts.reduce(
            (sum, account) => sum + account.current_balance,
            0
        );

        // Calculate income and expenses from POSTED journal entries.
        const [profitRows] = await connection.execute(
            `SELECT
                COALESCE(
                    SUM(
                        CASE
                            WHEN c.account_type = 'INCOME'
                            THEN jl.credit_amount - jl.debit_amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS total_income,

                COALESCE(
                    SUM(
                        CASE
                            WHEN c.account_type = 'EXPENSE'
                            THEN jl.debit_amount - jl.credit_amount
                            ELSE 0
                        END
                    ),
                    0
                ) AS total_expenses

             FROM journal_entry_lines jl

             INNER JOIN journal_entries je
                ON je.id = jl.journal_entry_id

             INNER JOIN chart_of_accounts c
                ON c.id = jl.account_id

             WHERE je.restaurant_id = ?
               AND je.branch_id = ?
               AND je.status = 'POSTED'`,
            [restaurantId, branchId]
        );

        const income = Number(profitRows[0].total_income);
        const expenses = Number(profitRows[0].total_expenses);

        return res.json({
            success: true,
            data: {
                branchId,
                bankAccounts,
                totalBalance: Number(totalBalance.toFixed(2)),
                totalIncome: Number(income.toFixed(2)),
                totalExpenses: Number(expenses.toFixed(2)),
                netProfit: Number((income - expenses).toFixed(2))
            }
        });

    } catch (error) {
        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// GET /api/finance/branches/:branchId/bank-accounts
exports.getBankAccounts = async (req, res) => {
    let connection;

    try {
        connection = await db.getConnection();

        const { restaurantId } = req.finance;
        const branchId = Number(req.params.branchId);

        await verifyBranch(connection, restaurantId, branchId);

        const [rows] = await connection.execute(
            `SELECT
                b.id,
                b.account_name,
                b.account_kind,
                b.bank_name,
                b.account_holder_name,
                b.account_number_last4,
                b.ifsc_code,
                b.opening_balance,
                b.opening_balance_date,
                b.is_active,
                c.account_code

             FROM bank_accounts b

             INNER JOIN chart_of_accounts c
                ON c.id = b.linked_chart_account_id

             WHERE b.restaurant_id = ?
               AND b.branch_id = ?

             ORDER BY b.created_at DESC`,
            [restaurantId, branchId]
        );

        return res.json({
            success: true,
            data: rows
        });

    } catch (error) {
        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// POST /api/finance/branches/:branchId/bank-accounts
exports.createBankAccount = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        connection = await db.getConnection();

        const { restaurantId, userId } = req.finance;
        const branchId = Number(req.params.branchId);

        const {
            accountName,
            accountKind,
            bankName,
            accountHolderName,
            accountNumberLast4,
            ifscCode,
            openingBalance,
            openingBalanceDate
        } = req.body;

        await verifyBranch(connection, restaurantId, branchId);

        const allowedKinds = {
            BANK: "1002",
            CASH: "1001",
            UPI_CLEARING: "1003"
        };

        const kind = String(accountKind || "").toUpperCase();

        if (
            typeof accountName !== "string" ||
            !accountName.trim() ||
            !allowedKinds[kind]
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter an account name and a supported account type."
            });
        }

        const balance = Number(openingBalance || 0);

        if (!Number.isFinite(balance) || balance < 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid opening balance."
            });
        }

        if (!validDate(openingBalanceDate)) {
            return res.status(400).json({
                success: false,
                message: "Enter the opening balance date as YYYY-MM-DD."
            });
        }

        if (
            accountNumberLast4 &&
            !/^\d{4}$/.test(String(accountNumberLast4))
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter only the last four digits of the account number."
            });
        }

        await connection.beginTransaction();
        transactionStarted = true;

        // Find the corresponding ledger account.
        const [chartRows] = await connection.execute(
            `SELECT id
             FROM chart_of_accounts
             WHERE restaurant_id = ?
               AND account_code = ?
               AND is_active = 1
             LIMIT 1`,
            [restaurantId, allowedKinds[kind]]
        );

        if (!chartRows.length) {
            throw new Error(
                `Ledger account ${allowedKinds[kind]} is missing.`
            );
        }

        // Create bank/cash account.
        const [result] = await connection.execute(
            `INSERT INTO bank_accounts
            (
                restaurant_id,
                branch_id,
                account_name,
                account_kind,
                bank_name,
                account_holder_name,
                account_number_last4,
                ifsc_code,
                opening_balance,
                opening_balance_date,
                linked_chart_account_id,
                is_active
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
                restaurantId,
                branchId,
                accountName.trim(),
                kind,
                bankName || null,
                accountHolderName || null,
                accountNumberLast4 || null,
                ifscCode || null,
                balance,
                openingBalanceDate,
                chartRows[0].id
            ]
        );

        // Record opening balance in the journal ledger only once.
        if (balance > 0) {
            await createJournalEntry(connection, {
                restaurantId,
                branchId,
                entryDate: openingBalanceDate,
                description: `Opening balance - ${accountName.trim()}`,
                sourceType: "OPENING_BALANCE",
                sourceId: result.insertId,
                userId,
                lines: [
                    {
                        accountId: chartRows[0].id,
                        bankAccountId: result.insertId,
                        debit: balance,
                        credit: 0
                    },
                    {
                        accountCode: "3001",
                        debit: 0,
                        credit: balance
                    }
                ]
            });
        }

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Bank/cash account created successfully.",
            data: {
                id: result.insertId,
                accountName: accountName.trim(),
                accountKind: kind,
                openingBalance: balance
            }
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};
// POST /api/finance/branches/:branchId/income
exports.addIncome = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        connection = await db.getConnection();

        const { restaurantId, userId } = req.finance;
        const branchId = Number(req.params.branchId);

        await verifyBranch(connection, restaurantId, branchId);

        const {
            bankAccountId,
            amount,
            description,
            entryDate
        } = req.body;

        if (!validDate(entryDate)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid transaction date."
            });
        }

        if (
            !Number.isSafeInteger(Number(bankAccountId)) ||
            Number(bankAccountId) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Select a valid bank or cash account."
            });
        }

        await connection.beginTransaction();
        transactionStarted = true;

        const result = await recordIncome(connection, {
            restaurantId,
            branchId,
            userId,
            bankAccountId: Number(bankAccountId),
            amount,
            description,
            entryDate
        });

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Income recorded successfully.",
            data: result
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// POST /api/finance/branches/:branchId/expenses
exports.addExpense = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        connection = await db.getConnection();

        const { restaurantId, userId } = req.finance;
        const branchId = Number(req.params.branchId);

        await verifyBranch(connection, restaurantId, branchId);

        const {
            bankAccountId,
            amount,
            description,
            entryDate,
            expenseAccountCode
        } = req.body;

        if (!validDate(entryDate)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid transaction date."
            });
        }

        if (
            !Number.isSafeInteger(Number(bankAccountId)) ||
            Number(bankAccountId) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Select a valid bank or cash account."
            });
        }

        await connection.beginTransaction();
        transactionStarted = true;

        const result = await recordExpense(connection, {
            restaurantId,
            branchId,
            userId,
            bankAccountId: Number(bankAccountId),
            amount,
            description,
            entryDate,
            expenseAccountCode
        });

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Expense recorded successfully.",
            data: result
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// POST /api/finance/branches/:branchId/funds
// Add external funds to an existing bank/cash account.
exports.addFunds = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        connection = await db.getConnection();

        const { restaurantId, userId } = req.finance;
        const branchId = Number(req.params.branchId);

        const {
            bankAccountId,
            amount,
            description,
            entryDate,
            sourceAccountCode
        } = req.body;

        await verifyBranch(connection, restaurantId, branchId);

        if (!validDate(entryDate)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid transaction date."
            });
        }

        if (
            !Number.isSafeInteger(Number(bankAccountId)) ||
            Number(bankAccountId) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Select a valid bank or cash account."
            });
        }

        const sourceCode = String(sourceAccountCode || "3001");

        if (!["3001", "4002"].includes(sourceCode)) {
            return res.status(400).json({
                success: false,
                message: "Choose a supported funding source."
            });
        }

        await connection.beginTransaction();
        transactionStarted = true;

        const result = await recordAccountFunding(connection, {
            restaurantId,
            branchId,
            userId,
            bankAccountId: Number(bankAccountId),
            amount,
            description,
            entryDate,
            sourceAccountCode: sourceCode
        });

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Money added successfully.",
            data: result
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// POST /api/finance/branches/:branchId/transfers
// Transfer money between two accounts in the same branch.
exports.transferFunds = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        connection = await db.getConnection();

        const { restaurantId, userId } = req.finance;
        const branchId = Number(req.params.branchId);

        const {
            fromBankAccountId,
            toBankAccountId,
            amount,
            description,
            entryDate
        } = req.body;

        await verifyBranch(connection, restaurantId, branchId);

        if (!validDate(entryDate)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid transaction date."
            });
        }

        if (
            !Number.isSafeInteger(Number(fromBankAccountId)) ||
            Number(fromBankAccountId) <= 0 ||
            !Number.isSafeInteger(Number(toBankAccountId)) ||
            Number(toBankAccountId) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Select valid source and destination accounts."
            });
        }

        if (Number(fromBankAccountId) === Number(toBankAccountId)) {
            return res.status(400).json({
                success: false,
                message: "Source and destination accounts must be different."
            });
        }

        await connection.beginTransaction();
        transactionStarted = true;

        const result = await transferBetweenAccounts(connection, {
            restaurantId,
            branchId,
            userId,
            fromBankAccountId: Number(fromBankAccountId),
            toBankAccountId: Number(toBankAccountId),
            amount,
            description,
            entryDate
        });

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Money transferred successfully.",
            data: result
        });

    } catch (error) {
        if (connection && transactionStarted) {
            await connection.rollback();
        }

        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};


// GET /api/finance/branches/:branchId/transactions
exports.getTransactions = async (req, res) => {
    let connection;

    try {
        connection = await db.getConnection();

        const { restaurantId } = req.finance;
        const branchId = Number(req.params.branchId);

        await verifyBranch(connection, restaurantId, branchId);

        const requestedLimit = Number(req.query.limit) || 50;

        const limit = Math.min(
            Math.max(Math.floor(requestedLimit), 1),
            100
        );

        const [rows] = await connection.execute(
            `SELECT
                je.id,
                je.entry_number,
                je.entry_date,
                je.description,
                je.source_type,
                je.status,
                je.created_at,

                COALESCE(SUM(jl.debit_amount), 0) AS total_debit,

                COALESCE(SUM(jl.credit_amount), 0) AS total_credit,

                GROUP_CONCAT(
                    DISTINCT ba.account_name
                ) AS accounts

             FROM journal_entries je

             INNER JOIN journal_entry_lines jl
                ON jl.journal_entry_id = je.id

             LEFT JOIN bank_accounts ba
                ON ba.id = jl.bank_account_id

             WHERE je.restaurant_id = ?
               AND je.branch_id = ?
               AND je.status = 'POSTED'

             GROUP BY
                je.id,
                je.entry_number,
                je.entry_date,
                je.description,
                je.source_type,
                je.status,
                je.created_at

             ORDER BY je.entry_date DESC, je.id DESC

             LIMIT ?`,
            [restaurantId, branchId, limit]
        );

        return res.json({
            success: true,
            data: rows
        });

    } catch (error) {
        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};
// GET /api/finance/branches/:branchId/invoice-transactions
// Read-only combined view of sales, purchases, expenses and other income.
// Purchase rows include their recorded purchase_items for clear reporting.
exports.getInvoiceTransactions = async (req, res) => {
    let connection;

    try {
        connection = await db.getConnection();

        const { restaurantId } = req.finance;
        const branchId = Number(req.params.branchId);

        await verifyBranch(connection, restaurantId, branchId);

        const allowedCategories = [
            "ALL",
            "SALES",
            "PURCHASE",
            "EXPENSE",
            "OTHER_INCOME"
        ];

        const category = String(req.query.category || "ALL").toUpperCase();

        if (!allowedCategories.includes(category)) {
            return res.status(400).json({
                success: false,
                message: "Invalid invoice transaction category."
            });
        }

        const requestedLimit = Number(req.query.limit) || 100;
        const limit = Math.min(
            Math.max(Math.floor(requestedLimit), 1),
            200
        );

        const queries = {
            SALES: `
                SELECT
                    'SALES' AS category,
                    o.id AS record_id,
                    COALESCE(o.placed_at, o.created_at) AS transaction_date,
                    o.order_number AS reference,
                    COALESCE(NULLIF(o.customer_name, ''), 'Walk-in Customer') AS party_name,
                    o.grand_total AS amount,
                    o.amount_paid AS amount_paid,
                    o.balance_due AS balance_due,
                    o.payment_status AS status,
                    CONCAT('POS order ', o.order_number) AS description
                FROM orders o
                WHERE o.restaurant_id = ?
                  AND o.branch_id = ?
                  AND o.order_status <> 'CANCELLED'
            `,

            PURCHASE: `
                SELECT
                    'PURCHASE' AS category,
                    p.id AS record_id,
                    p.purchase_date AS transaction_date,
                    COALESCE(
                        NULLIF(p.supplier_invoice_number, ''),
                        p.purchase_number
                    ) AS reference,
                    s.supplier_name AS party_name,
                    p.grand_total AS amount,
                    p.amount_paid AS amount_paid,
                    p.balance_due AS balance_due,
                    CASE
                        WHEN p.status = 'CANCELLED' THEN 'CANCELLED'
                        WHEN p.payment_status = 'PAID' THEN 'PAID'
                        WHEN p.payment_status = 'PARTIAL' THEN 'PARTIAL'
                        ELSE 'UNPAID'
                    END AS status,
                    CONCAT('Purchase ', p.purchase_number) AS description
                FROM purchases p
                INNER JOIN suppliers s
                    ON s.id = p.supplier_id
                   AND s.restaurant_id = p.restaurant_id
                WHERE p.restaurant_id = ?
                  AND p.branch_id = ?
            `,

            EXPENSE: `
                SELECT
                    'EXPENSE' AS category,
                    je.id AS record_id,
                    je.entry_date AS transaction_date,
                    je.entry_number AS reference,
                    je.description AS party_name,
                    COALESCE(
                        SUM(
                            CASE
                                WHEN coa.account_type = 'EXPENSE'
                                THEN jl.debit_amount - jl.credit_amount
                                ELSE 0
                            END
                        ),
                        0
                    ) AS amount,
                    COALESCE(
                        SUM(
                            CASE
                                WHEN coa.account_type = 'EXPENSE'
                                THEN jl.debit_amount - jl.credit_amount
                                ELSE 0
                            END
                        ),
                        0
                    ) AS amount_paid,
                    0.00 AS balance_due,
                    je.status AS status,
                    je.description AS description
                FROM journal_entries je
                INNER JOIN journal_entry_lines jl
                    ON jl.journal_entry_id = je.id
                   AND jl.restaurant_id = je.restaurant_id
                INNER JOIN chart_of_accounts coa
                    ON coa.id = jl.account_id
                   AND coa.restaurant_id = je.restaurant_id
                WHERE je.restaurant_id = ?
                  AND je.branch_id = ?
                  AND je.status = 'POSTED'
                  AND coa.account_type = 'EXPENSE'
                GROUP BY
                    je.id,
                    je.entry_date,
                    je.entry_number,
                    je.description,
                    je.status
            `,

            OTHER_INCOME: `
                SELECT
                    'OTHER_INCOME' AS category,
                    je.id AS record_id,
                    je.entry_date AS transaction_date,
                    je.entry_number AS reference,
                    je.description AS party_name,
                    COALESCE(
                        SUM(
                            CASE
                                WHEN coa.account_code = '4002'
                                THEN jl.credit_amount - jl.debit_amount
                                ELSE 0
                            END
                        ),
                        0
                    ) AS amount,
                    COALESCE(
                        SUM(
                            CASE
                                WHEN coa.account_code = '4002'
                                THEN jl.credit_amount - jl.debit_amount
                                ELSE 0
                            END
                        ),
                        0
                    ) AS amount_paid,
                    0.00 AS balance_due,
                    je.status AS status,
                    je.description AS description
                FROM journal_entries je
                INNER JOIN journal_entry_lines jl
                    ON jl.journal_entry_id = je.id
                   AND jl.restaurant_id = je.restaurant_id
                INNER JOIN chart_of_accounts coa
                    ON coa.id = jl.account_id
                   AND coa.restaurant_id = je.restaurant_id
                WHERE je.restaurant_id = ?
                  AND je.branch_id = ?
                  AND je.status = 'POSTED'
                  AND coa.account_code = '4002'
                GROUP BY
                    je.id,
                    je.entry_date,
                    je.entry_number,
                    je.description,
                    je.status
            `
        };

        const selected = category === "ALL"
            ? ["SALES", "PURCHASE", "EXPENSE", "OTHER_INCOME"]
            : [category];

        // Execute each category query separately. This avoids UNION ALL
        // column-type/metadata incompatibilities between the queries.
        const rows = [];

        for (const key of selected) {
            try {
                const [categoryRows] = await connection.execute(
                    queries[key],
                    [restaurantId, branchId]
                );

                rows.push(...categoryRows);
            } catch (queryError) {
                console.error(`Finance ${key} query failed:`, queryError);
                throw queryError;
            }
        }

        // Sort all categories together before applying the result limit.
        rows.sort((a, b) => {
            const dateA = new Date(a.transaction_date).getTime() || 0;
            const dateB = new Date(b.transaction_date).getTime() || 0;

            if (dateA !== dateB) {
                return dateB - dateA;
            }

            return Number(b.record_id) - Number(a.record_id);
        });

        const limitedRows = rows.slice(0, limit);
                // Fetch item details for the purchase records in this response.
        const purchaseIds = limitedRows
            .filter((row) => row.category === "PURCHASE")
            .map((row) => Number(row.record_id));

        let purchaseItems = [];

        if (purchaseIds.length > 0) {
            const placeholders = purchaseIds.map(() => "?").join(",");

            const [itemRows] = await connection.execute(
                `
                    SELECT
                        id,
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
                    FROM purchase_items
                    WHERE restaurant_id = ?
                      AND branch_id = ?
                      AND purchase_id IN (${placeholders})
                    ORDER BY purchase_id ASC, id ASC
                `,
                [restaurantId, branchId, ...purchaseIds]
            );

            purchaseItems = itemRows;
        }

        // Group items by purchase ID and convert DECIMAL values to numbers.
        const itemsByPurchase = new Map();

        for (const item of purchaseItems) {
            const purchaseId = Number(item.purchase_id);

            if (!itemsByPurchase.has(purchaseId)) {
                itemsByPurchase.set(purchaseId, []);
            }

            itemsByPurchase.get(purchaseId).push({
                id: Number(item.id),
                inventory_item_id: Number(item.inventory_item_id),
                item_name: item.item_name,
                quantity: Number(item.quantity),
                unit: item.unit,
                unit_cost: Number(item.unit_cost),
                gst_rate: Number(item.gst_rate),
                discount_amount: Number(item.discount_amount),
                taxable_amount: Number(item.taxable_amount),
                tax_amount: Number(item.tax_amount),
                line_total: Number(item.line_total)
            });
        }

        const result = limitedRows.map((row) => {
            if (row.category !== "PURCHASE") {
                return row;
            }

            const items = itemsByPurchase.get(Number(row.record_id)) || [];

            return {
                ...row,
                items,
                item_count: items.length
            };
        });

        return res.json({
            success: true,
            data: result
        });

    } catch (error) {
        console.error("Get invoice transactions error:", error);
        return sendError(res, error);
    } finally {
        if (connection) {
            connection.release();
        }
    }
};