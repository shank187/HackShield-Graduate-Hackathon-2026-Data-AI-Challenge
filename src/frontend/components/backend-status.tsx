type Health = { status: string; service: string; version: string };

async function getHealth(): Promise<Health | null> {
  // BACKEND_URL is set by compose.yaml (http://backend:8000). Outside Docker, the default is used.
  const base = process.env.BACKEND_URL ?? "http://localhost:8000";
  try {
    const response = await fetch(`${base}/health`, { cache: "no-store", signal: AbortSignal.timeout(2000) });
    return response.ok ? ((await response.json()) as Health) : null;
  } catch {
    return null;
  }
}

export async function BackendStatus() {
  const health = await getHealth();
  // Said only when it matters to the visitor.
  return health ? null : <p>The claim service cannot be reached right now.</p>;
}
