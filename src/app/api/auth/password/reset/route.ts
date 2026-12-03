import { NextRequest, NextResponse } from "next/server";
import { authConfig, requireSameOrigin } from "@/lib/auth/response";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

function outcome(request: NextRequest, success: boolean) {
  const target = success ? "/login?password_reset=1" : "/forgot-password?reset_error=1";
  return NextResponse.redirect(new URL(target, request.nextUrl.origin), { status: 303, headers: noStore });
}

export async function POST(request: NextRequest) {
  if (!requireSameOrigin(request)) return new NextResponse("Forbidden", { status: 403, headers: noStore });
  if (!request.headers.get("content-type")?.includes("application/x-www-form-urlencoded"))
    return new NextResponse("Unsupported request", { status: 415, headers: noStore });
  const text = await request.text();
  if (text.length > 4096) return new NextResponse("Request too large", { status: 413, headers: noStore });
  const values = new URLSearchParams(text);
  const hash = values.get("token_hash");
  const password = values.get("password");
  const confirmation = values.get("confirmation");
  if (!hash || !/^[a-f0-9]{32,128}$/i.test(hash) ||
      !password || password.length < 12 || password.length > 128 ||
      password !== confirmation) return outcome(request, false);
  const config = authConfig();
  if (!config) return new NextResponse("Password reset unavailable", { status: 503, headers: noStore });

  try {
    // Exchange the one-time recovery link on the server. Never place its session in cookies.
    const verification = await fetch(new URL("/auth/v1/verify", config.url), {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify({ token_hash: hash, type: "recovery" }),
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!verification.ok) return outcome(request, false);
    const result = await verification.json() as { access_token?: string };
    if (!result.access_token) return outcome(request, false);
    // The temporary recovery JWT is only used server-side for changing this account's password.
    const change = await fetch(new URL("/auth/v1/user", config.url), {
      method: "PUT",
      headers: {
        apikey: config.key, Authorization: `Bearer ${result.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password }),
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    return outcome(request, change.ok);
  } catch {
    return new NextResponse("Password reset temporarily unavailable", { status: 503, headers: noStore });
  }
}
