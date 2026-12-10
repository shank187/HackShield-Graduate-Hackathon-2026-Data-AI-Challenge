import { reviewerFetch } from "@/lib/session";

// Passes the PNG preview through with the reviewer's session; the API checks it.
export async function GET(_: Request, { params }: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await params;
  if (!/^[A-Za-z0-9-]+$/.test(id) || !/^[A-Za-z0-9_-]+$/.test(name)) return new Response(null, { status: 404 });
  const response = await reviewerFetch(`/api/reviews/${id}/preview/${name}`);
  if (!response.ok) return new Response(null, { status: 404 });
  return new Response(response.body, {
    headers: { "content-type": "image/png", "x-content-type-options": "nosniff", "cache-control": "private, no-store" },
  });
}
