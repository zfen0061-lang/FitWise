import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { readFileSync } from "node:fs";

type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
type Task = (q: Query) => Promise<any>;
export async function database(url?: string, path = "memory://") {
  const schema = readFileSync(
    new URL("../schema.sql", import.meta.url),
    "utf8",
  );
  if (!url) {
    const db = new PGlite(path);
    await db.exec(schema);
    return {
      close: () => db.close(),
      transaction: (task: Task) =>
        db.transaction((t) => task((s, p) => t.query(s, p))),
    };
  }
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 8000,
  });
  await pool.query(schema);
  return {
    close: () => pool.end(),
    transaction: async (task: Task) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const result = await task((s, p) => c.query(s, p));
        await c.query("COMMIT");
        return result;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    },
  };
}
export type DB = Awaited<ReturnType<typeof database>>;
