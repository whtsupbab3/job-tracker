import { query, transaction, type Executor } from "./pg";

export type User = {
  username: string;
  password_hash: string | null;
  google_sub: string | null;
  email: string | null;
  email_verified_at: string | null;
  password_changed_at: string | null;
};

export async function getUser(username: string): Promise<User | undefined> {
  const [row] = await query<User>(`SELECT * FROM users WHERE username = $1`, [username]);
  return row;
}

/** The first account claims rows from before accounts existed. */
async function claimIfFirst(c: Executor, username: string) {
  const { rows } = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM users`);
  if (rows[0].n === 1) {
    await c.query(`UPDATE cvs SET user_id = $1 WHERE user_id IS NULL`, [username]);
    await c.query(`UPDATE applications SET user_id = $1 WHERE user_id IS NULL`, [username]);
  }
}

export async function signInWithGoogle(sub: string, email: string): Promise<string> {
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(727275)");
    const linked = await c.query<{ username: string }>(`SELECT username FROM users WHERE google_sub = $1`, [sub]);
    if (linked.rows[0]) return linked.rows[0].username;

    const owner = await c.query<{ username: string; google_sub: string | null }>(
      `SELECT username, google_sub FROM users WHERE lower(email) = lower($1) AND email_verified_at IS NOT NULL`,
      [email],
    );
    if (owner.rows[0]?.google_sub) throw new GoogleAccountMismatch();
    if (owner.rows[0]) {
      await c.query(`UPDATE users SET google_sub = $2 WHERE username = $1`, [owner.rows[0].username, sub]);
      return owner.rows[0].username;
    }

    const base = usernameFromEmail(email);
    for (let n = 1; ; n++) {
      const username = n === 1 ? base : `${base.slice(0, 32 - String(n).length)}${n}`;
      const inserted = await c.query(
        `INSERT INTO users (username, password_hash, email, email_verified_at, google_sub)
         VALUES ($1, NULL, $2, now(), $3) ON CONFLICT (username) DO NOTHING`,
        [username, email, sub],
      );
      if (inserted.rowCount) {
        await claimIfFirst(c, username);
        return username;
      }
    }
  });
}

export class GoogleAccountMismatch extends Error {}

function usernameFromEmail(email: string): string {
  const name = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_-]+/g, "").slice(0, 32);
  return name.length >= 3 ? name : `${name}user`.slice(0, 32);
}
