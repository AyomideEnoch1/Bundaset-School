# Bundaset School — Database Layer

This folder contains everything needed to provision and seed the **PostgreSQL** database independently on platforms such as **Supabase**, **Neon**, **Railway Postgres**, **Render Postgres**, or **AWS RDS**, while `data/` holds local JSON snapshots for zero-dependency local development.

## Files
- `schema.sql` — Idempotent PostgreSQL schema (CMS content, admin auth & sessions, submissions, parent accounts, students, parent sessions, parent messages, and uploaded media).
- `seed.js` — Applies `schema.sql` and seeds initial CMS, admin, parent, and student records if not already present (can migrate existing `database/data/*.json` snapshots directly into Postgres).
- `data/` — Local JSON fallback files used automatically when `DATABASE_URL` is unset.
- `uploads/` — Local upload folder used in JSON storage mode (in Postgres mode, uploads are stored in `uploaded_media`).

## Provision on a Hosted Postgres Platform
1. Create a PostgreSQL instance on Neon, Supabase, Railway, or Render and copy `DATABASE_URL`.
2. Install dependencies inside `database/` and run the schema + seed script:
   ```bash
   cd database
   npm install
   DATABASE_URL="postgresql://..." npm run seed
   ```
   Or paste the contents of `schema.sql` into your provider's SQL editor (Supabase SQL Editor / Neon Console) and then run `npm run seed`.
