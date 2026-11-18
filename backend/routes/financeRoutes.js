const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authenticate");
const financeAccess = require("../middleware/financeAccess");

const {
    getOverview,
    getBankAccounts,
    createBankAccount,
    addIncome,
    addExpense,
    addFunds,
    transferFunds,
    getTransactions,
    getInvoiceTransactions
} = require("../controllers/financeController");

// All Finance routes require authentication.
router.use(authenticate);

// Only users with Finance access can continue.
router.use(financeAccess);

// Finance dashboard overview
router.get(
    "/branches/:branchId/overview",
    getOverview
);

// Bank and cash accounts
router.get(
    "/branches/:branchId/bank-accounts",
    getBankAccounts
);

router.post(
    "/branches/:branchId/bank-accounts",
    createBankAccount
);

// Income
router.post(
    "/branches/:branchId/income",
    addIncome
);

// Expenses
router.post(
    "/branches/:branchId/expenses",
    addExpense
);

// Add funds to an account
router.post(
    "/branches/:branchId/funds",
    addFunds
);

// Transfer between accounts
router.post(
    "/branches/:branchId/transfers",
    transferFunds
);

// Journal transactions
router.get(
    "/branches/:branchId/transactions",
    getTransactions
);

// Sales, purchases, expenses and other income
router.get(
    "/branches/:branchId/invoice-transactions",
    getInvoiceTransactions
);

module.exports = router;