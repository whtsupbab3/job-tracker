import { Pool, types, type PoolClient } from "pg";
import { requireUser } from "./auth";
import type { ReachedStage, Status } from "./constants";
import { SCHEMA_SQL } from "./schema";

// Dates/timestamps as strings, counts as numbers.
types.setTypeParser(1082, (v) => v); // date -> "YYYY-MM-DD" (no timezone shift)
types.setTypeParser(1184, (v) => new Date(v).toISOString()); // timestamptz -> ISO string
types.setTypeParser(20, (v) => Number(v)); // int8 (COUNT) -> number

export type Cv = {
  id: number;
  label: string;
  original_name: string;
  mime: string;
  size: number;
  uploaded_at: string;
};

export type CvWithUsage = Cv & { used: number; responded: number };

export type Folder = { id: number; name: string; count: number };

export type Application = {
  id: number;
  company: string;
  position: string;
  job_url: string | null;
  status: Status;
  next_step: string | null;
  applied_on: string | null; // YYYY-MM-DD
  term: string | null;
  location: string | null;
  notes: string | null;
  cv_id: number | null;
  cv_label: string | null;
  reached: ReachedStage | null;
  folder_id: number | null;
  folder_name: string | null;
  created_at: string;
  updated_at: string;
};

export type StatusEvent = {
  id: number;
  application_id: number;
  status: Status;
  at: string;
  imported: boolean;
};

export type ApplicationInput = {
  company: string;
  position: string;
  job_url: string | null;
  status: Status;
  next_step: string | null;
  applied_on: string | null;
  term: string | null;
  location: string | null;
  notes: string | null;
  cv_id: number | null;
  reached: ReachedStage | null;
  folder_id: number | null;
};

/* ------------------------------------------------------------ connection */

declare global {
  var __jobTrackerPg: { url: string; pool: Pool } | undefined;
  var __jobTrackerSchema: { sql: string; done: Promise<void> } | undefined;
}

// On globalThis to survive hot reloads; rebuilt if DATABASE_URL changes.
function pool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and point it at your Postgres database.");
  }
  const cached = globalThis.__jobTrackerPg;
  if (cached?.url === url) return cached.pool;
  if (cached) {
    void cached.pool.end().catch(() => {});
    globalThis.__jobTrackerSchema = undefined; // new database: set it up again
  }
  const created = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 5) });
  globalThis.__jobTrackerPg = { url, pool: created };
  return created;
}

/** Makes "connection refused" readable. */
function explainConnectionError(err: unknown): unknown {
  const codes = [err, ...(err instanceof AggregateError ? err.errors : [])].map(
    (e) => (e as { code?: string } | null)?.code,
  );
  if (codes.some((c) => c === "ECONNREFUSED" || c === "ENOTFOUND" || c === "ETIMEDOUT")) {
    let where = "the database in DATABASE_URL";
    try {
      const u = new URL(process.env.DATABASE_URL ?? "");
      where = `${u.hostname}:${u.port || 5432}`;
    } catch {}
    return new Error(
      `Can't reach Postgres at ${where}. Is it running? For local development start it with: docker compose up -d`,
      { cause: err },
    );
  }
  return err;
}

/** Applies the schema once per process (again if it changes). Locked against races. */
function ready(): Promise<void> {
  if (globalThis.__jobTrackerSchema?.sql === SCHEMA_SQL) return globalThis.__jobTrackerSchema.done;
  const done = (async () => {
    const client = await pool()
      .connect()
      .catch((err) => {
        throw explainConnectionError(err);
      });
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(727274)");
      await client.query(SCHEMA_SQL);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  })().catch((err) => {
    globalThis.__jobTrackerSchema = undefined; // retry on the next request
    throw err;
  });
  globalThis.__jobTrackerSchema = { sql: SCHEMA_SQL, done };
  return done;
}

type Executor = Pool | PoolClient;

async function query<T>(sql: string, params: unknown[] = [], ex?: Executor): Promise<T[]> {
  await ready();
  const result = await (ex ?? pool()).query(sql, params);
  return result.rows as T[];
}

async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/* ------------------------------------------------------------------ users */
// Not user-scoped: used before login.

export async function findPasswordHash(username: string): Promise<string | undefined> {
  const [row] = await query<{ password_hash: string }>(`SELECT password_hash FROM users WHERE username = $1`, [username]);
  return row?.password_hash;
}

