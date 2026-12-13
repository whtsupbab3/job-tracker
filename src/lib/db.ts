import type { PoolClient } from "pg";
import { requireUser } from "./auth";
import type { ReachedStage, Status } from "./constants";
import { query, transaction } from "./pg";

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
  applied_on: string | null;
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

export async function getCvFile(id: number): Promise<(Cv & { data: Buffer }) | undefined> {
  const me = await requireUser();
  if (!Number.isSafeInteger(id)) return undefined;
  const [row] = await query<Cv & { data: Buffer }>(
    `SELECT id, label, original_name, mime, size, uploaded_at, data FROM cvs WHERE id = $1 AND user_id = $2`,
    [id, me],
  );
  return row;
}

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
    await event(input.status, input.applied_on ? noon(input.applied_on) : new Date().toISOString(), true);
  } else {
    if (input.status !== "Wishlist" && input.status !== "Applied" && input.applied_on) {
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

const FOLDER_TAKEN = "23505";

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
