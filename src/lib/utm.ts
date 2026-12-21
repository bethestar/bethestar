/**
 * 홍보 주소 꼬리표(UTM) 읽기. DB 0021(visit_sources·signup_sources)과 같은 규칙으로 값을 다듬는다.
 * 꼬리표 예: https://www.semuin.co.kr/?utm_source=naver_cafe&utm_medium=post&utm_campaign=open_2027
 * - utm_source(어디서) 는 꼭 있어야 하고, utm_medium(어떤 방식)·utm_campaign(어떤 홍보) 은 없어도 된다.
 * - 소문자, 영문·숫자·. _ - 만, 40자 이내. 맞지 않는 값은 버린다(한글·개인정보가 섞이지 않게).
 */
export interface Utm {
  source: string;
  medium: string | null;
  campaign: string | null;
}

const OK = /^[a-z0-9._-]{1,40}$/;

export function cleanUtm(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.trim().toLowerCase();
  return OK.test(s) ? s : null;
}

/** 주소의 ? 부분에서 꼬리표를 읽는다. utm_source 가 없거나 맞지 않으면 null */
export function readUtm(search: string): Utm | null {
  const p = new URLSearchParams(search);
  const source = cleanUtm(p.get("utm_source"));
  if (!source) return null;
  return { source, medium: cleanUtm(p.get("utm_medium")), campaign: cleanUtm(p.get("utm_campaign")) };
}

/** 처음 들어온 꼬리표를 이 브라우저에 30일 보관한다(가입 경로를 남길 때 씀) */
export const FIRST_UTM_KEY = "semuin:first-utm";
export const FIRST_UTM_DAYS = 30;

export interface StoredUtm extends Utm {
  /** 처음 본 시각(ms) */
  at: number;
}

export function parseStoredUtm(raw: string | null, now: number): StoredUtm | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<StoredUtm>;
    const source = cleanUtm(v.source);
    if (!source || typeof v.at !== "number") return null;
    if (now - v.at > FIRST_UTM_DAYS * 86_400_000) return null;
    return { source, medium: cleanUtm(v.medium), campaign: cleanUtm(v.campaign), at: v.at };
  } catch {
    return null;
  }
}
