import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { accountRpc, validAccountWrite } from "@/lib/auth/account-rpc";
import { authHeaders } from "@/lib/auth/response";

export const runtime = "nodejs";

const dateOfBirth = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ids = z.array(z.number().int().positive().max(Number.MAX_SAFE_INTEGER)).max(1000);
const update = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  date_of_birth: dateOfBirth.optional(),
  location_id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  interest_ids: ids.optional(),
  topic_ids: ids.optional(),
}).strict().refine(data => Object.keys(data).length > 0);

export async function GET(request: NextRequest) {
  return accountRpc(request, "v2_my_onboarding");
}

export async function PATCH(request: NextRequest) {
  if (!validAccountWrite(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: authHeaders });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Expected JSON." }, { status: 415, headers: authHeaders });
  }
  const raw = await request.text();
  if (raw.length > 12000) {
    return NextResponse.json({ error: "Request too large." }, { status: 413, headers: authHeaders });
  }
  let data: unknown;
  try { data = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400, headers: authHeaders });
  }
  const parsed = update.safeParse(data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid onboarding fields." }, { status: 400, headers: authHeaders });
  }
  return accountRpc(request, "v2_save_my_onboarding", {
    ...(parsed.data.display_name !== undefined && { p_display_name: parsed.data.display_name }),
    ...(parsed.data.date_of_birth !== undefined && { p_date_of_birth: parsed.data.date_of_birth }),
    ...(parsed.data.location_id !== undefined && { p_location_id: parsed.data.location_id }),
    ...(parsed.data.interest_ids !== undefined && { p_interest_ids: parsed.data.interest_ids }),
    ...(parsed.data.topic_ids !== undefined && { p_topic_ids: parsed.data.topic_ids }),
  });
}
