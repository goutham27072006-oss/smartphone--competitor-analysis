const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.PORT) || 5001;

app.use(cors());
app.use(express.json());

// Clean SQLAlchemy prefix (e.g., postgresql+psycopg:// -> postgresql://)
const rawDbUrl = process.env.DATABASE_URL || "";
const connectionString = rawDbUrl.replace(/\+psycopg2?/, "");

const pool = new Pool({
  connectionString,
});

// Helper to ensure numeric fields match your Flask JSON format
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

// 1. Home Route
app.get("/", (req, res) => {
  res.json({
    project: "Smartphone Competitor Analysis",
    backend: "Node.js",
    database: "PostgreSQL",
    status: "Running successfully",
  });
});

// 2. Health Check
app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      status: "success",
      database: "Connected successfully",
    });
  } catch (error) {
    res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
});

// 3. Dashboard Stats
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
    res.status(500).json({ error: error.message });
  }
});

// 4. Get All Phones (with optional ?search= and ?brand= filters)
app.get("/api/phones", async (req, res) => {
  try {
    const search = (req.query.search || "").trim();
    const brand = (req.query.brand || "").trim();

    const conditions = [];
    const values = [];

    if (search) {
      values.push(`%${search}%`);
      const idx = values.length;
      conditions.push(
        `(brand ILIKE $${idx} OR model ILIKE $${idx} OR processor ILIKE $${idx})`
      );
    }

    if (brand) {
      values.push(brand);
      conditions.push(`brand ILIKE $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const query = `SELECT * FROM smartphones ${whereClause} ORDER BY brand, model`;

    const result = await pool.query(query, values);
    const phones = result.rows.map(formatPhone);

    res.json({
      total: phones.length,
      phones,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. Get Single Phone by ID
app.get("/api/phones/:id", async (req, res) => {
  try {
    const phoneId = parseInt(req.params.id, 10);
    if (isNaN(phoneId)) {
      return res.status(400).json({ error: "Invalid phone ID" });
    }

    const result = await pool.query("SELECT * FROM smartphones WHERE id = $1", [phoneId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Phone not found" });
    }

    res.json(formatPhone(result.rows[0]));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Get Distinct Brands
app.get("/api/brands", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT DISTINCT brand FROM smartphones ORDER BY brand"
    );
    const brands = result.rows.map((row) => row.brand);
    res.json(brands);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Compare Two Phones (?phone1=1&phone2=2)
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

    res.json({
      phone1: formatPhone(res1.rows[0]),
      phone2: formatPhone(res2.rows[0]),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Node.js backend running on http://localhost:${PORT}`);
});