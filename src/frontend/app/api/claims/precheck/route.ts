import { backendUrl } from "@/lib/claims";

// Six photos and one estimate: the same limit as the API.
const MAX_BYTES = 7 * 5 * 1024 * 1024 + 64 * 1024;

const refuse = (detail: string, status: number) => Response.json({ detail }, { status });

// Passes the chosen files to the API, which reads them and keeps nothing.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) {
    return refuse("This request came from another site.", 403);
  }
  const length = Number(request.headers.get("content-length"));
  if (!length || length > MAX_BYTES) return refuse("The files are too large together.", 413);
  try {
    const response = await fetch(`${backendUrl()}/api/claims/precheck`, {
      method: "POST",
      body: await request.formData(),
      signal: AbortSignal.timeout(60_000),
    });
    return Response.json(await response.json(), { status: response.status });
  } catch {
    return refuse("The files could not be checked. You can still send your claim.", 502);
  }
}
