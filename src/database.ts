// Written from https://mariadb.com/docs/connectors/mariadb-connector-nodejs/connector-nodejs-promise-api and
// https://mariadb.com/kb/en/set-transaction/.
import type { Pool, PoolConnection, UpsertResult } from 'mariadb';

export type Value = string | number | null;

/** A record as the table has it. */
export interface Row {
  readonly id: string;
  readonly type: string;
  readonly secret: string;
  readonly options: string;
  readonly dueAt: string | null;
  readonly version: number;
}

export interface Queries {
  readonly read: (sql: string, values: readonly Value[]) => Promise<readonly Row[]>;
  /** Gives how many rows the query added, changed or deleted. */
  readonly change: (sql: string, values: readonly Value[]) => Promise<number>;
}

export interface Database extends Queries {
  /** Runs `work` in one transaction. When `work` fails, nothing it did stays. */
  readonly inTransaction: <T>(work: (on: Queries) => Promise<T>) => Promise<T>;
}

const queriesOn = (on: Pick<PoolConnection, 'execute'>): Queries => ({
  read: async (sql, values) => on.execute<readonly Row[]>(sql, [...values]),
  change: async (sql, values) => (await on.execute<UpsertResult>(sql, [...values])).affectedRows,
});

export const databaseOf = (pool: Pool): Database => ({
  ...queriesOn(pool),
  inTransaction: async (work) => {
    const connection = await pool.getConnection();
    try {
      // The usual level also locks the gaps between rows, which stops other processes from adding records.
      await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
      await connection.query('START TRANSACTION');
      const result = await work(queriesOn(connection));
      await connection.query('COMMIT');
      await connection.release();
      return result;
    } catch (error) {
      // Closing the connection undoes its open transaction.
      connection.destroy();
      throw error;
    }
  },
});
