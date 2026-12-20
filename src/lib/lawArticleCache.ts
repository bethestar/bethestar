import type { LawArticleResponse } from "@/lib/lawDelegation";

/**
 * 펼친 조문(/api/law-article) 응답을 화면이 살아 있는 동안 기억한다.
 * 같은 조문을 접었다 다시 펼치면 서버를 다시 부르지 않고 바로 그린다(폰 4G 흉내에서 다시 펼침 0.4~2.6초 걸리던 것).
 * 실패한 응답은 기억하지 않는다. 너무 많이 쌓이지 않게 오래된 것부터 지운다.
 */
const MAX = 300;
const done = new Map<string, LawArticleResponse>();
const pending = new Map<string, Promise<LawArticleResponse>>();

/** 이미 받아 둔 응답 (없으면 undefined). 첫 그림에서 "불러오는 중" 없이 바로 보이게 쓴다. */
export function cachedLawArticle(qs: string): LawArticleResponse | undefined {
  return done.get(qs);
}

/**
 * 응답을 받는다. 같은 주소를 동시에 여러 곳에서 불러도 한 번만 요청한다.
 * 상자를 접어도 요청은 끝까지 받아 기억해 둔다(다시 펼칠 때 바로 보이게). 접힌 상자는 결과를 무시하면 된다.
 */
export function loadLawArticle(qs: string): Promise<LawArticleResponse> {
  const hit = done.get(qs);
  if (hit) return Promise.resolve(hit);
  const wait = pending.get(qs);
  if (wait) return wait;
  const p = fetch(`/api/law-article?${qs}`)
    .then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "불러오지 못했어요");
      return j as LawArticleResponse;
    })
    .then((j) => {
      done.set(qs, j);
      if (done.size > MAX) done.delete(done.keys().next().value!);
      return j;
    })
    .finally(() => {
      pending.delete(qs);
    });
  pending.set(qs, p);
  return p;
}
