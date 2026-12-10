// Server only (it reads cookies). The reviewer's session token stays in an HttpOnly cookie, and the
// API checks it on every call: this file only carries it.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { backendUrl } from "./claims";

export const SESSION_COOKIE = "vc_reviewer";
// Secure cookies work on http://localhost and 127.0.0.1; anywhere else they require HTTPS.
export const COOKIE = { httpOnly: true, secure: true } as const;

export const sessionToken = async () => (await cookies()).get(SESSION_COOKIE)?.value;

// Every reviewer page and action reads its data through this: no valid session, no data.
export async function reviewerFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await sessionToken();
  if (!token) redirect("/login");
  const response = await fetch(`${backendUrl()}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(10_000),
  });
  if (response.status === 401) redirect("/login?problem=401-session");
  return response;
}
