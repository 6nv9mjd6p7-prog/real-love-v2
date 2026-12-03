import { NextRequest, NextResponse } from "next/server";
import {
  accessCookie, authConfig, authHeaders, refreshCookie, sessionCookieOptions,
} from "@/lib/auth/response";

export const runtime = "nodejs";

type AuthConfig = NonNullable<ReturnType<typeof authConfig>>;
type RefreshTokens = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
};

function publicSession(authenticated: boolean) {
  // An Auth session is not authorization to use private application data.
  return NextResponse.json(
    authenticated ? { authenticated: true, accountAccess: "not-verified" } : { authenticated: false },
    { headers: authHeaders },
  );
}

function clearCookies(request: NextRequest) {
  const response = publicSession(false);
  response.cookies.set(accessCookie, "", sessionCookieOptions(request, 0));
  response.cookies.set(refreshCookie, "", sessionCookieOptions(request, 0));
  return response;
}

async function checkIdentity(token: string, config: AuthConfig): Promise<"valid" | "invalid" | "unavailable"> {
  const response = await fetch(new URL("/auth/v1/user", config.url), {
    headers: { apikey: config.key, Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 401 || response.status === 403) return "invalid";
  if (!response.ok) return "unavailable";
  const user = await response.json() as { id?: string; email_confirmed_at?: string | null };
  return user.id && user.email_confirmed_at ? "valid" : "invalid";
}

export async function GET(request: NextRequest) {
  const config = authConfig();
  if (!config) return NextResponse.json({ authenticated: false }, { status: 503, headers: authHeaders });

  const access = request.cookies.get(accessCookie)?.value;
  const refresh = request.cookies.get(refreshCookie)?.value;
  if (!access && !refresh) return publicSession(false);

  try {
    if (access) {
      const state = await checkIdentity(access, config);
      if (state === "valid") return publicSession(true);
      if (state === "unavailable") return NextResponse.json({ authenticated: false }, { status: 503, headers: authHeaders });
    }

    if (!refresh) return clearCookies(request);
    // Access token expired: refresh via Supabase Auth using the server-held refresh cookie.
    const result = await fetch(new URL("/auth/v1/token?grant_type=refresh_token", config.url), {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refresh }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (result.status === 401 || result.status === 400 || result.status === 403) return clearCookies(request);
    if (!result.ok) return NextResponse.json({ authenticated: false }, { status: 503, headers: authHeaders });
    const tokens = await result.json() as RefreshTokens;
    if (!tokens.access_token || !tokens.refresh_token ||
      !Number.isFinite(tokens.expires_in) || !tokens.expires_in || tokens.expires_in < 1) {
      return clearCookies(request);
    }

    const state = await checkIdentity(tokens.access_token, config);
    if (state === "unavailable") return NextResponse.json({ authenticated: false }, { status: 503, headers: authHeaders });
    if (state === "invalid") return clearCookies(request);
    const response = publicSession(true);
    response.cookies.set(accessCookie, tokens.access_token, sessionCookieOptions(request, Math.min(Math.floor(tokens.expires_in), 3600)));
    response.cookies.set(refreshCookie, tokens.refresh_token, sessionCookieOptions(request, 7 * 86400));
    return response;
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 503, headers: authHeaders });
  }
}
