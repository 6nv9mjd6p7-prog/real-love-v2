import { NextRequest, NextResponse } from "next/server";
import { accountRpc, validAccountWrite } from "@/lib/auth/account-rpc";
import { authHeaders } from "@/lib/auth/response";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!validAccountWrite(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: authHeaders });
  }
  if (request.headers.get("content-length") && Number(request.headers.get("content-length")) > 0) {
    return NextResponse.json({ error: "Activation accepts no fields." }, { status: 400, headers: authHeaders });
  }
  return accountRpc(request, "v2_activate_my_onboarding");
}
