// 국세청 상업용건물·오피스텔 기준시가 파일(공공데이터포털 "국세청_상업용건물 오피스텔 기준시가", XLSX)을
// Supabase 표 realty_commercial_prices 에 넣는다 (supabase/migrations/0005_realty_commercial.sql 먼저 실행).
//
// 사용: node --env-file=.env.local scripts/import-nts-commercial.mjs <파일.xlsx> [<파일2.xlsx> ...]
// 필요한 환경변수: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY(서버 전용 키, 커밋 금지)
//
// 파일 항목(2026년 파일 실물 확인): 상가건물번호, 상가종류코드, 고시일자, 법정동코드, 특수지코드, 번지, 호,
// 상가건물블록주소, 상가건물동주소, 건물층구분코드, 상가건물층주소, 상가건물호주소, 고시가격, 전용면적, 공유면적.
// - 번지(본번)·호(부번)는 4자리 문자열("0431", "0005"), 특수지코드는 글자("일반지번", "산", "가,확정예정지번").
// - 가·확정예정지번은 필지고유번호를 만들 수 없어 건너뛴다(건수는 끝에 적는다).
// - 지하층은 건물층구분코드로만 구별되므로 층을 "지하1"처럼 적는다.
// 머리글 이름으로 열을 찾으므로 열 순서가 바뀌어도 된다. 파일이 커서(2026년 약 249만 줄) 한 줄씩 흘려 읽는다.
// 메모리가 모자라면 node --max-old-space-size=4096 을 붙인다.

import ExcelJS from "exceljs";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const files = args.filter((a) => !a.startsWith("--"));
if (!files.length) {
  console.error("사용: node --env-file=.env.local scripts/import-nts-commercial.mjs [--dry] <파일.xlsx> ...");
  process.exit(1);
}

const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const SECRET = (process.env.SUPABASE_SECRET_KEY ?? "").replace(/\s+/g, "");
if (!dry && (!URL_ || !SECRET)) {
  console.error("NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY 가 필요합니다(.env.local).");
  process.exit(1);
}

const COLS = {
  buildingNo: ["상가건물번호"],
  kind: ["상가종류코드"],
  noticeDate: ["고시일자"],
  ldCode: ["법정동코드"],
  special: ["특수지코드"],
  lot: ["번지"],
  sub: ["호"],
  name: ["상가건물블록주소"],
  dong: ["상가건물동주소"],
  floorKind: ["건물층구분코드", "상가건물층구분코드"],
  floor: ["상가건물층주소"],
  ho: ["상가건물호주소"],
  price: ["고시가격"],
  privateArea: ["전용면적"],
  sharedArea: ["공유면적"],
};

