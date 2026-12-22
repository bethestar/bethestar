// 조문 비교(연혁 상자·개정 법령 시행 일정)에서 선 문자 표·계산식 상자가 글자 비교로 새어 나가지 않는지 본다.
// data/law-boxes.json(npm run boxes 결과, 사이트 모든 법령의 실제 상자)을 모두 써서
//   ① 같은 판끼리 비교  ② 표 내용이 바뀐 판과 비교  ③ 표가 새로 생긴 판과 비교  ④ 표가 없어진 판과 비교
//   ⑤ 줄 앞 공백만 다른 판  ⑥ 칸 안 줄바꿈 자리만 다른 표(같은 표로 봐야 함)
// 를 돌리고, 글 조각(빨강·초록 글자로 그려지는 부분)에 선 문자 줄이 하나라도 남으면 실패로 끝낸다.
// 실행: npm run diff:check   (Node 22 이상, 인터넷 필요 없음)
import { readFileSync } from "node:fs";
import { diffLawLines, sameLawLines, type DiffLine } from "../src/lib/textDiff.ts";
import { isWide, parseTableGrid } from "../src/lib/lawBox.ts";

const BOX = /[\u2500-\u257F]/;
const boxes: { name: string; jo: string; lines: string[] }[] = JSON.parse(readFileSync("data/law-boxes.json", "utf8"));

const leaks: string[] = [];
const counts = { cases: 0, same: 0, changed: 0 };
function check(label: string, out: DiffLine[], expect: "same" | "changed") {
  counts.cases++;
  for (const l of out) {
    if (l.block) continue;
    if (l.parts.some((p) => p.s.split("\n").some((s) => BOX.test(s)))) {
      leaks.push(`${label}: 글 조각에 선 문자 → ${l.parts.map((p) => p.s).join("").slice(0, 60)}`);
      return;
    }
  }
  const blocks = out.filter((l) => l.block);
  if (expect === "same" && blocks.some((b) => b.kind !== "same")) leaks.push(`${label}: 같은 상자가 바뀐 것으로 나옴`);
  if (expect === "changed" && !blocks.some((b) => b.kind !== "same")) leaks.push(`${label}: 바뀐 상자가 같은 것으로 나옴`);
  counts[expect]++;
}

for (const b of boxes) {
  const label = `${b.name} ${b.jo}`;
  const body = b.lines.join("\n");
  const text = `① 다음 표에 따른다.\n${body}\n② 그 밖의 사항은 대통령령으로 정한다.`;
  const line = (t: string) => [{ depth: 0, text: t }];
  // 표 안 글자 하나를 바꾼 판: 첫 번째 숫자·한글 글자를 다른 글자로
  const changedBody = body.replace(/[0-9가-힣]/, (c) => (/\d/.test(c) ? String((+c + 1) % 10) : c === "가" ? "나" : "가"));
  check(`${label} 같은 판`, diffLawLines(line(text), line(text)), "same");
  check(`${label} 한 판만`, sameLawLines(line(text)), "same");
  if (changedBody !== body) check(`${label} 표 내용 바뀜`, diffLawLines(line(text), line(text.replace(body, changedBody))), "changed");
  check(`${label} 표 새로 생김`, diffLawLines(line("① 다음 표에 따른다.\n② 그 밖의 사항은 대통령령으로 정한다."), line(text)), "changed");
  check(`${label} 표 없어짐`, diffLawLines(line(text), line("① 다음 표에 따른다.\n② 그 밖의 사항은 대통령령으로 정한다.")), "changed");
  // 줄 앞 공백만 다른 판은 같은 상자로 본다
  check(`${label} 앞 공백만 다름`, diffLawLines(line(text), line(text.replace(/\n/g, "\n  "))), "same");
}

// 칸 안 줄바꿈 자리만 다른 표(소득세법 시행령 제167조의3 지역 표 "분 당구"/"분당구")는 같은 표로 본다.
const w = (s: string) => [...s].reduce((n, ch) => n + (isWide(ch) ? 2 : 1), 0);
const pad = (s: string, n: number) => s + " ".repeat(n - w(s));
/** rows: 행마다 칸마다 줄 목록. 칸 폭(widths, 표시 폭)에 맞춰 선 문자 표를 만든다. */
function box(widths: number[], rows: string[][][]): string {
  const bar = (l: string, m: string, r: string) => l + widths.map((n) => "─".repeat(n / 2)).join(m) + r;
  const out = [bar("┌", "┬", "┐")];
  rows.forEach((cells, ri) => {
    const h = Math.max(...cells.map((c) => c.length));
    for (let k = 0; k < h; k++) out.push("│" + cells.map((c, ci) => pad(c[k] ?? "", widths[ci])).join("│") + "│");
    out.push(ri === rows.length - 1 ? bar("└", "┴", "┘") : bar("├", "┼", "┤"));
  });
  return out.join("\n");
}
{
  const before = box([12, 28], [[["1. 서울특"], ["성동구, 마포구"]], [["2. 경기", "도"], ["성남시 수정구ㆍ중원구ㆍ분", "당구, 과천시"]]]);
  const after = box([12, 28], [[["1. 서울특"], ["성동구, 마포구"]], [["2. 경기도"], ["성남시 수정구ㆍ중원구ㆍ", "분당구, 과천시"]]]);
  const t = (b: string) => [{ depth: 0, text: `① 다음 표에 따른다.\n${b}` }];
  check("줄바꿈 자리만 다른 지역 표", diffLawLines(t(before), t(after)), "same");
  check("지역이 실제로 바뀐 표", diffLawLines(t(before), t(after.replace("과천시", "광명시"))), "changed");
}

// 실제 원문(소득세법 시행령 제167조의3 2026. 2. 27. 판, MST 283631): "분" 뒤가 4칸 빈 줄. 칸 글자가 "분당구"로 붙어야 한다.
{
  const old = [
    "┌───────┬──────────────────────────────┐",
    "│1. 서울특별시 │성동구, 마포구, 강동구, 영등포구, 양천구, 동작구, 광진구, 중│",
    "│              │구, 종로구, 서대문구, 강서구, 노원구, 성북구, 구로구, 동대문│",
    "│              │구, 관악구, 은평구, 중랑구, 금천구, 강북구, 도봉구          │",
    "├───────┼──────────────────────────────┤",
    "│2. 경기도     │수원시 장안구ㆍ팔달구ㆍ영통구, 성남시 수정구ㆍ중원구ㆍ분    │",
    "│              │당구, 안양시 동안구, 과천시, 용인시 수지구, 광명시, 하남시, │",
    "│              │의왕시                                                      │",
    "└───────┴──────────────────────────────┘",
  ];
  const cells = (parseTableGrid(old) ?? []).flat().map((c) => c.text);
  counts.cases++;
  if (!cells.some((t) => t.includes("분당구")) || cells.some((t) => t.includes("분 당구")) || !cells.some((t) => t.includes("중구, 종로구")))
    leaks.push(`제167조의3 2026.2.27. 지역 표 칸 글자: ${cells.join(" / ").slice(0, 120)}`);
}

console.log(`상자 ${boxes.length}개 · 비교 ${counts.cases}건 (같음 ${counts.same} · 바뀜 ${counts.changed})`);
if (leaks.length) {
  console.log(`실패 ${leaks.length}건:\n  ` + leaks.slice(0, 40).join("\n  "));
  process.exit(1);
}
console.log("실패 0건: 표·계산식 상자가 글자 비교로 새지 않음");
