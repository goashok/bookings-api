// PGlite, an in-process PostgreSQL, as a Db: for the tests and for `npm run dev:local`. It runs
// one transaction at a time, so it is never used in production.

import type { PGlite, Transaction } from '@electric-sql/pglite';
import type { Db } from './db.ts';

export function pglite(on: PGlite | Transaction): Db {
  const db: Db = {
    async query<R>(sql: string, params?: unknown[]) {
      if (params?.length) return { rows: (await on.query<R>(sql, params)).rows };
      // Without parameters a query may hold several statements, as a migration does.
      const results = await on.exec(sql);
      return { rows: (results.at(-1)?.rows ?? []) as R[] };
    },
    transaction: (fn) => ('transaction' in on ? on.transaction((tx) => fn(pglite(tx))) : fn(db)),
    close: async () => ('close' in on ? on.close() : undefined),
  };
  return db;
}
