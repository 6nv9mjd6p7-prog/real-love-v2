import "server-only";
import { NextRequest, NextResponse } from "next/server";
import {
  accessCookie, authConfig, authHeaders, requireSameOrigin,
} from "@/lib/auth/response";

type Operation = "v2_my_onboarding" | "v2_onboarding_catalog" |
  "v2_save_my_onboarding" | "v2_activate_my_onboarding" |
  "v2_my_onboarding_progress" | "v2_set_my_onboarding_step" |
  "v2_my_perspectives" | "v2_replace_my_perspectives" |
  "v2_my_communication" | "v2_replace_my_communication";

function error(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: authHeaders });
}

export function validAccountWrite(request: NextRequest) {
  return requireSameOrigin(request);
}

export async function accountRpc(
  request: NextRequest, operation: Operation,
  parameters: Record<string, unknown> = {},
): Promise<NextResponse> {
  const config = authConfig();
  const token = request.cookies.get(accessCookie)?.value;
  if (!config) return error(503, "Account service unavailable.");
  if (!token) return error(401, "Sign in required.");

  try {
    // A real lookup against Auth is required, not a decoded/untrusted browser claim.
    const userResponse = await fetch(new URL("/auth/v1/user", config.url), {
      headers: { apikey: config.key, Authorization: `Bearer ${token}` },
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (userResponse.status === 401 || userResponse.status === 403)
      return error(401, "Session expired. Sign in again.");
    if (!userResponse.ok) return error(503, "Account service unavailable.");
    const identity = await userResponse.json() as { id?: string; email_confirmed_at?: string | null };
    if (!identity.id || !identity.email_confirmed_at) return error(403, "Verified account required.");

    // PostgREST validates the user's JWT; the SQL operation derives its owner
    // exclusively from auth.uid(). No client-supplied user identifier is accepted.
    const result = await fetch(new URL(`/rest/v1/rpc/${operation}`, config.url), {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(parameters),
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (result.status === 401) return error(401, "Session expired. Sign in again.");
    if (result.status === 403) return error(403, "This account cannot perform that operation.");
    if (result.status === 400 || result.status === 409 || result.status === 422)
      return error(400, "Account information is incomplete or invalid.");
    if (!result.ok) return error(503, "Account operation unavailable.");
    return NextResponse.json(await result.json(), { headers: authHeaders });
  } catch {
    return error(503, "Account service unavailable.");
  }
}
