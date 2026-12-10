import { CLAIM_ID, claimCode } from "@/lib/claim-access";
import { backendUrl } from "@/lib/claims";

// One photo, one estimate and a short message.
const MAX_BYTES = 2 * 5 * 1024 * 1024 + 64 * 1024;

// Plain HTML forms post here. It sits under /claims so the claim's HttpOnly cookie comes along.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Browsers always name the origin of a POST: another site's page is turned away.
  const origin = request.headers.get("origin");
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))) {
    return new Response("This request came from another site.", { status: 403 });
  }
  const { id } = await params;
  const code = CLAIM_ID.test(id) ? await claimCode(id) : undefined;
  if (!code) return new Response("No such claim.", { status: 404 });
  const back = (done: string) => new Response(null, { status: 303, headers: { Location: `/claims/${id}?done=${done}` } });
  const length = Number(request.headers.get("content-length"));
  if (!length || length > MAX_BYTES) return back("large");

  try {
    const form = await request.formData();
    const withdraw = form.get("action") === "withdraw";
    form.delete("action");
    const response = await fetch(`${backendUrl()}/api/claims/${id}/${withdraw ? "withdraw" : "documents"}`, {
      method: "POST",
      headers: { "X-Claim-Code": code },
      body: withdraw ? undefined : form,
      signal: AbortSignal.timeout(60_000),
    });
    if (response.ok) return back(withdraw ? "withdrawn" : "added");
    return back(response.status === 409 ? "closed" : response.status === 422 ? "refused" : response.status === 429 ? "busy" : "failed");
  } catch {
    return back("failed");
  }
}
