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
    getTransactions
} = require("../controllers/financeController");

router.use(authenticate);
router.use(financeAccess);

router.get("/branches/:branchId/overview", getOverview);

router.get("/branches/:branchId/bank-accounts", getBankAccounts);

router.post("/branches/:branchId/bank-accounts", createBankAccount);

router.post("/branches/:branchId/income", addIncome);

router.post("/branches/:branchId/expenses", addExpense);

// Add money to an existing account
router.post("/branches/:branchId/funds", addFunds);

// Transfer money between accounts
router.post("/branches/:branchId/transfers", transferFunds);

router.get("/branches/:branchId/transactions", getTransactions);

module.exports = router;