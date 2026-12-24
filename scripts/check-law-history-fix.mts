/** 조문 연혁 공포본 점검: node --experimental-strip-types scripts/check-law-history-fix.mts
 *  자료(scripts/fixtures/law-history-fix.json)는 2026-12-24 운영 사이트가 법제처에서 받은 실제 이력·본문·부칙이고,
 *  정답 공포번호는 각 공포본 부칙의 시행일 조항과 본문 끝 개정 표시에서 읽은 값이다. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { amendDates, effectOn, fixEntries, mentionsJo, type Promulgation } from "../src/lib/lawHistoryFix.ts";
import type { HistoryEntry } from "../src/lib/lawHistory.ts";

type Body = { title: string; lines: { text: string }[]; note: string; deleted: boolean };
type Case = { name: string; anchor: string; date: string; lawNames: string[]; entries: HistoryEntry[]; proms: Promulgation[]; addenda: Record<string, string[]>; before: Body; now: Body };
const cases = JSON.parse(readFileSync(new URL("./fixtures/law-history-fix.json", import.meta.url), "utf8")) as Case[];

const WANT: Record<string, string[]> = {
  "조세특례제한법 a97 20270101": ["22152"],
  "조세특례제한법 a104-15 20270101": ["22152", "22159"], // 제22159호 부칙이 인용 법률 이름을 함께 고침
  "조세특례제한법 a69 20270101": ["22152", "22158"],
  "법인세법 a21 20280101": ["10423"], // 부칙 제1조: 제21조제2호는 2028.1.1.부터
  "법인세법 a92 20270101": ["17652"],
  "소득세법 시행규칙 a103 20270101": ["22"],
  "소득세법 a118-17 20270101": ["21221", "22151"],
  "소득세법 시행령 a167-4 20270101": ["32516"], // 글이 사실상 같아 법제처 값을 그대로 둔다
  "소득세법 a97-2 20260101": ["21221"], // 이미 시행된 판
  // 이미 시행된 판: 법제처는 그날 일부라도 시행되는 공포본을 모두 주므로 이 조를 고친 것만 남긴다
  "소득세법 a12 20180101": ["13558"],
  "상속세 및 증여세법 a48 20210101": ["16846", "17654"], // 제16846호 부칙 제1조: 제48조제2항제7호는 2021.1.1.부터
  "소득세법 시행령 a189-2 20250101": ["33267"], // 부칙 제1조제1호나목: 제189조의2는 2025.1.1.부터
  "조세특례제한법 a13 20200401": ["16859"], // 벤처투자 촉진에 관한 법률 부칙이 이 조를 고침
};
let n = 0;
for (const c of cases) {
  const key = `${c.name} ${c.anchor} ${c.date}`;
  const out = await fixEntries(c.entries, {
    anchor: c.anchor,
    lawNames: c.lawNames,
    later: c.proms.filter((p) => p.efYd > "20261224"),
    promsOn: async () => c.proms,
    addenda: async () => c.addenda,
    bodyAt: async (a) => (a.joEfYd === c.date ? c.now : c.before),
  });
  assert.deepEqual(out.at(-1)!.amends.map((a) => a.promulgationNo), WANT[key], key);
  assert.equal(out.length, c.entries.length, key);
  n++;
}
assert.equal(n, Object.keys(WANT).length);

const text = (...t: string[]) => ({ lines: t.map((x) => ({ text: x })) });
const eq = (a: unknown, b: unknown) => (assert.deepEqual(a, b), n++);
eq([...amendDates(text("14. 삭제 <2026.12.22>", "가 <개정 2015. 8. 28., 2024.12.31>", "[시행일: 2027.1.1] 제3조"))], ["20261222", "20150828", "20241231"]);
eq([mentionsJo("제6조부터 제8조까지", "a7"), mentionsJo("제118조의9부터 제118조의18까지", "a118-12"), mentionsJo("「소득세법」 제12조", "a12"), mentionsJo("제103조제11항부터 제15항까지, 제110조", "a105")], [true, true, false, false]);
const late = ["제1조(시행일) 이 법은 공포한 날부터 시행한다. 다만, 제5조의 개정규정은 공포 후 1년이 경과한 날부터 시행한다."];
eq([effectOn(late, "20260908", "a5", "20270909"), effectOn(late, "20260908", "a6", "20260908"), effectOn(late, "20260908", "a5", "20260908")], ["listed", "whole", null]);
console.log(`조문 연혁 공포본 점검 통과: ${n}건 (실제 조문 ${cases.length}건 포함)`);
