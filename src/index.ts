// Written from https://mariadb.com/docs/connectors/mariadb-connector-nodejs/connector-nodejs-promise-api and
// https://mariadb.com/kb/en/mariadb-error-code-reference/ (ER_NO_SUCH_TABLE).
import { type CredentialStore, type Storage, UsageError } from '@gimble/core';
import { createPool, type Pool } from 'mariadb';
import { credentialsIn } from './credentials.js';
import { databaseOf } from './database.js';
import { creationOf, nameOf } from './layout.js';

export interface MariadbStorageOptions {
  /** The address of the database, such as `mariadb://user:password@db.example.com:3306/app`. */
  readonly url: string;
  /** What the names of the tables start with: `gimble_` unless another is given. */
  readonly tablePrefix?: string;
}

/** Makes the table when it is not there. It looks first, because a user may have no right to make tables. */
async function prepare(pool: Pool, table: string): Promise<void> {
  try {
    await pool.query(`SELECT id FROM ${table} LIMIT 0`);
  } catch (error) {
    const isMissing = error instanceof Error && 'code' in error && error.code === 'ER_NO_SUCH_TABLE';
    if (!isMissing) throw error;
    await pool.query(creationOf(table));
  }
}

/** Keeps what gimble stores in a MariaDB database. Pass it to `createCore`, which starts and stops it. */
export class MariadbStorage implements Storage {
  readonly #url: string;
  readonly #credentials: string;
  #pool: Pool | undefined;

  constructor({ url, tablePrefix = 'gimble_' }: MariadbStorageOptions) {
    this.#url = url;
    this.#credentials = nameOf(tablePrefix, 'credentials');
  }

  /** Connects, and makes the table when it is not there. */
  readonly start = async (): Promise<void> => {
    if (this.#pool !== undefined) return;
    const pool = createPool(this.#url);
    this.#pool = pool;
    try {
      await prepare(pool, this.#credentials);
    } catch (error) {
      await this.stop();
      throw error;
    }
  };

  readonly stop = async (): Promise<void> => {
    const pool = this.#pool;
    this.#pool = undefined;
    await pool?.end();
  };

  readonly credentials = (): CredentialStore =>
    credentialsIn(this.#credentials, () => {
      if (this.#pool === undefined) throw new UsageError('The storage is not started. Call start() of the core first.');
      return databaseOf(this.#pool);
    });
}
