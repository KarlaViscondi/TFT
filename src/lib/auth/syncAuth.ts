import crypto from "node:crypto";
import { cookies } from "next/headers";

export const SYNC_COOKIE_NAME = "ktactics_sync_auth";
const SESSION_PAYLOAD = "ktactics-sync-admin-v1";

export function getAdminSyncSecret(): string {
  return process.env.ADMIN_SYNC_SECRET?.trim() ?? "";
}

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function verifySyncPassword(password: string): boolean {
  const secret = getAdminSyncSecret();
  if (!secret || !password) return false;
  return crypto.timingSafeEqual(sha256(password), sha256(secret));
}

export function createSyncSessionCookieValue(secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(SESSION_PAYLOAD, "utf8")
    .digest("hex");
}

function verifyCookieToken(token: string, secret: string): boolean {
  if (!token || !secret) return false;
  const expected = createSyncSessionCookieValue(secret);
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isSyncAuthorized(
  request?: Request
): Promise<{ protected: boolean; authorized: boolean }> {
  const secret = getAdminSyncSecret();
  if (!secret) {
    return { protected: false, authorized: true };
  }

  if (request) {
    const headerSecret = request.headers.get("x-sync-secret")?.trim() ?? "";
    if (headerSecret && verifySyncPassword(headerSecret)) {
      return { protected: true, authorized: true };
    }
    const authHeader = request.headers.get("authorization")?.trim() ?? "";
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token && verifySyncPassword(token)) {
        return { protected: true, authorized: true };
      }
    }
  }

  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(SYNC_COOKIE_NAME)?.value ?? "";
  return {
    protected: true,
    authorized: verifyCookieToken(cookieVal, secret),
  };
}