const text = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && "richText" in v) return v.richText.map((t) => t.text).join("").trim();
  if (typeof v === "object" && "text" in v) return String(v.text).trim();
  if (typeof v === "object" && "result" in v) return String(v.result).trim();
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
};
const num = (v) => {
  const s = text(v).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/** 번지 칸(+부번 칸) → [본번, 부번]. 부번 칸이 없는 옛 형식 "123-4", "01230004", "123"도 받는다. */
function lotParts(rawLot, rawSub) {
  const s = text(rawLot).replace(/\s+/g, "").replace(/번지$/, "");
  const sub = text(rawSub).replace(/\s+/g, "");
  if (/^\d{1,4}$/.test(s) && /^\d{1,4}$/.test(sub)) return [Number(s), Number(sub)];
  let m = s.match(/^(\d{1,4})-(\d{1,4})$/);
  if (m) return [Number(m[1]), Number(m[2])];
  m = s.match(/^(\d{4})(\d{4})$/);
  if (m) return [Number(m[1]), Number(m[2])];
  m = s.match(/^(\d{1,4})$/);
  if (m && sub === "") return [Number(m[1]), 0];
  return null;
}

/** 특수지코드 → 필지고유번호 11번째 자리. 일반지번 1, 산 2. 가·확정예정지번 등은 null(건너뜀). */
function specialDigit(raw) {
  const s = text(raw);
  if (s === "" || s === "0" || s === "1" || s === "일반지번" || s === "일반") return "1";
  if (s === "2" || s === "산") return "2";
  return null;
}

function notice(raw) {
  const s = text(raw).replace(/[^\d]/g, "");
  return s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
}

/** 건물(필지·연도·상가건물번호)별로 묶는다. 값은 { pnu, year, notice_date, building_no, name, units: Map } */
const buildings = new Map();
let read = 0;
let skipped = 0;
let dup = 0;
const skipKinds = new Map();

for (const file of files) {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(file, { sharedStrings: "cache", worksheets: "emit", hyperlinks: "ignore", styles: "ignore" });
  let sheetNo = 0;
  for await (const ws of reader) {
    sheetNo++;
    let head = null;
    for await (const row of ws) {
      const vals = (row.values ?? []).slice(1).map(text);
      if (!head) {
        if (vals.includes("법정동코드") && vals.includes("고시가격")) {
          head = {};
          for (const [k, names] of Object.entries(COLS)) head[k] = vals.findIndex((v) => names.includes(v)) + 1;
        }
        continue;
      }
      const get = (k) => (head[k] > 0 ? row.getCell(head[k]).value : null);
      const ld = text(get("ldCode")).replace(/\D/g, "");
      const lot = lotParts(get("lot"), get("sub"));
      const sp = specialDigit(get("special"));
      const date = notice(get("noticeDate"));
      if (ld.length !== 10 || !lot || !sp || !date) {
        skipped++;
        const why = !sp ? `특수지코드 ${text(get("special"))}` : ld.length !== 10 ? "법정동코드" : !lot ? "번지" : "고시일자";
        skipKinds.set(why, (skipKinds.get(why) ?? 0) + 1);
        if (skipped <= 5) console.warn(`건너뜀 ${file} 시트${sheetNo} ${row.number}행:`, vals.slice(0, 8).join(" | "));
        continue;
      }
      read++;
      const pnu = `${ld}${sp}${String(lot[0]).padStart(4, "0")}${String(lot[1]).padStart(4, "0")}`;
      const year = Number(date.slice(0, 4));
      const buildingNo = text(get("buildingNo"));
      const key = `${pnu}|${year}|${buildingNo}`;
      let b = buildings.get(key);
      if (!b) {
        b = { pnu, year, notice_date: date, building_no: buildingNo, name: text(get("name")), units: new Map() };
        buildings.set(key, b);
      }
      const fl = text(get("floor"));
      const floor = text(get("floorKind")).startsWith("지하") && fl !== "" && !/^(지하|B)/i.test(fl) ? `지하${fl}` : fl;
      const dong = text(get("dong"));
      const ho = text(get("ho"));
      const ukey = `${dong}\t${floor}\t${ho}`;
      if (b.units.has(ukey)) dup++;
      b.units.set(ukey, [dong, floor, ho, num(get("price")), num(get("privateArea")), num(get("sharedArea")), text(get("kind"))]);
      if (read % 200000 === 0) process.stdout.write(`\r읽는 중 ${read}줄`);
    }
    if (!head) console.warn(`${file} 시트${sheetNo}: 머리글(법정동코드·고시가격)을 찾지 못했습니다.`);
  }
}

console.log(`\n읽음 ${read}줄 (건물 ${buildings.size}곳), 건너뜀 ${skipped}줄, 같은 동·층·호 중복 ${dup}줄(뒤 줄로 덮음)`);
for (const [why, n] of skipKinds) console.log(`  건너뜀 사유 ${why}: ${n}줄`);

const out = (b) => ({ ...b, units: [...b.units.values()] });
if (dry) {
  let i = 0;
  for (const b of buildings.values()) {
    const o = out(b);
    console.log(JSON.stringify({ ...o, units: o.units.slice(0, 3), unitCount: o.units.length }));
    if (++i >= 3) break;
  }
  process.exit(0);
}

/** 한 번에 보내는 양: 건물 500곳 또는 호 20,000개 */
async function send(batch) {
  const res = await fetch(`${URL_}/rest/v1/realty_commercial_prices?on_conflict=pnu,year,building_no`, {
    method: "POST",
    headers: {
      apikey: SECRET,
      Authorization: `Bearer ${SECRET}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(batch),
  });
  if (!res.ok) {
    // 응답 본문만 적는다(키는 적지 않는다)
    console.error(`\n저장 실패: ${res.status} ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
}

let batch = [];
let units = 0;
let done = 0;
for (const b of buildings.values()) {
  const o = out(b);
  batch.push(o);
  units += o.units.length;
  if (batch.length >= 500 || units >= 20000) {
    await send(batch);
    done += batch.length;
    batch = [];
    units = 0;
    process.stdout.write(`\r저장 ${done}/${buildings.size}`);
  }
}
if (batch.length) {
  await send(batch);
  done += batch.length;
}
console.log(`\r저장 ${done}/${buildings.size}\n완료`);
