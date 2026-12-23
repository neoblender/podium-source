import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import crypto from "node:crypto";
import {
  buildClearCookie,
  buildCookie,
  createSession,
  ensureSourceTables,
  getCurrentUser,
  hashPassword,
  jsonResponse,
  parseAllowedIds,
  signPeerSsoToken,
  verifyPassword,
  verifySuiteSsoToken,
  verifyViaCadenceAdminLogin,
} from "./_lib/auth.mts";

function getLoginCors(req: Request): Record<string, string> {
  const origin = (req.headers.get("origin") || "").trim();
  if (!origin) return {};
  const ok =
    origin === "https://cadenceclinical.com" ||
    origin === "https://www.cadenceclinical.com" ||
    origin === "https://cadence-clinical.netlify.app" ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  if (!ok) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;
  const cors = path === "/api/auth/login" ? getLoginCors(req) : {};

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  try {
    await ensureSourceTables();
    const db = getDatabase();

    async function buildPeerTokenForUser(u: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      role: string;
      organization: string;
      allowedStudyIds: string[] | null;
    }): Promise<string> {
      if (u.role === "admin" || !Array.isArray(u.allowedStudyIds)) {
        return signPeerSsoToken({
          id: u.id,
          email: u.email,
          firstName: u.firstName,
          lastName: u.lastName,
          organization: u.organization,
          isAdmin: u.role === "admin",
          isReadOnly: u.role === "read_only",
          studyCodes: null,
        });
      }
      // Include any studies authored/updated by this user in Podium Source so cross-module pushes carry access automatically
      let codes = [...u.allowedStudyIds];
      try {
        const authored = await db.sql`SELECT code FROM sdr_studies WHERE LOWER(updated_by) = ${u.email.toLowerCase()}`;
        for (const r of (authored || []) as Record<string, unknown>[]) {
          const c = String(r.code || "").trim();
          if (c && !codes.includes(c)) codes.push(c);
        }
      } catch { /* ignore */ }
      return signPeerSsoToken({
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        organization: u.organization,
        isAdmin: false,
        isReadOnly: u.role === "read_only",
        studyCodes: codes,
      });
    }

    if (path === "/api/auth/me" && req.method === "GET") {
      const cntRows = await db.sql`SELECT COUNT(*)::int AS cnt FROM users`;
      const total = Number((cntRows[0] as Record<string, unknown>)?.cnt || 0);
      const user = total > 0 ? await getCurrentUser(req) : null;
      const peerSsoToken = user ? await buildPeerTokenForUser(user) : "";
      return jsonResponse({
        user,
        peerSsoToken,
        needsSetup: total === 0,
        envStatus: {
          aiConfigured: Boolean(Netlify.env.get("ANTHROPIC_API_KEY") || Netlify.env.get("ANTHROPIC_BASE_URL")),
        },
      });
    }

    if (path === "/api/auth/setup" && req.method === "POST") {
      const cntRows = await db.sql`SELECT COUNT(*)::int AS cnt FROM users`;
      if (Number((cntRows[0] as Record<string, unknown>)?.cnt || 0) > 0) {
        return jsonResponse({ error: "Admin already configured. Please sign in." }, 403);
      }
      const b = (await req.json()) as Record<string, string>;
      const email = String(b.email || "").trim().toLowerCase();
      const password = String(b.password || "");
      const firstName = String(b.firstName || "").trim();
      const lastName = String(b.lastName || "").trim();
      const organization = String(b.organization || "Cadence Clinical").trim();
      if (!email || password.length < 8 || !firstName) {
        return jsonResponse({ error: "Valid name, email, and 8+ char password required." }, 400);
      }
      const id = "usr-" + crypto.randomUUID();
      await db.sql`
        INSERT INTO users (id, email, password_hash, first_name, last_name, role, organization, active, allowed_study_ids, last_login_at)
        VALUES (${id}, ${email}, ${hashPassword(password)}, ${firstName}, ${lastName}, ${"admin"}, ${organization}, ${true}, NULL, NOW())
      `;
      const tok = await createSession(id);
      const newUser = { id, email, firstName, lastName, role: "admin" as const, organization, active: true, allowedStudyIds: null };
      return jsonResponse(
        { user: newUser, peerSsoToken: await buildPeerTokenForUser(newUser) },
        201,
        { "set-cookie": buildCookie(tok, req) }
      );
    }

    if (path === "/api/auth/login" && req.method === "POST") {
      const b = (await req.json()) as Record<string, unknown>;
      const email = String(b.email || "").trim().toLowerCase();
      const password = String(b.password || "");
      const rows = await db.sql`SELECT * FROM users WHERE LOWER(email) = ${email} LIMIT 1`;
      let localMatched = false;
      if (rows && rows.length > 0) {
        const r = rows[0] as Record<string, unknown>;
        if (r.active && verifyPassword(password, String(r.password_hash || ""))) {
          localMatched = true;
          const id = String(r.id);
          const role = String(r.role);
          await db.sql`UPDATE users SET last_login_at = NOW() WHERE id = ${id}`;
          const tok = await createSession(id);
          const uObj = {
            id,
            email: String(r.email),
            firstName: String(r.first_name),
            lastName: String(r.last_name),
            role,
            organization: String(r.organization || ""),
            active: true,
            allowedStudyIds: parseAllowedIds(role, r.allowed_study_ids),
          };
          return jsonResponse(
            { user: uObj, peerSsoToken: await buildPeerTokenForUser(uObj) },
            200,
            { ...cors, "set-cookie": buildCookie(tok, req) }
          );
        }
      }
      if (!localMatched) {
        const fed = await verifyViaCadenceAdminLogin(email, password, "source");
        if (fed) {
          const desiredRole = fed.suiteRole === "super_admin" ? "admin" : (fed.suiteRole === "viewer" ? "read_only" : "sponsor_lead");
          const allowedIds = desiredRole === "admin" ? null : (fed.studyCodes && fed.studyCodes.length > 0 ? fed.studyCodes : null);
          const allowedJson = allowedIds ? JSON.stringify(allowedIds) : null;
          let userId = "";
          if (rows && rows.length > 0) {
            userId = String((rows[0] as Record<string, unknown>).id);
            await db.sql`
              UPDATE users
              SET password_hash = ${hashPassword(password)}, first_name = ${fed.firstName}, last_name = ${fed.lastName},
                  role = ${desiredRole}, organization = ${fed.organization}, allowed_study_ids = ${allowedJson}::jsonb,
                  active = TRUE, last_login_at = NOW()
              WHERE id = ${userId}
            `;
          } else {
            userId = "usr-" + crypto.randomUUID();
            await db.sql`
              INSERT INTO users (id, email, password_hash, first_name, last_name, role, organization, active, allowed_study_ids, last_login_at)
              VALUES (${userId}, ${fed.email}, ${hashPassword(password)}, ${fed.firstName}, ${fed.lastName}, ${desiredRole}, ${fed.organization}, ${true}, ${allowedJson}::jsonb, NOW())
            `;
          }
          const tok = await createSession(userId);
          const uObj = {
            id: userId,
            email: fed.email,
            firstName: fed.firstName,
            lastName: fed.lastName,
            role: desiredRole,
            organization: fed.organization,
            active: true,
            allowedStudyIds: allowedIds,
          };
          return jsonResponse(
            { user: uObj, peerSsoToken: await buildPeerTokenForUser(uObj) },
            200,
            { ...cors, "set-cookie": buildCookie(tok, req) }
          );
        }
      }
      return jsonResponse({ error: "Invalid email or password." }, 401, cors);
    }

    if (path === "/api/auth/sso-exchange" && req.method === "POST") {
      const b = (await req.json()) as Record<string, string>;
      const claims = verifySuiteSsoToken(String(b.ssoToken || "").trim());
      if (!claims) return jsonResponse({ error: "SSO session expired. Please sign in again." }, 401);

      const suiteRole = String(claims.suiteRole || "member");
      const mods = (claims.modules || {}) as Record<string, unknown>;
      if (suiteRole !== "super_admin" && mods.source === false) {
        return jsonResponse({ error: "Podium Source is not enabled on your account." }, 403);
      }

      const email = String(claims.email || "").trim().toLowerCase();
      const firstName = String(claims.firstName || "User");
      const lastName = String(claims.lastName || "");
      const organization = String(claims.organization || "");
      const desiredRole = suiteRole === "super_admin" ? "admin" : "sponsor_lead";
      const claimStudyCodes = Array.isArray(claims.studyCodes)
        ? (claims.studyCodes as unknown[]).map((c) => String(c || "").trim()).filter(Boolean)
        : null;

      const existing = await db.sql`SELECT id, role, allowed_study_ids FROM users WHERE LOWER(email) = ${email} LIMIT 1`;
      let userId = "";
      let finalRole = desiredRole;
      let allowedStudyIds: string[] | null =
        desiredRole === "admin" ? null : (claimStudyCodes && claimStudyCodes.length > 0 ? claimStudyCodes : null);

      if (existing && existing.length > 0) {
        const er = existing[0] as Record<string, unknown>;
        userId = String(er.id);
        finalRole = suiteRole === "super_admin" ? "admin" : String(er.role || desiredRole);
        if (finalRole === "admin") allowedStudyIds = null;
        else if (claimStudyCodes === null) allowedStudyIds = parseAllowedIds(finalRole, er.allowed_study_ids);
        const allowedJson = allowedStudyIds ? JSON.stringify(allowedStudyIds) : null;
        await db.sql`
          UPDATE users
          SET first_name = ${firstName}, last_name = ${lastName}, role = ${finalRole}, organization = ${organization},
              allowed_study_ids = ${allowedJson}::jsonb, active = TRUE, last_login_at = NOW()
          WHERE id = ${userId}
        `;
      } else {
        userId = "usr-" + crypto.randomUUID();
        const allowedJson = allowedStudyIds ? JSON.stringify(allowedStudyIds) : null;
        await db.sql`
          INSERT INTO users (id, email, password_hash, first_name, last_name, role, organization, active, allowed_study_ids, last_login_at)
          VALUES (${userId}, ${email}, ${hashPassword(crypto.randomBytes(20).toString("base64url"))}, ${firstName}, ${lastName}, ${finalRole}, ${organization}, ${true}, ${allowedJson}::jsonb, NOW())
        `;
      }

      const tok = await createSession(userId);
      const ssoUserObj = { id: userId, email, firstName, lastName, role: finalRole, organization, active: true, allowedStudyIds };
      return jsonResponse(
        { user: ssoUserObj, peerSsoToken: await buildPeerTokenForUser(ssoUserObj) },
        200,
        { "set-cookie": buildCookie(tok, req) }
      );
    }

    if (path === "/api/auth/sync-local-profile" && req.method === "POST") {
      const user = await getCurrentUser(req);
      if (!user) return jsonResponse({ error: "Unauthorized" }, 401);
      const b = (await req.json().catch(() => ({}))) as Record<string, string>;
      const firstName = String(b.firstName || "").trim();
      const lastName = String(b.lastName || "").trim();
      const newPassword = String(b.newPassword || "");
      if (firstName && lastName) {
        await db.sql`UPDATE users SET first_name = ${firstName}, last_name = ${lastName} WHERE id = ${user.id}`;
      }
      if (newPassword && newPassword.length >= 8) {
        await db.sql`UPDATE users SET password_hash = ${hashPassword(newPassword)} WHERE id = ${user.id}`;
      }
      return jsonResponse({ ok: true });
    }

    if (path === "/api/auth/logout" && req.method === "POST") {
      return jsonResponse({ ok: true }, 200, { "set-cookie": buildClearCookie(req) });
    }

    return jsonResponse({ error: "Not found" }, 404);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Auth error" }, 500, cors);
  }
};

export const config: Config = {
  path: ["/api/auth/me", "/api/auth/setup", "/api/auth/login", "/api/auth/sso-exchange", "/api/auth/sync-local-profile", "/api/auth/logout"],
};
