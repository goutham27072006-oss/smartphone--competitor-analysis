const path = require("node:path");
const fs = require("node:fs");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.PORT) || 5001;
const HOST = "0.0.0.0";
const frontendPath = path.join(__dirname, "..", "frontend");

app.use(express.json());

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required. Set it in backend/.env locally or in the hosting provider environment.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...(process.env.NODE_ENV === "production"
    ? { ssl: { rejectUnauthorized: false } }
    : {}),
});

pool.on("error", (error) => {
  logDatabaseError("Unexpected PostgreSQL pool error", error);
});

function logDatabaseError(operation, error) {
  const code = typeof error?.code === "string" ? error.code : "UNKNOWN";
  const message = typeof error?.message === "string"
    ? error.message.replace(/((?:postgres|postgresql):\/\/)[^\s"'@]+@/gi, "$1[REDACTED]@")
    : "Unknown database error";
  console.error(`${operation} failed [${code}]: ${message}`);
}

function sendApiError(res, error, operation) {
  logDatabaseError(operation, error);
  return res.status(500).json({ error: "The request could not be completed." });
}

// Serve the dashboard and its CSS/JavaScript from the same origin as the API.
app.use(express.static(frontendPath));
app.get("/", (req, res) => {
  res.sendFile(path.join(frontendPath, "index.html"));
});

function formatPhone(row) {
  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    release_year: row.release_year,
    price_inr: row.price_inr,
    display_size_inch: row.display_size_inch ? Number(row.display_size_inch) : null,
    display_type: row.display_type,
    resolution: row.resolution,
    refresh_rate_hz: row.refresh_rate_hz,
    processor: row.processor,
    ram_gb: row.ram_gb,
    storage_gb: row.storage_gb,
    rear_camera: row.rear_camera,
    front_camera: row.front_camera,
    battery_mah: row.battery_mah,
    charging_w: row.charging_w,
    operating_system: row.operating_system,
    network: row.network,
    weight_g: row.weight_g,
  };
}

// Database-backed health check used by Render and the dashboard.
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    logDatabaseError("Health check", error);
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

app.get("/api/dashboard", async (req, res) => {
  try {
    const phonesRes = await pool.query("SELECT COUNT(*) FROM smartphones");
    const brandsRes = await pool.query("SELECT COUNT(DISTINCT brand) FROM smartphones");

    res.json({
      total_phones: parseInt(phonesRes.rows[0].count, 10),
      total_brands: parseInt(brandsRes.rows[0].count, 10),
      status: "Dashboard API working",
    });
  } catch (error) {
    sendApiError(res, error, "Dashboard query");
  }
});

app.get("/api/phones", async (req, res) => {
  try {
    const search = (req.query.search || "").trim();
    const brand = (req.query.brand || "").trim();

    const conditions = [];
    const values = [];

    if (search) {
      values.push(`%${search}%`);
      const idx = values.length;
      conditions.push(`(brand ILIKE $${idx} OR model ILIKE $${idx} OR processor ILIKE $${idx})`);
    }

    if (brand) {
      values.push(brand);
      conditions.push(`brand ILIKE $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await pool.query(
      `SELECT * FROM smartphones ${whereClause} ORDER BY brand, model`,
      values
    );
    const phones = result.rows.map(formatPhone);

    res.json({ total: phones.length, phones });
  } catch (error) {
    sendApiError(res, error, "Phone list query");
  }
});

app.get("/api/phones/:id", async (req, res) => {
  try {
    const phoneId = parseInt(req.params.id, 10);
    if (Number.isNaN(phoneId)) {
      return res.status(400).json({ error: "Invalid phone ID" });
    }

    const result = await pool.query("SELECT * FROM smartphones WHERE id = $1", [phoneId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Phone not found" });
    }

    return res.json(formatPhone(result.rows[0]));
  } catch (error) {
    return sendApiError(res, error, "Single phone query");
  }
});

app.get("/api/brands", async (req, res) => {
  try {
    const result = await pool.query("SELECT DISTINCT brand FROM smartphones ORDER BY brand");
    res.json(result.rows.map((row) => row.brand));
  } catch (error) {
    sendApiError(res, error, "Brand query");
  }
});

app.get("/api/compare", async (req, res) => {
  try {
    const phone1Id = parseInt(req.query.phone1, 10);
    const phone2Id = parseInt(req.query.phone2, 10);

    if (!phone1Id || !phone2Id) {
      return res.status(400).json({ error: "Provide phone1 and phone2 IDs" });
    }

    if (phone1Id === phone2Id) {
      return res.status(400).json({ error: "Select two different smartphones" });
    }

    const [res1, res2] = await Promise.all([
      pool.query("SELECT * FROM smartphones WHERE id = $1", [phone1Id]),
      pool.query("SELECT * FROM smartphones WHERE id = $1", [phone2Id]),
    ]);

    if (res1.rows.length === 0 || res2.rows.length === 0) {
      return res.status(404).json({ error: "One or both smartphones were not found" });
    }

    return res.json({
      phone1: formatPhone(res1.rows[0]),
      phone2: formatPhone(res2.rows[0]),
    });
  } catch (error) {
    return sendApiError(res, error, "Phone comparison query");
  }
});

let server;

async function startServer() {
  try {
    const schema = fs.readFileSync(path.join(__dirname, "..", "database", "schema.sql"), "utf8");
    await pool.query(schema);
    console.log("PostgreSQL schema is ready.");
  } catch (error) {
    logDatabaseError("Database initialization", error);
    await pool.end();
    process.exitCode = 1;
    return;
  }

  server = app.listen(PORT, HOST, () => {
    console.log(`Smartphone Competitor Analysis listening on ${HOST}:${PORT}`);
  });
}

function shutdown() {
  const closePool = () => pool.end().finally(() => process.exit(0));
  if (server) {
    server.close(closePool);
  } else {
    closePool();
  }
}

startServer();
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
