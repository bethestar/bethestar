// data/law-boxes.json(npm run boxes 결과)의 상자를 모두 lib/lawBox 로 읽어 보고, 표·계산식으로 못 바뀐 상자를 보여 준다.
// 실행: npm run boxes:check   (Node 22 이상, 인터넷 필요 없음)
import { readFileSync } from "node:fs";
import { looksLikeTable, parseFormula, parseTableGrid } from "../src/lib/lawBox.ts";

const boxes: { name: string; jo: string; lines: string[] }[] = JSON.parse(readFileSync("data/law-boxes.json", "utf8"));
const count: Record<string, number> = {};
const fails: string[] = [];
for (const b of boxes) {
  const table = looksLikeTable(b.lines);
  const ok = table ? parseTableGrid(b.lines) : parseFormula(b.lines);
  const kind = `${table ? "표" : "계산식"}${ok ? "" : " (원문 모양)"}`;
  count[kind] = (count[kind] ?? 0) + 1;
  if (!ok) fails.push(`${b.name} ${b.jo}`);
}
console.log(`상자 ${boxes.length}개`, count);
if (fails.length) console.log("원문 모양으로 보이는 상자:\n  " + fails.join("\n  "));
