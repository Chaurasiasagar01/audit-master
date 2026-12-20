import type { NextRequest } from "next/server";
import { isAddress } from "@/hyperliquid/address";

/**
 * Where the search form lands without JavaScript: /search?address=<input>.
 * It redirects to the audit page, which shows either the report or the
 * "not an address" message. With JavaScript the search box validates in
 * place and never comes here (spec 05.2).
 */
export function GET(request: NextRequest): Response {
  const input = (request.nextUrl.searchParams.get("address") ?? "").trim();
  const target =
    input === "" ? "/" : `/a/${isAddress(input) ? input.toLowerCase() : encodeURIComponent(input)}`;
  return new Response(null, { status: 303, headers: { Location: target } });
}
