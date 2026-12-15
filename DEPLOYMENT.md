# Bundaset Junior School — Multi-Platform Deployment Architecture

The project is split into three independent directories so the **Frontend**, **Backend**, and **Database** can be hosted on different platforms:

```text
├── frontend/    # Static website, Admin CMS UI & Parent Portal UI (Vercel / Netlify / Cloudflare Pages)
├── backend/     # Standalone Node.js REST API + CORS + Auth + Media server (Render / Railway / Fly.io / VPS)
└── database/    # PostgreSQL schema, seed script & local JSON snapshots (Supabase / Neon / Railway Postgres)
```

---

## 1. Host the Database (`database/`)
Recommended platforms: **Neon**, **Supabase**, **Railway Postgres**, or **Render Postgres**.

1. Create a new PostgreSQL database on your provider and copy its connection string (`DATABASE_URL`).
2. Run the schema & initial seed from `database/`:
   ```bash
   cd database
   npm install
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require" npm run seed
   ```
   *(If you already customized local data in `database/data/*.json`, `seed.js` automatically migrates it into Postgres without overwriting existing rows.)*

---

## 2. Host the Backend API (`backend/`)
Recommended platforms: **Render**, **Railway**, **Fly.io**, **DigitalOcean App Platform**, or a Docker host (`backend/Dockerfile`).

1. Set the service **Root Directory** to `backend`.
2. Build Command: `npm install`
   Start Command: `npm start`
3. Configure Environment Variables (see `backend/.env.example`):
   - `DB_DRIVER=postgres`
   - `DATABASE_URL=postgresql://...` *(from Step 1)*
   - `DATABASE_SSL=true`
   - `SERVE_FRONTEND=false`
   - `COOKIE_CROSS_SITE=true`
   - `FRONTEND_ORIGINS=https://your-frontend-domain.vercel.app` *(comma-separated allowed origins)*
4. Verify deployment health at `https://your-backend-host/api/health` (`dbDriver: "postgres"`).

---

## 3. Host the Frontend (`frontend/`)
Recommended platforms: **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages**.

1. Set `apiBaseUrl` in `frontend/config.js` to your hosted backend URL (without a trailing slash):
   ```js
   apiBaseUrl: "https://your-bundaset-backend.onrender.com"
   ```
2. Deploy with **Root Directory** set to `frontend` (`vercel.json` and `netlify.toml` are already configured with no build step required).
3. Ensure `FRONTEND_ORIGINS` on the backend includes your exact deployed frontend URL.

---

## Local Full-Stack Development
From the repository root, run the backend with built-in static serving against `frontend/` and local JSON persistence in `database/data/`:

```bash
node backend/server.js
```

Open `http://127.0.0.1:4173` in your browser.
