
const crypto = require("crypto");

// Convert an amount into integer paise/cents to avoid floating-point
// errors during debit and credit calculations.
const toCents = (value) => {
    const amount = Number(value);

    if (!Number.isFinite(amount) || amount < 0) {
        throw new Error("Invalid transaction amount.");
    }

    const cents = Math.round(amount * 100);

    if (!Number.isSafeInteger(cents)) {
        throw new Error("Invalid transaction amount.");
    }

    return cents;
};

// Convert integer paise/cents back into a decimal amount.
const fromCents = (value) => {
    return Number((value / 100).toFixed(2));
};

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

// Get an active ledger account belonging to the restaurant.
async function getAccount(connection, restaurantId, accountCode) {
    const [rows] = await connection.execute(
        `SELECT
            id,
            account_code,
            account_name,
            account_type
         FROM chart_of_accounts
         WHERE restaurant_id = ?
           AND account_code = ?
           AND is_active = 1
         LIMIT 1`,
        [restaurantId, accountCode]
    );

    if (!rows.length) {
        throw new Error(`Account ${accountCode} not found.`);
    }

    return rows[0];
}

// Validate journal lines and ensure total debit equals total credit.
function validateJournal(lines) {
    if (!Array.isArray(lines) || lines.length < 2) {
        throw new Error("At least two journal lines are required.");
    }

    let totalDebit = 0;
    let totalCredit = 0;

    for (const line of lines) {
        if (!line || typeof line !== "object") {
            throw new Error("Invalid journal line.");
        }

        const debit = toCents(line.debit ?? 0);
        const credit = toCents(line.credit ?? 0);

        if (debit > 0 && credit > 0) {
            throw new Error(
                "A line cannot contain both debit and credit."
            );
        }

        if (debit === 0 && credit === 0) {
            throw new Error("Journal line amount cannot be zero.");
        }

        totalDebit += debit;
        totalCredit += credit;

        if (
            !Number.isSafeInteger(totalDebit) ||
            !Number.isSafeInteger(totalCredit)
        ) {
            throw new Error("Invalid transaction amount.");
        }
    }

    if (totalDebit !== totalCredit) {
        throw new Error("Debit and credit amounts are not balanced.");
    }

    return {
        totalDebit: fromCents(totalDebit),
        totalCredit: fromCents(totalCredit)
    };
}

