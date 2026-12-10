import { CLAIM_ID, rememberClaim } from "@/lib/claim-access";
import { backendUrl } from "@/lib/claims";

// Six photos, one estimate and the text fields: the same limit as the API.
const MAX_BYTES = 7 * 5 * 1024 * 1024 + 64 * 1024;

const refuse = (detail: string, status: number) => Response.json({ detail }, { status });

// The browser cannot reach the API's network name, so the form posts here and we pass it on.
export async function POST(request: Request) {
  // Browsers always name the origin of a POST: another site's page is turned away.
  const origin = request.headers.get("origin");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) {
    return refuse("This request came from another site.", 403);
  }
  const length = Number(request.headers.get("content-length"));
  if (!length || length > MAX_BYTES) return refuse("The files are too large together.", 413);

  let response: Response;
  let answer: Record<string, unknown>;
  try {
    response = await fetch(`${backendUrl()}/api/claims`, {
      method: "POST",
      body: await request.formData(),
      signal: AbortSignal.timeout(60_000),
    });
    answer = await response.json();
  } catch {
    return refuse("The claim service cannot be reached. Try again.", 502);
  }
  // The access code goes into an HttpOnly cookie: page scripts never receive it.
  const { access_code: code, ...visible } = answer;
  if (response.ok && typeof code === "string" && CLAIM_ID.test(String(visible.claim_id))) {
    await rememberClaim(String(visible.claim_id), code);
  }
  return Response.json(visible, { status: response.status });
}
