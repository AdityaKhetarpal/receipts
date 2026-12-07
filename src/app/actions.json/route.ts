// Tells Blink clients which URLs on this site are Solana Actions.
import { ACTIONS_CORS_HEADERS, type ActionsJson } from "@solana/actions";

export function GET() {
  const body: ActionsJson = {
    rules: [
      { pathPattern: "/", apiPath: "/api/actions/receipts" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  };
  return Response.json(body, { headers: ACTIONS_CORS_HEADERS });
}

export const OPTIONS = GET;
