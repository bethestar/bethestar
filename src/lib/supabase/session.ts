/**
 * 로그인 유지 방식 (2026-12-14)
 * - 로그인 화면의 "로그인 상태 유지"를 체크하면 KEEP_COOKIE 를 남긴다. 이때만 로그인 쿠키를 오래(400일) 둔다.
 * - 체크하지 않으면 로그인 쿠키를 만료일 없는 쿠키로 바꿔 브라우저를 닫으면 지워지게 한다.
 *   @supabase/ssr 은 cookieOptions.maxAge 를 줘도 400일로 덮어쓰므로(DEFAULT_COOKIE_OPTIONS) 쿠키를 쓰는 곳에서 직접 뺀다.
 * - 체크하지 않은 경우 IDLE_LIMIT_MS 동안 아무 활동이 없으면 로그아웃한다(SEEN_COOKIE = 마지막 활동 시각).
 *   크롬·엣지의 "중단한 위치에서 계속" 설정은 만료일 없는 쿠키도 되살리므로 이 시간 제한이 그 경우를 막는다.
 */
export const KEEP_COOKIE = "semuin_keep";
export const SEEN_COOKIE = "semuin_seen";
export const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;
/** 로그인 유지·마지막 활동 쿠키의 보관 기간(초) */
export const LONG_MAX_AGE = 400 * 24 * 60 * 60;

type CookieOpts = { maxAge?: number; expires?: Date | string | number } & Record<string, unknown>;

/** 로그인 유지가 아니면 로그인 쿠키에서 만료 설정을 빼서 브라우저를 닫을 때 지워지게 한다. 삭제(maxAge 0)는 그대로 둔다 */
export function authCookieOptions<T extends CookieOpts | undefined>(options: T, keep: boolean): T {
  if (keep || !options) return options;
  if (options.maxAge === 0) return options;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { maxAge, expires, ...rest } = options;
  return rest as T;
}

/** Supabase 로그인 쿠키(sb-<ref>-auth-token, 나뉜 경우 .0 .1 …) 이름인가 */
export function isAuthCookie(name: string) {
  return name.startsWith("sb-") && name.includes("-auth-token") && !name.includes("code-verifier");
}

/** 마지막 활동 시각으로 보아 시간 제한이 지났는가. 기록이 없거나 이상하면 지나지 않은 것으로 본다 */
export function idleExpired(seen: string | undefined, now = Date.now()) {
  const t = Number(seen);
  return Number.isFinite(t) && t > 0 && now - t > IDLE_LIMIT_MS;
}
