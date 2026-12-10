import { backendUrl } from "@/lib/claims";

// The browser cannot reach the API, so the policy search passes through here. No claim data.
export async function GET(request: Request) {
  const question = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 200);
  try {
    const response = await fetch(`${backendUrl()}/api/policy/clauses?q=${encodeURIComponent(question)}`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return Response.json(await response.json(), { status: response.status });
  } catch {
    return Response.json({ detail: "The search is not available." }, { status: 502 });
  }
}
