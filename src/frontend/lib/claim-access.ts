// Server only. A claimant has no account: the access code of each claim is kept in an HttpOnly
// cookie of the browser that sent it, and can be typed in again on another device.
import { cookies } from "next/headers";
import { COOKIE } from "./session";

export const CLAIM_ID = /^[A-Za-z0-9-]{1,64}$/;
const PREFIX = "vc_claim_";

export const claimCode = async (id: string) => (await cookies()).get(PREFIX + id)?.value;

export const myClaims = async () =>
  (await cookies())
    .getAll()
    .filter((cookie) => cookie.name.startsWith(PREFIX))
    .map((cookie) => cookie.name.slice(PREFIX.length))
    .filter((id) => CLAIM_ID.test(id));

export async function rememberClaim(id: string, code: string) {
  (await cookies()).set(PREFIX + id, code, { ...COOKIE, sameSite: "lax", path: "/claims", maxAge: 30 * 24 * 3600 });
}