/** False if the username is taken. The first account claims unowned rows. */
export async function createUser(username: string, passwordHash: string): Promise<boolean> {
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(727275)"); // serialise sign-ups for the "first user" check
    const inserted = await c.query(
      `INSERT INTO users (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING`,
      [username, passwordHash],
    );
    if (inserted.rowCount === 0) return false;
    const { rows } = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM users`);
    if (rows[0].n === 1) {
      await c.query(`UPDATE cvs SET user_id = $1 WHERE user_id IS NULL`, [username]);
      await c.query(`UPDATE applications SET user_id = $1 WHERE user_id IS NULL`, [username]);
    }
    return true;
  });
}

/* ------------------------------------------------------------------ reads */
// Everything below is scoped to requireUser(), so users only touch their own rows.

const APP_SELECT = `
  SELECT a.*, c.label AS cv_label, f.name AS folder_name
  FROM applications a
  LEFT JOIN cvs c ON c.id = a.cv_id
  LEFT JOIN folders f ON f.id = a.folder_id
`;

export async function listApplications(): Promise<Application[]> {
  const me = await requireUser();
  return query<Application>(
    `${APP_SELECT} WHERE a.user_id = $1 ORDER BY COALESCE(a.applied_on, a.created_at::date) DESC, a.id DESC`,
    [me],
  );
}

export async function getApplication(id: number): Promise<Application | undefined> {
  const me = await requireUser();
  if (!Number.isSafeInteger(id)) return undefined;
  const [row] = await query<Application>(`${APP_SELECT} WHERE a.id = $1 AND a.user_id = $2`, [id, me]);
  return row;
}

export async function listEvents(applicationId?: number): Promise<StatusEvent[]> {
  const me = await requireUser();
  const base = `SELECT e.* FROM status_events e JOIN applications a ON a.id = e.application_id WHERE a.user_id = $1`;
  return applicationId === undefined
    ? query<StatusEvent>(`${base} ORDER BY e.at, e.id`, [me])
    : query<StatusEvent>(`${base} AND e.application_id = $2 ORDER BY e.at, e.id`, [me, applicationId]);
}

export async function listCvs(): Promise<CvWithUsage[]> {
  const me = await requireUser();
  return query<CvWithUsage>(
    `
    SELECT c.id, c.label, c.original_name, c.mime, c.size, c.uploaded_at,
      COUNT(a.id)::int AS used,
      (COUNT(a.id) FILTER (
        WHERE a.status IN ('OA','Interviewing','Team matching','Waitlisted','Offer','Accepted','Rejected')
      ))::int AS responded
    FROM cvs c
    LEFT JOIN applications a ON a.cv_id = c.id AND a.status <> 'Wishlist'
    WHERE c.user_id = $1
    GROUP BY c.id
    ORDER BY c.uploaded_at DESC
  `,
    [me],
  );
}

export async function listFolders(): Promise<Folder[]> {
  const me = await requireUser();
  return query<Folder>(
    `SELECT f.id, f.name, COUNT(a.id)::int AS count
     FROM folders f LEFT JOIN applications a ON a.folder_id = f.id
     WHERE f.user_id = $1 GROUP BY f.id ORDER BY f.created_at, f.id`,
    [me],
  );
}

/** CV with file bytes. */
export async function getCvFile(id: number): Promise<(Cv & { data: Buffer }) | undefined> {
  const me = await requireUser();
  if (!Number.isSafeInteger(id)) return undefined;
  const [row] = await query<Cv & { data: Buffer }>(
    `SELECT id, label, original_name, mime, size, uploaded_at, data FROM cvs WHERE id = $1 AND user_id = $2`,
    [id, me],
  );
  return row;
}

/* ----------------------------------------------------------------- writes */

export async function insertCv(cv: Omit<Cv, "id" | "uploaded_at"> & { data: Buffer }): Promise<number> {
  const me = await requireUser();
  const [row] = await query<{ id: number }>(
    `INSERT INTO cvs (label, original_name, mime, size, data, user_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [cv.label, cv.original_name, cv.mime, cv.size, cv.data, me],
  );
  return row.id;
}

export async function deleteCvRow(id: number) {
  const me = await requireUser();
  await query(`DELETE FROM cvs WHERE id = $1 AND user_id = $2`, [id, me]);
}

const noon = (date: string) => `${date}T12:00:00.000Z`;

// Drop a CV/folder id that isn't the user's.
const OWNED_CV = (cvParam: string, userParam: string) =>
  `(SELECT id FROM cvs WHERE id = ${cvParam} AND user_id = ${userParam})`;
const OWNED_FOLDER = (folderParam: string, userParam: string) =>
  `(SELECT id FROM folders WHERE id = ${folderParam} AND user_id = ${userParam})`;

async function insertApplicationWith(
  c: PoolClient,
  me: string,
  input: ApplicationInput,
  imported: boolean,
): Promise<number> {
  const {
    rows: [{ id }],
  } = await c.query<{ id: number }>(
    `INSERT INTO applications (company, position, job_url, status, next_step, applied_on, term, location, notes, cv_id, reached, user_id, folder_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, ${OWNED_CV("$10::int", "$12")}, $11, $12, ${OWNED_FOLDER("$13::int", "$12")}) RETURNING id`,
    [
      input.company,
      input.position,
      input.job_url,
      input.status,
      input.next_step,
      input.applied_on,
      input.term,
      input.location,
      input.notes,
      input.cv_id,
      input.reached,
      me,
      input.folder_id,
    ],
  );
  const event = (status: Status, at: string, isImported = false) =>
    c.query(`INSERT INTO status_events (application_id, status, at, imported) VALUES ($1, $2, $3, $4)`, [
      id,
      status,
      at,
      isImported,
    ]);

  if (imported) {
    // Only the current status is known.
    await event(input.status, input.applied_on ? noon(input.applied_on) : new Date().toISOString(), true);
  } else {
    if (input.status !== "Wishlist" && input.status !== "Applied" && input.applied_on) {
      // Logged late: record "Applied" on its real date.
      await event("Applied", noon(input.applied_on));
    }
    await event(
      input.status,
      input.status === "Applied" && input.applied_on ? noon(input.applied_on) : new Date().toISOString(),
    );
  }
  return id;
}

