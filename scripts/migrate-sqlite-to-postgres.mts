// Copies the old SQLite data (data/tracker.db + data/uploads) into an existing
// account in Postgres. Skips if that account already has data.
//   npm run db:import-sqlite -- --user <username> [path/to/tracker.db]

import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { SCHEMA_SQL } from "../src/lib/schema.ts";

type Row = Record<string, string | number | null>;

const args = process.argv.slice(2);
const userFlag = args.indexOf("--user");
const owner = userFlag >= 0 ? args[userFlag + 1]?.trim().toLowerCase() : undefined;
const positional = args.filter((_, i) => i !== userFlag && i !== userFlag + 1);
if (!owner) {
  console.error("Say whose data this is: npm run db:import-sqlite -- --user <username>");
  process.exit(1);
}
const dbPath = path.resolve(positional[0] ?? "data/tracker.db");
const uploadsDir = path.join(path.dirname(dbPath), "uploads");
const url = process.env.DATABASE_URL;

if (!url) {
  console.error("DATABASE_URL is not set (put it in .env.local or pass it in the environment).");
  process.exit(1);
}
if (!fs.existsSync(dbPath)) {
  console.error(`No SQLite database at ${dbPath}`);
  process.exit(1);
}

const sqlite = new DatabaseSync(dbPath, { readOnly: true });
const all = (sql: string) => sqlite.prepare(sql).all() as Row[];
const appColumns = all("PRAGMA table_info(applications)").map((c) => c.name);

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  await client.query(SCHEMA_SQL);
  const user = await client.query("SELECT 1 FROM users WHERE username = $1", [owner]);
  if (user.rowCount === 0) {
    console.error(`No account "${owner}". Sign up in the app first, then run this again.`);
    process.exit(1);
  }
  const { rows } = await client.query<{ apps: number; cvs: number }>(
    `SELECT (SELECT count(*) FROM applications WHERE user_id = $1)::int AS apps,
            (SELECT count(*) FROM cvs WHERE user_id = $1)::int AS cvs`,
    [owner],
  );
  if (rows[0].apps > 0 || rows[0].cvs > 0) {
    console.error(
      `"${owner}" already has ${rows[0].apps} applications and ${rows[0].cvs} CVs; not importing, to avoid duplicates.`,
    );
    process.exit(1);
  }

  await client.query("BEGIN");

  // New ids: old ones may clash with other accounts.
  const cvIds = new Map<number, number>();
  const appIds = new Map<number, number>();
  for (const cv of all("SELECT * FROM cvs ORDER BY id")) {
    const file = path.join(uploadsDir, path.basename(String(cv.stored_name)));
    if (!fs.existsSync(file)) {
      console.warn(`  skipping CV "${cv.label}": file ${file} is missing`);
      continue;
    }
    const data = fs.readFileSync(file);
    const res = await client.query<{ id: number }>(
      `INSERT INTO cvs (label, original_name, mime, size, data, uploaded_at, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [cv.label, cv.original_name, cv.mime, data.length, data, cv.uploaded_at, owner],
    );
    cvIds.set(Number(cv.id), res.rows[0].id);
  }

  const apps = all("SELECT * FROM applications ORDER BY id");
  for (const a of apps) {
    const res = await client.query<{ id: number }>(
      `INSERT INTO applications (company, position, job_url, status, next_step, applied_on, term, location, notes,
         cv_id, reached, created_at, updated_at, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
      [
        a.company,
        a.position ?? "",
        a.job_url,
        a.status,
        a.next_step,
        a.applied_on || null,
        a.term,
        a.location,
        a.notes,
        a.cv_id !== null ? (cvIds.get(Number(a.cv_id)) ?? null) : null,
        appColumns.includes("reached") ? a.reached : null,
        a.created_at,
        a.updated_at,
        owner,
      ],
    );
    appIds.set(Number(a.id), res.rows[0].id);
  }

  const events = all("SELECT * FROM status_events ORDER BY id");
  for (const e of events) {
    const appId = appIds.get(Number(e.application_id));
    if (appId === undefined) continue;
    await client.query(
      `INSERT INTO status_events (application_id, status, at, imported) VALUES ($1, $2, $3, $4)`,
      [appId, e.status, e.at, Boolean(e.imported)],
    );
  }

  await client.query("COMMIT");
  console.log(`Imported ${apps.length} applications, ${cvIds.size} CVs and ${events.length} status events for "${owner}".`);
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  throw err;
} finally {
  await client.end();
  sqlite.close();
}
