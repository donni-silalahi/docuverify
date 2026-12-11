import { NextResponse } from "next/server";
import { z } from "zod";
import { appendAuditLog, getDb } from "@/db";
import { seedDatabase } from "@/db/seed";

const toleranceSchema = z.object({
  toleranceIdr: z.number().min(0).max(1_000_000),
  tolerancePct: z.number().min(0).max(10),
  hitlThresholdPct: z.number().min(0).max(25),
});

function readSettings() {
  const db = getDb();
  seedDatabase(db);
  const rows = db
    .prepare("SELECT key, value FROM app_settings")
    .all() as unknown as { key: string; value: string }[];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    toleranceIdr: Number(map.tolerance_idr ?? 100),
    tolerancePct: Number(map.tolerance_pct ?? 0.1),
    hitlThresholdPct: Number(map.hitl_threshold_pct ?? 0.5),
  };
}

export async function GET() {
  try {
    return NextResponse.json({ ok: true, settings: readSettings() });
  } catch (error) {
    console.error("Failed to read tolerance settings:", error);
    return NextResponse.json(
      { ok: false, message: "Failed to read settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = toleranceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid tolerance values", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const db = getDb();
    seedDatabase(db);
    const now = new Date().toISOString();

    const upsert = db.prepare(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);

    upsert.run("tolerance_idr", String(parsed.data.toleranceIdr), now);
    upsert.run("tolerance_pct", String(parsed.data.tolerancePct), now);
    upsert.run("hitl_threshold_pct", String(parsed.data.hitlThresholdPct), now);

    const auditLog = appendAuditLog(db, {
      entityType: "settings",
      entityId: "DYNAMIC_TOLERANCE",
      action: "TOLERANCE_RULES_UPDATED",
      actorName: "Rina Wijaya",
      actorRole: "Procurement Ops",
      actorType: "human",
      details: parsed.data,
      createdAt: now,
    });

    return NextResponse.json({
      ok: true,
      settings: parsed.data,
      auditLog,
    });
  } catch (error) {
    console.error("Failed to update tolerance settings:", error);
    return NextResponse.json(
      { ok: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}
