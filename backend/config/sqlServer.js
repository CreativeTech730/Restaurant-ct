
require("dotenv").config();

const sql = require("mssql/msnodesqlv8");

const config = {
  server: process.env.DB_SERVER || "localhost\\SQLEXPRESS",
  database: process.env.DB_NAME || "restaurant_saas",

  driver: "ODBC Driver 18 for SQL Server",

  options: {
    trustedConnection: true,
    trustServerCertificate: true,
    encrypt: false
  },

  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000
  }
};

let poolPromise;

async function getPool() {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(config);

    poolPromise = pool.connect().catch((error) => {
      poolPromise = null;
      throw error;
    });
  }

  return poolPromise;
}

module.exports = {
  sql,
  getPool
};
