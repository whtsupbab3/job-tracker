import pg from "pg";
import { SCHEMA_SQL } from "../src/lib/schema.ts";

const args = process.argv.slice(2);
const user = args[args.indexOf("--user") + 1]?.trim().toLowerCase();
const sourceUrl = process.env.DATABASE_URL;
const targetUrl = process.env.TARGET_DATABASE_URL;

if (!args.includes("--user") || !user) fail("Usage: npm run db:copy-user -- --user <username>");
if (!sourceUrl) fail("DATABASE_URL (the source) is not set.");
if (!targetUrl) fail("TARGET_DATABASE_URL is not set.");
if (sourceUrl === targetUrl) fail("Source and target are the same database.");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const source = new pg.Client({ connectionString: sourceUrl });
const target = new pg.Client({ connectionString: targetUrl });
await source.connect();
await target.connect();

try {
  const account = (await source.query("SELECT * FROM users WHERE username = $1", [user])).rows[0];
  if (!account) fail(`No account "${user}" in the source database.`);

  await target.query(SCHEMA_SQL);
  await target.query("BEGIN");

  const created = await target.query(
    `INSERT INTO users (username, password_hash, created_at, email, email_verified_at, password_changed_at, google_sub)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (username) DO NOTHING`,
    [account.username, account.password_hash, account.created_at, account.email ?? null,
     account.email_verified_at ?? null, account.password_changed_at ?? null, account.google_sub ?? null],
  );
  const existing = (
    await target.query(
      `SELECT (SELECT count(*) FROM applications WHERE user_id = $1)::int AS apps,
              (SELECT count(*) FROM cvs WHERE user_id = $1)::int AS cvs`,
      [user],
    )
  ).rows[0];
  if (existing.apps > 0 || existing.cvs > 0) {
    await target.query("ROLLBACK");
    fail(`"${user}" already has ${existing.apps} applications and ${existing.cvs} CVs in the target. Nothing copied.`);
  }

  const cvIds = new Map<number, number>();
  const cvs = (await source.query("SELECT * FROM cvs WHERE user_id = $1 ORDER BY id", [user])).rows;
  for (const cv of cvs) {
    const { rows } = await target.query(
      `INSERT INTO cvs (label, original_name, mime, size, data, uploaded_at, user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [cv.label, cv.original_name, cv.mime, cv.size, cv.data, cv.uploaded_at, user],
    );
    cvIds.set(cv.id, rows[0].id);
  }

  const folderIds = new Map<number, number>();
  const folders = (await source.query("SELECT * FROM folders WHERE user_id = $1 ORDER BY id", [user])).rows;
  for (const f of folders) {
    const { rows } = await target.query(
      "INSERT INTO folders (user_id, name, created_at) VALUES ($1, $2, $3) RETURNING id",
      [user, f.name, f.created_at],
    );
    folderIds.set(f.id, rows[0].id);
  }

  const appIds = new Map<number, number>();
  const apps = (await source.query("SELECT * FROM applications WHERE user_id = $1 ORDER BY id", [user])).rows;
  for (const a of apps) {
    const { rows } = await target.query(
      `INSERT INTO applications (company, position, job_url, status, next_step, applied_on, term, location, notes,
         cv_id, reached, created_at, updated_at, user_id, folder_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id`,
      [
        a.company, a.position, a.job_url, a.status, a.next_step, a.applied_on, a.term, a.location, a.notes,
        a.cv_id === null ? null : (cvIds.get(a.cv_id) ?? null), a.reached, a.created_at, a.updated_at, user,
        a.folder_id === null ? null : (folderIds.get(a.folder_id) ?? null),
      ],
    );
    appIds.set(a.id, rows[0].id);
  }

  const events = (
    await source.query(
      `SELECT e.* FROM status_events e JOIN applications a ON a.id = e.application_id
       WHERE a.user_id = $1 ORDER BY e.id`,
      [user],
    )
  ).rows;
  for (const e of events) {
    await target.query("INSERT INTO status_events (application_id, status, at, imported) VALUES ($1, $2, $3, $4)", [
      appIds.get(e.application_id), e.status, e.at, e.imported,
    ]);
  }

  await target.query("COMMIT");
  console.log(
    `Copied "${user}": ${apps.length} applications, ${folders.length} folders, ${cvs.length} CVs, ${events.length} history entries` +
      (created.rowCount ? " (account created; same password as before)." : " (existing account kept)."),
  );
} catch (err) {
  await target.query("ROLLBACK").catch(() => {});
  throw err;
} finally {
  await source.end();
  await target.end();
}
