# Job Tracker

Keep track of your job applications: the posting, the CV you sent, notes and where each one stands. The stats page shows your response rate, how far applications get, and which CV works best.

Everyone has their own account and sees only their own data.

## Run it locally

You need Node 22.18+ and Docker.

```bash
docker compose up -d          # start the database
cp .env.example .env.local    # then set SESSION_SECRET in it
npm install
npm run dev                   # open http://localhost:3000 and sign up
```

## Put it on Railway

1. Add a **PostgreSQL** service and a service for this repo.
2. Set these variables on the app:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `SESSION_SECRET` = any long random string (`openssl rand -base64 32`)
3. Deploy.

Everything, CVs included, is stored in the database, so you don't need a volume.

## Bring in existing data

**From a spreadsheet:** in Google Sheets choose File → Download → CSV, then upload it on the **Import** page.

**From the old SQLite version:** sign up, then run:

```bash
npm run db:import-sqlite -- --user <your-username>
```

Add `DATABASE_URL="..."` in front to import into another database, such as Railway's.
