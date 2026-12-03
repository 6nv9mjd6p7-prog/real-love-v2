import { NextRequest } from "next/server";
import { accountRpc } from "@/lib/auth/account-rpc";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return accountRpc(request, "v2_onboarding_catalog");
}
