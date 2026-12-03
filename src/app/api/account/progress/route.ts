import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { accountRpc, validAccountWrite } from "@/lib/auth/account-rpc";
import { authHeaders } from "@/lib/auth/response";

export const runtime = "nodejs";

const stepSchema = z.object({
  step: z.enum(["identity", "interests", "perspectives", "communication"]),
}).strict();

export async function GET(request: NextRequest) {
  return accountRpc(request, "v2_my_onboarding_progress");
}

export async function PATCH(request: NextRequest) {
  if (!validAccountWrite(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: authHeaders });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Expected JSON." }, { status: 415, headers: authHeaders });
  }
  const raw = await request.text();
  if (raw.length > 1000) {
    return NextResponse.json({ error: "Request too large." }, { status: 413, headers: authHeaders });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400, headers: authHeaders });
  }
  const parsed = stepSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid onboarding stage." }, { status: 400, headers: authHeaders });
  }
  return accountRpc(request, "v2_set_my_onboarding_step", { p_step: parsed.data.step });
}
