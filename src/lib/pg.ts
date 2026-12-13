import { Pool, types, type PoolClient } from "pg";
import { SCHEMA_SQL } from "./schema";

types.setTypeParser(1082, (v) => v);
types.setTypeParser(1184, (v) => new Date(v).toISOString());
types.setTypeParser(20, (v) => Number(v));

declare global {
  var __jobTrackerPg: { url: string; pool: Pool } | undefined;
  var __jobTrackerSchema: { sql: string; done: Promise<void> } | undefined;
}

function pool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and point it at your Postgres database.");
  }
  const cached = globalThis.__jobTrackerPg;
  if (cached?.url === url) return cached.pool;
  if (cached) {
    void cached.pool.end().catch(() => {});
    globalThis.__jobTrackerSchema = undefined;
  }
  const created = new Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_MAX ?? 5) });
  globalThis.__jobTrackerPg = { url, pool: created };
  return created;
}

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
    globalThis.__jobTrackerSchema = undefined;
    throw err;
  });
  globalThis.__jobTrackerSchema = { sql: SCHEMA_SQL, done };
  return done;
}

export type Executor = Pool | PoolClient;

export async function query<T>(sql: string, params: unknown[] = [], ex?: Executor): Promise<T[]> {
  await ready();
  const result = await (ex ?? pool()).query(sql, params);
  return result.rows as T[];
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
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
