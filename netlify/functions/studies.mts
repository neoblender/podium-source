import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { canAccessSdrStudy, ensureSourceTables, getCurrentUser, jsonResponse } from "./_lib/auth.mts";

export default async (req: Request, _context: Context) => {
  await ensureSourceTables();
  const user = await getCurrentUser(req);
  if (!user) return jsonResponse({ error: "Unauthorized" }, 401);

  const db = getDatabase();
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean); // ["api", "studies", id?]
  const studyId = parts[2] ? decodeURIComponent(parts[2]) : "";

  try {
    if (req.method === "GET" && !studyId) {
      const rows = await db.sql`SELECT id, code, sponsor, payload, updated_at FROM sdr_studies ORDER BY updated_at DESC`;
      const studies = (rows || [])
        .filter((r: Record<string, unknown>) => canAccessSdrStudy(user, String(r.id), String(r.sponsor || ""), String(r.code || "")))
        .map((r: Record<string, unknown>) => {
          const p = typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload;
          return { ...p, id: String(r.id), updatedAt: String(r.updated_at || "") };
        });
      return jsonResponse({ studies });
    }

    if (req.method === "POST" && !studyId) {
      if (user.role === "read_only") return jsonResponse({ error: "Read-only account." }, 403);
      const insertOnly = url.searchParams.get("insertOnly") === "1";
      const body = (await req.json()) as { studies?: Record<string, unknown>[]; study?: Record<string, unknown> };
      const list = Array.isArray(body.studies) ? body.studies : (body.study ? [body.study] : []);
      for (const st of list) {
        const id = String(st.id || "");
        const code = String(st.code || "STUDY");
        const sponsor = String(st.sponsor || user.organization || "");
        if (!id) continue;
        if (insertOnly) {
          await db.sql`
            INSERT INTO sdr_studies (id, code, sponsor, payload, updated_by, updated_at)
            VALUES (${id}, ${code}, ${sponsor}, ${JSON.stringify(st)}::jsonb, ${user.email}, NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        } else {
          await db.sql`
            INSERT INTO sdr_studies (id, code, sponsor, payload, updated_by, updated_at)
            VALUES (${id}, ${code}, ${sponsor}, ${JSON.stringify(st)}::jsonb, ${user.email}, NOW())
            ON CONFLICT (id) DO UPDATE SET
              code = EXCLUDED.code,
              sponsor = EXCLUDED.sponsor,
              payload = EXCLUDED.payload,
              updated_by = EXCLUDED.updated_by,
              updated_at = NOW()
          `;
        }
      }
      return jsonResponse({ ok: true }, 201);
    }

    if (req.method === "PUT" && studyId) {
      if (user.role === "read_only") return jsonResponse({ error: "Read-only account." }, 403);
      const st = (await req.json()) as Record<string, unknown>;
      const sponsor = String(st.sponsor || user.organization || "");
      const code = String(st.code || "STUDY");
      if (!canAccessSdrStudy(user, studyId, sponsor, code)) {
        return jsonResponse({ error: "Forbidden — Study belongs to another sponsor." }, 403);
      }
      await db.sql`
        INSERT INTO sdr_studies (id, code, sponsor, payload, updated_by, updated_at)
        VALUES (${studyId}, ${String(st.code || "STUDY")}, ${sponsor}, ${JSON.stringify(st)}::jsonb, ${user.email}, NOW())
        ON CONFLICT (id) DO UPDATE SET
          code = EXCLUDED.code,
          sponsor = EXCLUDED.sponsor,
          payload = EXCLUDED.payload,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
      `;
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Method not allowed" }, 405);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "SDR database error" }, 500);
  }
};

export const config: Config = {
  path: ["/api/studies", "/api/studies/*"],
};