// Create a journal entry and its debit/credit lines.
//
// IMPORTANT:
// Call this function inside a database transaction.
// The caller must commit or roll back the transaction.
async function createJournalEntry(connection, data) {
    const {
        restaurantId,
        branchId,
        entryDate,
        description,
        sourceType = "MANUAL",
        sourceId = null,
        userId = null,
        lines
    } = data || {};

    if (
        !Number.isSafeInteger(Number(restaurantId)) ||
        Number(restaurantId) <= 0 ||
        !Number.isSafeInteger(Number(branchId)) ||
        Number(branchId) <= 0 ||
        !validDate(entryDate) ||
        typeof description !== "string" ||
        !description.trim()
    ) {
        throw new Error("Missing or invalid journal entry details.");
    }

    const restaurant = Number(restaurantId);
    const branch = Number(branchId);

    // Validate debit and credit totals before inserting anything.
    const totals = validateJournal(lines);

    // Confirm that the branch belongs to the restaurant.
    const [branches] = await connection.execute(
        `SELECT id
         FROM branches
         WHERE id = ?
           AND restaurant_id = ?
         LIMIT 1`,
        [branch, restaurant]
    );

    if (!branches.length) {
        throw new Error("Invalid branch.");
    }

    // Generate a unique journal number.
    const entryNumber = `JE-${branch}-${crypto.randomUUID()}`;

    // Create the journal header as DRAFT first.
    const [entryResult] = await connection.execute(
        `INSERT INTO journal_entries
        (
            restaurant_id,
            branch_id,
            entry_number,
            entry_date,
            description,
            source_type,
            source_id,
            status,
            created_by_user_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?)`,
        [
            restaurant,
            branch,
            entryNumber,
            entryDate,
            description.trim(),
            sourceType,
            sourceId,
            userId
        ]
    );

    const journalId = entryResult.insertId;

    // Insert each journal line.
    for (const line of lines) {
        let accountId = line.accountId;

        // Resolve account using account code when needed.
        if (!accountId && line.accountCode) {
            const account = await getAccount(
                connection,
                restaurant,
                line.accountCode
            );

            accountId = account.id;
        }

        if (
            !Number.isSafeInteger(Number(accountId)) ||
            Number(accountId) <= 0
        ) {
            throw new Error("Journal account is required.");
        }

        accountId = Number(accountId);

        // Verify that the ledger account belongs to this restaurant.
        const [accounts] = await connection.execute(
            `SELECT id
             FROM chart_of_accounts
             WHERE id = ?
               AND restaurant_id = ?
               AND is_active = 1
             LIMIT 1`,
            [accountId, restaurant]
        );

        if (!accounts.length) {
            throw new Error("Invalid accounting account.");
        }

        const debit = fromCents(toCents(line.debit ?? 0));
        const credit = fromCents(toCents(line.credit ?? 0));

        let bankAccountId = line.bankAccountId || null;

        // If this line refers to a bank/cash account,
        // verify its restaurant, branch and linked ledger account.
        if (bankAccountId !== null) {
            if (
                !Number.isSafeInteger(Number(bankAccountId)) ||
                Number(bankAccountId) <= 0
            ) {
                throw new Error("Invalid branch bank/cash account.");
            }

            bankAccountId = Number(bankAccountId);

            const [bankRows] = await connection.execute(
                `SELECT
                    id,
                    linked_chart_account_id
                 FROM bank_accounts
                 WHERE id = ?
                   AND restaurant_id = ?
                   AND branch_id = ?
                   AND is_active = 1
                 LIMIT 1`,
                [bankAccountId, restaurant, branch]
            );

            if (!bankRows.length) {
                throw new Error("Invalid branch bank/cash account.");
            }

            if (
                Number(bankRows[0].linked_chart_account_id) !== accountId
            ) {
                throw new Error(
                    "Bank account does not match its linked ledger account."
                );
            }
        }

        await connection.execute(
            `INSERT INTO journal_entry_lines
            (
                restaurant_id,
                journal_entry_id,
                account_id,
                bank_account_id,
                description,
                debit_amount,
                credit_amount
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                restaurant,
                journalId,
                accountId,
                bankAccountId,
                line.description || description.trim(),
                debit,
                credit
            ]
        );
    }

    // Post only after every journal line has been inserted successfully.
    const [updateResult] = await connection.execute(
        `UPDATE journal_entries
         SET status = 'POSTED'
         WHERE id = ?
           AND restaurant_id = ?
           AND branch_id = ?
           AND status = 'DRAFT'`,
        [journalId, restaurant, branch]
    );

    if (updateResult.affectedRows !== 1) {
        throw new Error("Unable to post journal entry.");
    }

    return {
        journalId,
        entryNumber,
        totalDebit: totals.totalDebit,
        totalCredit: totals.totalCredit,
        status: "POSTED"
    };
}

// Get the linked ledger account for a branch bank/cash account.
async function getBankAccount(connection, data) {
    const [rows] = await connection.execute(
        `SELECT
            id,
            account_name,
            account_kind,
            linked_chart_account_id
         FROM bank_accounts
         WHERE id = ?
           AND restaurant_id = ?
           AND branch_id = ?
           AND is_active = 1
         LIMIT 1`,
        [
            data.bankAccountId,
            data.restaurantId,
            data.branchId
        ]
    );

    if (!rows.length) {
        throw new Error("Bank or cash account not found.");
    }

    return rows[0];
}

// Record income received into a bank/cash account.
//
// Debit: Bank/Cash
// Credit: Income
async function recordIncome(connection, data) {
    const amount = toCents(data.amount);

    if (amount <= 0) {
        throw new Error("Income amount must be greater than zero.");
    }

    const bank = await getBankAccount(connection, data);

    const incomeAccount = await getAccount(
        connection,
        data.restaurantId,
        data.incomeAccountCode || "4002"
    );

    return createJournalEntry(connection, {
        ...data,

        description: data.description || "Other income",

        sourceType: "MANUAL_INCOME",

        lines: [
            {
                accountId: bank.linked_chart_account_id,
                bankAccountId: bank.id,
                debit: fromCents(amount),
                credit: 0
            },
            {
                accountId: incomeAccount.id,
                debit: 0,
                credit: fromCents(amount)
            }
        ]
    });
}

// Record an expense paid from a bank/cash account.
//
// Debit: Expense
// Credit: Bank/Cash
async function recordExpense(connection, data) {
    const amount = toCents(data.amount);

    if (amount <= 0) {
        throw new Error("Expense amount must be greater than zero.");
    }

    const bank = await getBankAccount(connection, data);

    const expenseAccount = await getAccount(
        connection,
        data.restaurantId,
        data.expenseAccountCode || "6005"
    );

    return createJournalEntry(connection, {
        ...data,

        description: data.description || "Other expense",

        sourceType: "MANUAL_EXPENSE",

        lines: [
            {
                accountId: expenseAccount.id,
                debit: fromCents(amount),
                credit: 0
            },
            {
                accountId: bank.linked_chart_account_id,
                bankAccountId: bank.id,
                debit: 0,
                credit: fromCents(amount)
            }
        ]
    });
}

// Add external funds to an existing bank/cash account.
async function recordAccountFunding(connection, data) {
    const amount = toCents(data.amount);

    if (amount <= 0) {
        throw new Error("Funding amount must be greater than zero.");
    }

    const bank = await getBankAccount(connection, data);

    const sourceCode = String(data.sourceAccountCode || "3001");

    if (!["3001", "4002"].includes(sourceCode)) {
        throw new Error("Choose a supported funding source.");
    }

    const sourceAccount = await getAccount(
        connection,
        data.restaurantId,
        sourceCode
    );

    return createJournalEntry(connection, {
        ...data,
        description:
            data.description || `Funds added to ${bank.account_name}`,
        sourceType:
            sourceCode === "3001" ? "OWNER_FUNDING" : "OTHER_INCOME",
        lines: [
            {
                accountId: bank.linked_chart_account_id,
                bankAccountId: bank.id,
                debit: fromCents(amount),
                credit: 0
            },
            {
                accountId: sourceAccount.id,
                debit: 0,
                credit: fromCents(amount)
            }
        ]
    });
}


// Transfer money between two accounts in the same branch.
async function transferBetweenAccounts(connection, data) {
    const amount = toCents(data.amount);

    if (amount <= 0) {
        throw new Error("Transfer amount must be greater than zero.");
    }

    const fromId = Number(data.fromBankAccountId);
    const toId = Number(data.toBankAccountId);

    if (
        !Number.isSafeInteger(fromId) ||
        !Number.isSafeInteger(toId) ||
        fromId <= 0 ||
        toId <= 0 ||
        fromId === toId
    ) {
        throw new Error("Select two different bank/cash accounts.");
    }

    const source = await getBankAccount(connection, {
        ...data,
        bankAccountId: fromId
    });

    const destination = await getBankAccount(connection, {
        ...data,
        bankAccountId: toId
    });

    return createJournalEntry(connection, {
        ...data,
        description:
            data.description ||
            `Transfer: ${source.account_name} to ${destination.account_name}`,
        sourceType: "ACCOUNT_TRANSFER",
        lines: [
            {
                accountId: destination.linked_chart_account_id,
                bankAccountId: destination.id,
                debit: fromCents(amount),
                credit: 0
            },
            {
                accountId: source.linked_chart_account_id,
                bankAccountId: source.id,
                debit: 0,
                credit: fromCents(amount)
            }
        ]
    });
}

module.exports = {
    getAccount,
    getBankAccount,
    validateJournal,
    createJournalEntry,
    recordIncome,
    recordExpense,
    recordAccountFunding,
    transferBetweenAccounts
};