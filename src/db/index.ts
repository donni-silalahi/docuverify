import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SCHEMA_SQL, type AuditLog } from "@/db/schema";

const globalForDb = globalThis as unknown as {
  __docuverifyDb?: DatabaseSync;
};

/** Resolve and ensure the local SQLite database directory and file. */
export function getDbPath(): string {
  const dataDir =
    process.env.VERCEL === "1"
      ? path.join(os.tmpdir(), "docuverify-data")
      : path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "docuverify.db");
}

/** Return a singleton SQLite DatabaseSync connection with schema initialized. */
export function getDb(): DatabaseSync {
  if (globalForDb.__docuverifyDb) {
    return globalForDb.__docuverifyDb;
  }

  const db = new DatabaseSync(getDbPath());
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA_SQL);

  globalForDb.__docuverifyDb = db;
  return db;
}

export interface AppendAuditLogInput {
  entityType: string;
  entityId: string;
  action: string;
  actorName: string;
  actorRole: string;
  actorType: "ai_agent" | "human" | "system";
  details?: Record<string, unknown>;
  createdAt?: string;
}

/**
 * Append a tamper-evident entry to the immutable audit trail, chaining the
 * SHA-256 hash from the most recent log entry.
 */
export function appendAuditLog(
  db: DatabaseSync,
  input: AppendAuditLogInput
): AuditLog {
  const lastRow = db
    .prepare("SELECT entry_hash FROM audit_logs ORDER BY id DESC LIMIT 1")
    .get() as { entry_hash: string } | undefined;

  const prevHash = lastRow?.entry_hash ?? "GENESIS";
  const createdAt = input.createdAt ?? new Date().toISOString();
  const detailsJson = JSON.stringify(input.details ?? {});

  const payload = [
    prevHash,
    createdAt,
    input.entityType,
    input.entityId,
    input.action,
    input.actorName,
    input.actorRole,
    input.actorType,
    detailsJson,
  ].join("|");

  const entryHash = createHash("sha256").update(payload).digest("hex");

  const stmt = db.prepare(`
    INSERT INTO audit_logs (
      entity_type, entity_id, action, actor_name, actor_role,
      actor_type, details_json, prev_hash, entry_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    input.entityType,
    input.entityId,
    input.action,
    input.actorName,
    input.actorRole,
    input.actorType,
    detailsJson,
    prevHash,
    entryHash,
    createdAt
  );

  return {
    id: Number(result.lastInsertRowid),
    entity_type: input.entityType,
    entity_id: input.entityId,
    action: input.action,
    actor_name: input.actorName,
    actor_role: input.actorRole,
    actor_type: input.actorType,
    details_json: detailsJson,
    prev_hash: prevHash,
    entry_hash: entryHash,
    created_at: createdAt,
  };
}
