const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,                          // small pool is enough on free tiers
  idleTimeoutMillis: 30000,        // close idle connections before the server does
  connectionTimeoutMillis: 10000,  // allow time for a sleeping database to wake up
});

pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL pool error:", err.message);
});

module.exports = pool;