import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { accountRpc, validAccountWrite } from "@/lib/auth/account-rpc";
import { authHeaders } from "@/lib/auth/response";

export const runtime = "nodejs";

const perspective = z.object({
  body: z.string().trim().min(1).max(300),
  visibility: z.enum(["discover", "connections_only", "private"]).optional(),
}).strict();

const replacement = z.object({
  items: z.array(perspective).max(3),
}).strict();

export async function GET(request: NextRequest) {
  return accountRpc(request, "v2_my_perspectives");
}

export async function PUT(request: NextRequest) {
  if (!validAccountWrite(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: authHeaders });
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return NextResponse.json({ error: "Expected JSON." }, { status: 415, headers: authHeaders });
  }
  const raw = await request.text();
  if (raw.length > 1600) {
    return NextResponse.json({ error: "Request too large." }, { status: 413, headers: authHeaders });
  }
  let value: unknown;
  try { value = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400, headers: authHeaders });
  }
  const parsed = replacement.safeParse(value);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid perspective entries." }, { status: 400, headers: authHeaders });
  }
  return accountRpc(request, "v2_replace_my_perspectives", {
    p_items: parsed.data.items,
  });
}
