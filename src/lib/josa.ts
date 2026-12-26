/** 숫자를 읽을 때 받침이 있는 것: 영·일·삼·육·칠·팔 */
const DIGIT_FINAL = "013678";
/** 영문자를 이름으로 읽을 때 받침이 있는 것: 엘·엠·엔·알 */
const LETTER_FINAL = "LMNR";

/** 낱말 뒤에 붙는 "이/가". 읽는 소리를 모르는 글자로 끝나면 "이(가)". */
export function iGa(word: string): "이" | "가" | "이(가)" {
  const c = word.replace(/[^가-힣0-9A-Za-z]+$/, "").slice(-1).toUpperCase();
  if (!c) return "이(가)";
  const n = c.charCodeAt(0) - 0xac00;
  const final = n >= 0 ? n % 28 !== 0 : /\d/.test(c) ? DIGIT_FINAL.includes(c) : LETTER_FINAL.includes(c);
  return final ? "이" : "가";
}
