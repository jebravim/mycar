import { attachDatabasePool } from "@vercel/functions";
import { Pool, type QueryResultRow } from "pg";

const globalForDb = globalThis as unknown as { carCarePool?: Pool };

export const pool = globalForDb.carCarePool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  ssl: { rejectUnauthorized: false },
});

if (process.env.NODE_ENV !== "production") globalForDb.carCarePool = pool;
attachDatabasePool(pool);

export async function dbQuery<T extends QueryResultRow>(text: string, values: unknown[] = []) {
  return pool.query<T>(text, values);
}
