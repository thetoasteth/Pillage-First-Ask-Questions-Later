import {
  DatabaseSync,
  type SQLInputValue,
  type StatementSync,
} from 'node:sqlite';
import { z } from 'zod';
import type {
  DbFacade,
  ExecArgs,
  ExecQueryArgs,
  SelectArgs,
} from '@pillage-first/utils/facades/database';

const arraySchemas = new WeakMap<z.core.$ZodType, z.ZodArray>();

const parseArray = <T extends z.core.$ZodType>(
  schema: T,
  values: unknown[],
): z.core.output<T>[] => {
  let arraySchema = arraySchemas.get(schema) as z.ZodArray<T> | undefined;

  if (!arraySchema) {
    arraySchema = z.array(schema);
    arraySchemas.set(schema, arraySchema);
  }

  return arraySchema.parse(values);
};

const normalizeBindValue = (value: unknown): SQLInputValue => {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }

  if (
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'string'
  ) {
    return value;
  }

  if (value instanceof Uint8Array) {
    return value;
  }

  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }

  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }

  return String(value);
};

const normalizeBind = (
  bind: Record<string, unknown> | undefined,
): Record<string, SQLInputValue> | undefined => {
  if (!bind) {
    return undefined;
  }

  const normalized: Record<string, SQLInputValue> = {};
  for (const [key, value] of Object.entries(bind)) {
    normalized[key] = normalizeBindValue(value);
  }
  return normalized;
};

const toPlainObject = (
  row: Record<string, unknown>,
): Record<string, unknown> => {
  const plain: Record<string, unknown> = {};
  for (const key of Object.keys(row)) {
    plain[key] = row[key];
  }
  return plain;
};

const firstColumnValue = (row: unknown): unknown => {
  if (Array.isArray(row)) {
    return row[0];
  }
  if (row && typeof row === 'object') {
    const keys = Object.keys(row);
    return keys.length > 0
      ? (row as Record<string, unknown>)[keys[0]]
      : undefined;
  }
  return undefined;
};

export const openNodeDatabase = (filePath: string): DatabaseSync => {
  return new DatabaseSync(filePath, {
    allowBareNamedParameters: false,
    allowUnknownNamedParameters: true,
  });
};

export const createNodeDbFacade = (
  database: DatabaseSync,
  serialize = (): Uint8Array => {
    throw new Error('Database serialization is not available in this context.');
  },
): DbFacade => {
  const statementCache = new Map<string, StatementSync>();
  const arrayStatementCache = new Map<string, StatementSync>();
  let transactionDepth = 0;

  const getStatement = (sql: string): StatementSync => {
    const cached = statementCache.get(sql);
    if (cached) {
      return cached;
    }

    const statement = database.prepare(sql);
    statementCache.set(sql, statement);
    return statement;
  };

  const getArrayStatement = (sql: string): StatementSync => {
    const cached = arrayStatementCache.get(sql);
    if (cached) {
      return cached;
    }

    const statement = database.prepare(sql);
    if (typeof statement.setReturnArrays === 'function') {
      statement.setReturnArrays(true);
    }
    arrayStatementCache.set(sql, statement);
    return statement;
  };

  const facade: DbFacade = {
    exec: ({ sql, bind }: ExecQueryArgs): void => {
      const statement = getStatement(sql);
      const params = normalizeBind(bind);
      if (params) {
        statement.run(params);
      } else {
        statement.run();
      }
    },

    execMulti: ({ sql, bind }: ExecQueryArgs): void => {
      if (bind) {
        facade.exec({ sql, bind });
        return;
      }
      database.exec(sql);
    },

    selectValue: <T extends z.core.$ZodType>({
      sql,
      bind,
      schema,
    }: SelectArgs<T>) => {
      const statement = getArrayStatement(sql);
      const params = normalizeBind(bind);
      const row = params ? statement.get(params) : statement.get();

      if (row === undefined) {
        return undefined;
      }

      const value = firstColumnValue(row);
      if (value === undefined) {
        return undefined;
      }

      return z.parse(schema, value);
    },

    selectValues: <T extends z.core.$ZodType>({
      sql,
      bind,
      schema,
    }: SelectArgs<T>) => {
      const statement = getArrayStatement(sql);
      const params = normalizeBind(bind);
      const rows = params ? statement.all(params) : statement.all();
      const values = rows.map(firstColumnValue);
      return parseArray(schema, values);
    },

    selectObject: <T extends z.core.$ZodType>({
      sql,
      bind,
      schema,
    }: SelectArgs<T>) => {
      const statement = getStatement(sql);
      const params = normalizeBind(bind);
      const row = params ? statement.get(params) : statement.get();

      if (row === undefined) {
        return undefined;
      }

      return z.parse(schema, toPlainObject(row as Record<string, unknown>));
    },

    selectObjects: <T extends z.core.$ZodType>({
      sql,
      bind,
      schema,
    }: SelectArgs<T>) => {
      const statement = getStatement(sql);
      const params = normalizeBind(bind);
      const rows = params ? statement.all(params) : statement.all();
      const plainRows = rows.map((row) =>
        toPlainObject(row as Record<string, unknown>),
      );
      return parseArray(schema, plainRows);
    },

    prepare: ({ sql }: Pick<ExecArgs, 'sql'>) => {
      const statement = getStatement(sql);
      let boundParams: Record<string, SQLInputValue> | undefined;

      const wrapper = {
        bind: (params: Record<string, unknown>) => {
          boundParams = normalizeBind(params);
          return wrapper;
        },
        step: () => {
          if (boundParams) {
            statement.run(boundParams);
          } else {
            statement.run();
          }
          return false;
        },
        stepReset: () => {
          try {
            if (boundParams) {
              statement.run(boundParams);
            } else {
              statement.run();
            }
          } finally {
            boundParams = undefined;
          }
          return wrapper;
        },
        reset: () => {
          boundParams = undefined;
          return wrapper;
        },
        finalize: () => {
          boundParams = undefined;
        },
      };

      return wrapper as unknown as ReturnType<DbFacade['prepare']>;
    },

    transaction: (callback: (db: DbFacade) => void): void => {
      const depth = transactionDepth;
      transactionDepth += 1;

      if (depth === 0) {
        database.exec('BEGIN;');
      } else {
        database.exec(`SAVEPOINT sp_${depth};`);
      }

      try {
        callback(facade);
        if (depth === 0) {
          database.exec('COMMIT;');
        } else {
          database.exec(`RELEASE SAVEPOINT sp_${depth};`);
        }
      } catch (error) {
        if (depth === 0) {
          try {
            database.exec('ROLLBACK;');
          } catch {
            // Transaction may already be rolled back by SQLite on constraint error.
          }
        } else {
          try {
            database.exec(
              `ROLLBACK TO SAVEPOINT sp_${depth}; RELEASE SAVEPOINT sp_${depth};`,
            );
          } catch {
            // Savepoint rollback fallback.
          }
        }
        throw error;
      } finally {
        transactionDepth -= 1;
      }
    },

    serialize,

    close: (): void => {
      statementCache.clear();
      arrayStatementCache.clear();
    },
  };

  return facade;
};