export async function insertApplication(input: ApplicationInput): Promise<number> {
  const me = await requireUser();
  return transaction((c) => insertApplicationWith(c, me, input, false));
}

export async function importApplications(rows: ApplicationInput[]): Promise<number> {
  const me = await requireUser();
  return transaction(async (c) => {
    for (const row of rows) await insertApplicationWith(c, me, row, true);
    return rows.length;
  });
}

export async function updateApplicationRow(id: number, input: ApplicationInput) {
  const me = await requireUser();
  await transaction(async (c) => {
    const { rows } = await c.query<{ status: string }>(
      `SELECT status FROM applications WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [id, me],
    );
    if (!rows[0]) throw new Error("Application not found");
    await c.query(
      `UPDATE applications SET company = $1, position = $2, job_url = $3, status = $4, next_step = $5, applied_on = $6,
         term = $7, location = $8, notes = $9, cv_id = ${OWNED_CV("$10::int", "$13")}, reached = $11,
         folder_id = ${OWNED_FOLDER("$14::int", "$13")}, updated_at = now()
       WHERE id = $12 AND user_id = $13`,
      [
        input.company,
        input.position,
        input.job_url,
        input.status,
        input.next_step,
        input.applied_on,
        input.term,
        input.location,
        input.notes,
        input.cv_id,
        input.reached,
        id,
        me,
        input.folder_id,
      ],
    );
    if (rows[0].status !== input.status) {
      await c.query(`INSERT INTO status_events (application_id, status) VALUES ($1, $2)`, [id, input.status]);
    }
  });
}

export async function setStatusRow(id: number, status: Status) {
  const me = await requireUser();
  await transaction(async (c) => {
    const { rows } = await c.query<{ status: string }>(
      `SELECT status FROM applications WHERE id = $1 AND user_id = $2 FOR UPDATE`,
      [id, me],
    );
    if (!rows[0]) throw new Error("Application not found");
    if (rows[0].status === status) return;
    await c.query(
      `UPDATE applications
         SET status = $2::text,
             applied_on = COALESCE(applied_on, CASE WHEN $2::text = 'Applied' THEN current_date END),
             updated_at = now()
       WHERE id = $1`,
      [id, status],
    );
    await c.query(`INSERT INTO status_events (application_id, status) VALUES ($1, $2)`, [id, status]);
  });
}

export async function deleteApplicationRow(id: number) {
  const me = await requireUser();
  await query(`DELETE FROM applications WHERE id = $1 AND user_id = $2`, [id, me]);
}

/* ---------------------------------------------------------------- folders */

const FOLDER_TAKEN = "23505"; // unique_violation on (user_id, lower(name))

export async function insertFolder(name: string): Promise<number> {
  const me = await requireUser();
  try {
    const [row] = await query<{ id: number }>(`INSERT INTO folders (user_id, name) VALUES ($1, $2) RETURNING id`, [me, name]);
    return row.id;
  } catch (err) {
    if ((err as { code?: string }).code === FOLDER_TAKEN) throw new Error(`You already have a folder called "${name}".`);
    throw err;
  }
}

export async function renameFolderRow(id: number, name: string) {
  const me = await requireUser();
  try {
    await query(`UPDATE folders SET name = $1 WHERE id = $2 AND user_id = $3`, [name, id, me]);
  } catch (err) {
    if ((err as { code?: string }).code === FOLDER_TAKEN) throw new Error(`You already have a folder called "${name}".`);
    throw err;
  }
}

export async function deleteFolderRow(id: number) {
  const me = await requireUser();
  await query(`DELETE FROM folders WHERE id = $1 AND user_id = $2`, [id, me]);
}

/** Moves applications into a folder, or out of any folder with null. */
export async function moveApplicationsRow(ids: number[], folderId: number | null) {
  const me = await requireUser();
  const clean = ids.filter(Number.isSafeInteger);
  if (clean.length === 0) return;
  if (folderId !== null) {
    const [owned] = await query(`SELECT 1 FROM folders WHERE id = $1 AND user_id = $2`, [folderId, me]);
    if (!owned) throw new Error("Folder not found.");
  }
  await query(`UPDATE applications SET folder_id = $1, updated_at = now() WHERE id = ANY($2::int[]) AND user_id = $3`, [
    folderId,
    clean,
    me,
  ]);
}
