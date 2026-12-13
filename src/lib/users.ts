import crypto from "node:crypto";
import { query, transaction } from "./pg";

export type User = {
  username: string;
  password_hash: string;
  email: string | null;
  email_verified_at: string | null;
  password_changed_at: string | null;
};

export type TokenPurpose = "verify" | "reset";

const sha256 = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

export async function getUser(username: string): Promise<User | undefined> {
  const [row] = await query<User>(`SELECT * FROM users WHERE username = $1`, [username]);
  return row;
}

/** By username, or by email when it contains "@" (a confirmed address wins). */
export async function findUserForLogin(identifier: string): Promise<User | undefined> {
  if (!identifier.includes("@")) return getUser(identifier);
  const [row] = await query<User>(
    `SELECT * FROM users WHERE lower(email) = lower($1) ORDER BY email_verified_at IS NULL, created_at LIMIT 1`,
    [identifier],
  );
  return row;
}

export async function findVerifiedByEmail(email: string): Promise<User | undefined> {
  const [row] = await query<User>(`SELECT * FROM users WHERE lower(email) = lower($1) AND email_verified_at IS NOT NULL`, [
    email,
  ]);
  return row;
}

export async function findUnverifiedByEmail(email: string): Promise<User | undefined> {
  const [row] = await query<User>(
    `SELECT * FROM users WHERE lower(email) = lower($1) AND email_verified_at IS NULL ORDER BY created_at DESC LIMIT 1`,
    [email],
  );
  return row;
}

export async function emailTakenByOther(email: string, username: string): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM users WHERE lower(email) = lower($1) AND email_verified_at IS NOT NULL AND username <> $2`,
    [email, username],
  );
  return rows.length > 0;
}

/** The first account claims rows from before accounts existed. */
export async function createUser(
  username: string,
  passwordHash: string,
  email: string,
): Promise<"ok" | "username-taken" | "email-taken"> {
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(727275)");
    await c.query(
      `DELETE FROM users WHERE email IS NOT NULL AND email_verified_at IS NULL AND created_at < now() - interval '7 days'`,
    );
    const taken = await c.query(`SELECT 1 FROM users WHERE lower(email) = lower($1) AND email_verified_at IS NOT NULL`, [
      email,
    ]);
    if (taken.rowCount) return "email-taken";
    const inserted = await c.query(
      `INSERT INTO users (username, password_hash, email) VALUES ($1, $2, $3) ON CONFLICT (username) DO NOTHING`,
      [username, passwordHash, email],
    );
    if (inserted.rowCount === 0) return "username-taken";
    const { rows } = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM users`);
    if (rows[0].n === 1) {
      await c.query(`UPDATE cvs SET user_id = $1 WHERE user_id IS NULL`, [username]);
      await c.query(`UPDATE applications SET user_id = $1 WHERE user_id IS NULL`, [username]);
    }
    return "ok";
  });
}

export async function deleteUnverifiedUser(username: string) {
  await query(`DELETE FROM users WHERE username = $1 AND email_verified_at IS NULL`, [username]);
}

/** Returns the raw token for the link; only its hash is stored. */
export async function createToken(username: string, purpose: TokenPurpose, email: string | null, ttlMs: number) {
  const raw = crypto.randomBytes(32).toString("base64url");
  await transaction(async (c) => {
    await c.query(`DELETE FROM auth_tokens WHERE username = $1 AND purpose = $2 AND used_at IS NULL`, [username, purpose]);
    await c.query(
      `INSERT INTO auth_tokens (token_hash, username, purpose, email, expires_at) VALUES ($1, $2, $3, $4, $5)`,
      [sha256(raw), username, purpose, email, new Date(Date.now() + ttlMs)],
    );
  });
  return raw;
}

type TokenRow = { username: string; email: string | null };

export async function peekToken(raw: string, purpose: TokenPurpose): Promise<TokenRow | undefined> {
  const [row] = await query<TokenRow>(
    `SELECT username, email FROM auth_tokens
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()`,
    [sha256(raw), purpose],
  );
  return row;
}

export async function consumeToken(raw: string, purpose: TokenPurpose): Promise<TokenRow | undefined> {
  const [row] = await query<TokenRow>(
    `UPDATE auth_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING username, email`,
    [sha256(raw), purpose],
  );
  return row;
}

export async function lastTokenAt(username: string, purpose: TokenPurpose): Promise<number | null> {
  const [row] = await query<{ created_at: string }>(
    `SELECT created_at FROM auth_tokens WHERE username = $1 AND purpose = $2 AND used_at IS NULL ORDER BY created_at DESC LIMIT 1`,
    [username, purpose],
  );
  return row ? Date.parse(row.created_at) : null;
}

/** Email waiting for confirmation, if any. */
export async function pendingEmail(username: string): Promise<string | null> {
  const [row] = await query<{ email: string }>(
    `SELECT email FROM auth_tokens WHERE username = $1 AND purpose = 'verify' AND used_at IS NULL AND expires_at > now()
     ORDER BY created_at DESC LIMIT 1`,
    [username],
  );
  return row?.email ?? null;
}

/** False if another account confirmed this address first. */
export async function markEmailVerified(username: string, email: string): Promise<boolean> {
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(727276)");
    const taken = await c.query(
      `SELECT 1 FROM users WHERE lower(email) = lower($1) AND email_verified_at IS NOT NULL AND username <> $2`,
      [email, username],
    );
    if (taken.rowCount) return false;
    await c.query(`UPDATE users SET email = $2, email_verified_at = now() WHERE username = $1`, [username, email]);
    return true;
  });
}

export async function setPassword(username: string, passwordHash: string, changedAt: Date) {
  await transaction(async (c) => {
    await c.query(`UPDATE users SET password_hash = $2, password_changed_at = $3 WHERE username = $1`, [
      username,
      passwordHash,
      changedAt,
    ]);
    await c.query(`DELETE FROM auth_tokens WHERE username = $1 AND purpose = 'reset'`, [username]);
  });
}
