import { DatabaseSync } from "node:sqlite";
import { readFile, readdir } from "node:fs/promises";

export async function createLocalD1({ migrationsDir }) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");

  const files = (await readdir(migrationsDir))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sql = await readFile(new URL(file, migrationsDir), "utf8");
    for (const statement of splitDrizzleMigration(sql)) {
      sqlite.exec(statement);
    }
  }

  return {
    db: new LocalD1Database(sqlite),
    close() {
      sqlite.close();
    },
  };
}

class LocalD1Database {
  constructor(sqlite) {
    this.sqlite = sqlite;
  }

  prepare(sql) {
    return new LocalD1PreparedStatement(this.sqlite, sql, []);
  }

  async batch(statements) {
    this.sqlite.exec("BEGIN");
    const results = [];

    try {
      for (const statement of statements) {
        const result = this.sqlite.prepare(statement.sql).run(...statement.params);
        results.push({
          meta: {
            changes: Number(result.changes),
            last_row_id: Number(result.lastInsertRowid),
          },
          success: true,
        });
      }
      this.sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }
}

class LocalD1PreparedStatement {
  constructor(sqlite, sql, params) {
    this.sqlite = sqlite;
    this.sql = sql;
    this.params = params;
  }

  bind(...params) {
    return new LocalD1PreparedStatement(this.sqlite, this.sql, params);
  }

  async first() {
    return normalizeRow(this.sqlite.prepare(this.sql).get(...this.params));
  }

  async all() {
    return {
      results: this.sqlite.prepare(this.sql).all(...this.params).map(normalizeRow),
      success: true,
    };
  }

  async run() {
    const result = this.sqlite.prepare(this.sql).run(...this.params);
    return {
      meta: {
        changes: Number(result.changes),
        last_row_id: Number(result.lastInsertRowid),
      },
      success: true,
    };
  }
}

function splitDrizzleMigration(sql) {
  return sql
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

function normalizeRow(row) {
  if (!row) return null;
  return Object.fromEntries(Object.entries(row));
}
