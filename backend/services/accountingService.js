
const crypto = require("crypto");
const { sql } = require("../config/sqlServer");

// Convert amount into integer paise/cents.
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

const fromCents = (value) => Number((value / 100).toFixed(2));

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
  const result = await connection.request()
    .input("restaurantId", sql.BigInt, restaurantId)
    .input("accountCode", sql.NVarChar(30), accountCode)
    .query(`
      SELECT TOP (1)
        id,
        account_code,
        account_name,
        account_type
      FROM chart_of_accounts
      WHERE restaurant_id = @restaurantId
        AND account_code = @accountCode
        AND is_active = 1
    `);

  if (!result.recordset.length) {
    throw new Error(`Account ${accountCode} not found.`);
  }

  return result.recordset[0];
}

// Validate journal lines and ensure debit equals credit.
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

// Must be called inside an existing SQL Server transaction.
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

  const totals = validateJournal(lines);

  // Verify branch.
  const branchResult = await connection.request()
    .input("branchId", sql.BigInt, branch)
    .input("restaurantId", sql.BigInt, restaurant)
    .query(`
      SELECT TOP (1) id
      FROM branches
      WHERE id = @branchId
        AND restaurant_id = @restaurantId
    `);

  if (!branchResult.recordset.length) {
    throw new Error("Invalid branch.");
  }

  const entryNumber = `JE-${branch}-${crypto.randomUUID()}`;

  // Create journal header.
  const entryResult = await connection.request()
    .input("restaurantId", sql.BigInt, restaurant)
    .input("branchId", sql.BigInt, branch)
    .input("entryNumber", sql.NVarChar(100), entryNumber)
    .input("entryDate", sql.Date, entryDate)
    .input("description", sql.NVarChar(sql.MAX), description.trim())
    .input("sourceType", sql.NVarChar(50), sourceType)
    .input("sourceId", sql.BigInt, sourceId)
    .input("userId", sql.BigInt, userId)
    .query(`
      INSERT INTO journal_entries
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
      OUTPUT INSERTED.id AS id
      VALUES
      (
        @restaurantId,
        @branchId,
        @entryNumber,
        @entryDate,
        @description,
        @sourceType,
        @sourceId,
        'DRAFT',
        @userId
      )
    `);

  const journalId = entryResult.recordset[0].id;

  // Insert each journal line.
  for (const line of lines) {
    let accountId = line.accountId;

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

    const accountResult = await connection.request()
      .input("accountId", sql.BigInt, accountId)
      .input("restaurantId", sql.BigInt, restaurant)
      .query(`
        SELECT TOP (1) id
        FROM chart_of_accounts
        WHERE id = @accountId
          AND restaurant_id = @restaurantId
          AND is_active = 1
      `);

    if (!accountResult.recordset.length) {
      throw new Error("Invalid accounting account.");
    }

    const debit = fromCents(toCents(line.debit ?? 0));
    const credit = fromCents(toCents(line.credit ?? 0));

    let bankAccountId = line.bankAccountId || null;

    if (bankAccountId !== null) {
      if (
        !Number.isSafeInteger(Number(bankAccountId)) ||
        Number(bankAccountId) <= 0
      ) {
        throw new Error("Invalid branch bank/cash account.");
      }

      bankAccountId = Number(bankAccountId);

      const bankResult = await connection.request()
        .input("bankAccountId", sql.BigInt, bankAccountId)
        .input("restaurantId", sql.BigInt, restaurant)
        .input("branchId", sql.BigInt, branch)
        .query(`
          SELECT TOP (1)
            id,
            linked_chart_account_id
          FROM bank_accounts
          WHERE id = @bankAccountId
            AND restaurant_id = @restaurantId
            AND branch_id = @branchId
            AND is_active = 1
        `);

      if (!bankResult.recordset.length) {
        throw new Error("Invalid branch bank/cash account.");
      }

      if (
        Number(bankResult.recordset[0].linked_chart_account_id) !== accountId
      ) {
        throw new Error(
          "Bank account does not match its linked ledger account."
        );
      }
    }

    await connection.request()
      .input("restaurantId", sql.BigInt, restaurant)
      .input("journalId", sql.BigInt, journalId)
      .input("accountId", sql.BigInt, accountId)
      .input("bankAccountId", sql.BigInt, bankAccountId)
      .input(
        "description",
        sql.NVarChar(sql.MAX),
        line.description || description.trim()
      )
      .input("debit", sql.Decimal(18, 2), debit)
      .input("credit", sql.Decimal(18, 2), credit)
      .query(`
        INSERT INTO journal_entry_lines
        (
          restaurant_id,
          journal_entry_id,
          account_id,
          bank_account_id,
          description,
          debit_amount,
          credit_amount
        )
        VALUES
        (
          @restaurantId,
          @journalId,
          @accountId,
          @bankAccountId,
          @description,
          @debit,
          @credit
        )
      `);
  }

  // Post after all journal lines have been inserted.
  const updateResult = await connection.request()
    .input("journalId", sql.BigInt, journalId)
    .input("restaurantId", sql.BigInt, restaurant)
    .input("branchId", sql.BigInt, branch)
    .query(`
      UPDATE journal_entries
      SET status = 'POSTED'
      WHERE id = @journalId
        AND restaurant_id = @restaurantId
        AND branch_id = @branchId
        AND status = 'DRAFT'
    `);

  if (updateResult.rowsAffected[0] !== 1) {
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
  const result = await connection.request()
    .input("bankAccountId", sql.BigInt, data.bankAccountId)
    .input("restaurantId", sql.BigInt, data.restaurantId)
    .input("branchId", sql.BigInt, data.branchId)
    .query(`
      SELECT TOP (1)
        id,
        account_name,
        account_kind,
        linked_chart_account_id
      FROM bank_accounts
      WHERE id = @bankAccountId
        AND restaurant_id = @restaurantId
        AND branch_id = @branchId
        AND is_active = 1
    `);

  if (!result.recordset.length) {
    throw new Error("Bank or cash account not found.");
  }

  return result.recordset[0];
}

// Record income.
// Debit: Bank/Cash | Credit: Income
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

// Record expense.
// Debit: Expense | Credit: Bank/Cash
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
