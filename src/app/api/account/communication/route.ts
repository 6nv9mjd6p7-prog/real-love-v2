import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { accountRpc, validAccountWrite } from "@/lib/auth/account-rpc";
import { authHeaders } from "@/lib/auth/response";
import { audiences, choices } from "@/lib/communication";

export const runtime = "nodejs";

const input = z.object({
  choices: z.array(z.enum(choices)).max(6).refine(values => new Set(values).size === values.length),
  visibility: z.enum(audiences).optional(),
}).strict();

export async function GET(request: NextRequest) {
  return accountRpc(request, "v2_my_communication");
}

export async function PUT(request: NextRequest) {
  const fail = (status: number, error: string) =>
    NextResponse.json({ error }, { status, headers: authHeaders });
  if (!validAccountWrite(request)) return fail(403, "Forbidden");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return fail(415, "Expected JSON.");
  const raw = await request.text();
  if (raw.length > 2048) return fail(413, "Request too large.");
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return fail(400, "Invalid JSON."); }
  const result = input.safeParse(data);
  if (!result.success) return fail(400, "Invalid communication preferences.");
  return accountRpc(request, "v2_replace_my_communication", {
    p_choices: result.data.choices,
    p_visibility: result.data.visibility ?? null,
  });
}
