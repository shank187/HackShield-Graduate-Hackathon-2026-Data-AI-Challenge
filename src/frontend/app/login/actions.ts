"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { backendUrl } from "@/lib/claims";
import { COOKIE, SESSION_COOKIE, sessionToken } from "@/lib/session";

export async function signIn(form: FormData) {
  const response = await fetch(`${backendUrl()}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: String(form.get("password") ?? "") }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response?.ok) redirect(`/login?problem=${response?.status ?? 502}`);
  const { token, expires_in } = (await response.json()) as { token: string; expires_in: number };
  (await cookies()).set(SESSION_COOKIE, token, { ...COOKIE, sameSite: "strict", path: "/", maxAge: expires_in });
  redirect("/reviews");
}

export async function signOut() {
  const token = await sessionToken();
  if (token) {
    await fetch(`${backendUrl()}/api/session`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(
      () => null,
    );
  }
  (await cookies()).set(SESSION_COOKIE, "", { ...COOKIE, sameSite: "strict", path: "/", maxAge: 0 });
  redirect("/login");
}
