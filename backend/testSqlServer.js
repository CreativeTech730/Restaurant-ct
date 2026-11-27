
const { getPool } = require("./config/sqlServer");

async function testConnection() {
  try {
    const pool = await getPool();

    const result = await pool.request().query(`
      SELECT
        DB_NAME() AS database_name,
        SUSER_SNAME() AS connected_windows_user,
        GETDATE() AS server_time
    `);

    console.log("SQL SERVER CONNECTION SUCCESSFUL");
    console.table(result.recordset);

    const tables = await pool.request().query(`
      SELECT COUNT(*) AS total_tables
      FROM INFORMATION_SCHEMA.TABLES
      WHERE TABLE_TYPE = 'BASE TABLE'
    `);

    console.log("Total tables:", tables.recordset[0].total_tables);

    await pool.close();
  } catch (error) {
    console.error("SQL SERVER CONNECTION FAILED:");
    console.error(error);
    process.exitCode = 1;
  }
}

testConnection();
