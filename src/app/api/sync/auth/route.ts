import { NextResponse } from "next/server";
import {
  createSyncSessionCookieValue,
  getAdminSyncSecret,
  isSyncAuthorized,
  SYNC_COOKIE_NAME,
  verifySyncPassword,
} from "@/lib/auth/syncAuth";

export async function GET(request: Request) {
  const status = await isSyncAuthorized(request);
  return NextResponse.json({
    protected: status.protected,
    authenticated: status.authorized,
  });
}

export async function POST(request: Request) {
  const secret = getAdminSyncSecret();
  if (!secret) {
    return NextResponse.json({
      protected: false,
      authenticated: true,
    });
  }

  const body = (await request.json().catch(() => ({}))) as {
    password?: string;
  };
  const password = typeof body.password === "string" ? body.password : "";

  if (!verifySyncPassword(password)) {
    return NextResponse.json(
      { error: "Senha incorreta.", authenticated: false },
      { status: 401 }
    );
  }

  const res = NextResponse.json({
    protected: true,
    authenticated: true,
  });

  res.cookies.set(SYNC_COOKIE_NAME, createSyncSessionCookieValue(secret), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  });

  return res;
}

export async function DELETE() {
  const res = NextResponse.json({
    authenticated: false,
  });
  res.cookies.set(SYNC_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return res;
}
