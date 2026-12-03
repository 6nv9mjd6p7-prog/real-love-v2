import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authConfig, authHeaders, authError, requireSameOrigin } from "@/lib/auth/response";

export const runtime = "nodejs";

const requestSchema = z.object({ email: z.email().max(254) }).strict();

const genericMessage = "If this email has an account, password reset instructions will be sent.";

export async function POST(request: NextRequest) {
  if (!requireSameOrigin(request)) return authError("Request origin not permitted.", 403);
  if (!request.headers.get("content-type")?.includes("application/json"))
    return authError("Expected JSON.", 415);
  const raw = await request.text();
  if (raw.length > 4096) return authError("Request too large.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return authError("Invalid request.", 400); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return authError("Enter a valid email address.", 400);
  const config = authConfig();
  if (!config) return authError("Password recovery is unavailable.", 503);
  try {
    const result = await fetch(new URL("/auth/v1/recover", config.url), {
      method: "POST",
      headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify({ email: parsed.data.email.trim().toLowerCase() }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (result.status === 429) return authError("Too many requests. Try later.", 429);
    // Same outward message regardless of account existence or email-delivery response.
    return NextResponse.json({ message: genericMessage }, { headers: authHeaders });
  } catch {
    return authError("Password recovery is temporarily unavailable.", 503);
  }
}
