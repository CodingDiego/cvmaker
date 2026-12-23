import "server-only";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookie,
  refreshCookie,
  clearedCookie,
} from "./cookie-config";

export { ACCESS_COOKIE, REFRESH_COOKIE };

export async function setAuthCookies(accessToken: string, refreshToken: string) {
  const store = await cookies();
  store.set(accessCookie(accessToken));
  store.set(refreshCookie(refreshToken));
}

export async function clearAuthCookies() {
  const store = await cookies();
  // Same attributes as when they were set: a delete without the parent domain
  // leaves the production cookies in place.
  store.set(clearedCookie(ACCESS_COOKIE));
  store.set(clearedCookie(REFRESH_COOKIE));
}

export async function readAuthCookies() {
  const store = await cookies();
  return {
    accessToken: store.get(ACCESS_COOKIE)?.value ?? null,
    refreshToken: store.get(REFRESH_COOKIE)?.value ?? null,
  };
}
