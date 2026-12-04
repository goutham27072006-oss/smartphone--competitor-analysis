# Smartphone Competitor Analysis

A smartphone market-analysis dashboard with a static HTML/CSS/JavaScript frontend, an Express API, and PostgreSQL. Express serves the dashboard and API from one origin, so the public website URL is also the API origin.

## Project structure

```text
├── backend/
│   ├── server.js
│   └── .env.example
├── database/
│   ├── schema.sql
│   └── smartphones.csv
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
├── package.json
├── package-lock.json
├── render.yaml
└── README.md
```

## Requirements

- Node.js 18 or newer
- PostgreSQL (local for development; Render PostgreSQL for hosted deployment)

## Run locally

1. Create a PostgreSQL database, then apply the schema and dataset:

   ```bash
   createdb smartphone_competitor_analysis
   psql -d smartphone_competitor_analysis -f database/schema.sql
   psql -d smartphone_competitor_analysis -c "\\copy smartphones (id, brand, model, release_year, price_inr, display_size_inch, display_type, resolution, refresh_rate_hz, processor, ram_gb, storage_gb, rear_camera, front_camera, battery_mah, charging_w, operating_system, network, weight_g) FROM 'database/smartphones.csv' WITH (FORMAT csv, HEADER true)"
   ```

   Run the CSV import only once on an empty table. The CSV has explicit IDs; after importing, reset the identity sequence before inserting any new rows:

   ```sql
   SELECT setval(
     pg_get_serial_sequence('smartphones', 'id'),
     COALESCE((SELECT MAX(id) FROM smartphones), 1),
     true
   );
   ```

2. Configure the local connection. Copy `backend/.env.example` to `backend/.env`, then set `DATABASE_URL` to your own local PostgreSQL connection string. Never commit `backend/.env` or put production credentials in source control.

   ```dotenv
   DATABASE_URL=postgresql://localhost:5432/smartphone_competitor_analysis
   PORT=5001
   ```

   If your local PostgreSQL setup requires a username/password, keep that full connection string only in the ignored `backend/.env` file.

3. Install and start the application from the repository root:

   ```bash
   npm ci
   npm start
   ```

4. Open <http://localhost:5001/>. The frontend is served by Express; do not open `frontend/index.html` directly or use a separate static server.

5. Test the API and database connection:

   ```bash
   curl -i http://localhost:5001/api/health
   curl http://localhost:5001/api/dashboard
   curl http://localhost:5001/api/phones
   curl http://localhost:5001/api/brands
   curl 'http://localhost:5001/api/compare?phone1=1&phone2=2'
   ```

## Deploy on Render

The root-level `render.yaml` is a Render Blueprint. It configures one Node web service and one PostgreSQL database; the database's connection string is injected into the service as `DATABASE_URL`. No credentials belong in the repository.

1. Push this repository, including `render.yaml`, to GitHub.
2. In Render, choose **New → Blueprint**, connect `goutham27072006-oss/smartphone--competitor-analysis`, and deploy the Blueprint from the repository's `main` branch. Review the services and plans shown by Render before confirming; Render plan availability and pricing can change.
3. Wait for the PostgreSQL instance and web service to become available. The Blueprint wires the database connection automatically. If your Render dashboard reports a database connection setting as missing, set the web service's `DATABASE_URL` to the database's **internal** connection string using Render's environment-variable UI—never commit it.
4. On startup, the service applies `database/schema.sql` to create any missing tables and indexes. Import the dataset as described below; the service does not seed or substitute data. Once the import is complete, open the web service URL shown in Render. The root URL serves the dashboard; `/api/health` is the health-check endpoint.

### Render database CSV import

The Blueprint creates an empty database. After the Render database is ready, copy its **external** database URL from the Render database page (use it only in your shell, not source files) and run these commands from the repository root. The schema command is optional because the service applies the schema on startup; it is safe to rerun. Replace the prompt value with the database URL; do not paste it into chat or commit it:

```bash
export DATABASE_URL='paste-your-render-external-database-url-here'
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -c "\\copy smartphones (id, brand, model, release_year, price_inr, display_size_inch, display_type, resolution, refresh_rate_hz, processor, ram_gb, storage_gb, rear_camera, front_camera, battery_mah, charging_w, operating_system, network, weight_g) FROM 'database/smartphones.csv' WITH (FORMAT csv, HEADER true)"
psql "$DATABASE_URL" -c "SELECT setval(pg_get_serial_sequence('smartphones', 'id'), COALESCE((SELECT MAX(id) FROM smartphones), 1), true);"
unset DATABASE_URL
```

Your client IP may need to be allowed for external database access. Alternatively, connect to the database from a Render shell and transfer the CSV there first. Do not run the CSV import twice unless you have emptied the table; IDs are primary keys.

### Verify after deployment

Use the URL provided by Render:

```bash
curl -i https://YOUR-SERVICE.onrender.com/
curl -i https://YOUR-SERVICE.onrender.com/api/health
curl https://YOUR-SERVICE.onrender.com/api/dashboard
```

The health check confirms both the web process and PostgreSQL connection. Also check `/api/phones`, `/api/brands`, and the comparison controls in a browser. Deployment is not complete until the schema and CSV data are loaded and these checks pass.

## Security notes

- `.env` files are ignored by Git; only placeholder/local examples belong in `.env.example`.
- Set production secrets through Render's environment-variable controls or a managed database reference.
- Do not expose the database's external URL in public logs, screenshots, browser code, or repository files.
