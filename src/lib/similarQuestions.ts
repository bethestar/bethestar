/** 질문 제목에서 비슷한 질문을 찾을 낱말을 고르고, 찾은 제목에 점수를 매긴다(순수 계산). 점검: npm run similar:check */

/** 어떤 질문에나 붙어 비슷한지 가리는 데 쓸모없는 낱말의 앞부분 */
const COMMON = /^(질문|문의|궁금|어떻게|어떤|어느|언제|얼마|무엇|뭔가|혹시|경우|관련|대한|대해|대하|때문|있나|있을|있는|없나|없는|하나요|하는|할까|할때|되나|되는|될까|인가|인지|한지|가능|해야|하면|되면|처리|방법|좋을|맞나|맞는|알려|부탁|도와|드려|드립|여쭤|안녕|제가|저희|이런|그런|이럴|그럼)/;
/** 낱말 끝에 붙는 조사. 긴 것부터 본다 */
const JOSA = /(에서는|으로는|에게서|이라도|이라고|에서|에게|에는|으로|까지|부터|처럼|보다|이나|이란|하고|라도|은|는|이|가|을|를|의|에|로|도|만|와|과|나|란)$/;

export function questionKeywords(title: string): string[] {
  const out: string[] = [];
  for (const raw of title.split(/[^0-9A-Za-z가-힣]+/)) {
    if (raw.length < 2 || COMMON.test(raw)) continue;
    const cut = raw.replace(JOSA, "");
    const word = cut.length >= 2 ? cut : raw;
    // "2년"처럼 숫자와 단위뿐인 낱말은 너무 많은 글에 걸린다
    if (/^\d+[가-힣]?$/.test(word) || out.includes(word)) continue;
    out.push(word);
  }
  return out.slice(0, 6);
}

/** 낱말이 셋 이상이면 둘은 맞아야 비슷하다고 본다 */
export function similarScore(keywords: string[], title: string): number {
  const flat = title.replace(/\s+/g, "");
  const hit = keywords.filter((k) => flat.includes(k)).length;
  return hit >= (keywords.length >= 3 ? 2 : 1) ? hit : 0;
}
