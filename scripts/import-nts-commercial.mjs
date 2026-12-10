// 국세청 상업용건물·오피스텔 기준시가 파일(공공데이터포털 "국세청_상업용건물 오피스텔 기준시가", XLSX)을
// Supabase 표 realty_commercial_prices 에 넣는다 (supabase/migrations/0005_realty_commercial.sql 먼저 실행).
//
// 사용: node --env-file=.env.local scripts/import-nts-commercial.mjs <파일.xlsx> [<파일2.xlsx> ...]
// 필요한 환경변수: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY(서버 전용 키, 커밋 금지)
//
// 파일 항목(공공데이터포털 안내): 상가건물번호, 상가종류코드, 고시일자, 법정동코드, 특수지코드, 번지,
// 상가건물블록주소, 상가건물동주소, 상가건물층구분코드, 상가건물층주소, 상가건물호주소, 고시가격, 전용면적, 공유면적.
// 머리글 이름으로 열을 찾으므로 열 순서가 바뀌어도 된다. 번지·특수지코드 형식은 첫 실행 때 --dry 로 확인한다.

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
  noticeDate: ["고시일자"],
  ldCode: ["법정동코드"],
  special: ["특수지코드"],
  lot: ["번지"],
  block: ["상가건물블록주소"],
  dong: ["상가건물동주소"],
  floor: ["상가건물층주소"],
  ho: ["상가건물호주소"],
  price: ["고시가격"],
  privateArea: ["전용면적"],
  sharedArea: ["공유면적"],
};

const text = (v) => {
  if (v === null || v === undefined) return "";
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

/** 번지 "123-4", "0123-0004", "01230004", "123" → [본번, 부번] */
function lotParts(raw) {
  const s = text(raw).replace(/\s+/g, "").replace(/번지$/, "");
  let m = s.match(/^(\d{1,4})-(\d{1,4})$/);
  if (m) return [Number(m[1]), Number(m[2])];
  m = s.match(/^(\d{4})(\d{4})$/);
  if (m) return [Number(m[1]), Number(m[2])];
  m = s.match(/^(\d{1,4})$/);
  if (m) return [Number(m[1]), 0];
  return null;
}

/** 특수지코드: 1(일반)·2(산) 그대로, 0·빈칸은 일반으로 본다. 그 밖의 값은 건너뛴다. */
function specialDigit(raw) {
  const s = text(raw);
  if (s === "" || s === "0" || s === "1") return "1";
  if (s === "2") return "2";
  return null;
}

function notice(raw) {
  const s = text(raw).replace(/[^\d]/g, "");
  return s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
}

const rows = [];
let skipped = 0;
for (const file of files) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  for (const ws of wb.worksheets) {
    let head = null;
    ws.eachRow((row, i) => {
      const vals = row.values.slice(1).map(text);
      if (!head) {
        if (vals.includes("법정동코드") && vals.includes("고시가격")) {
          head = {};
          for (const [k, names] of Object.entries(COLS)) head[k] = vals.findIndex((v) => names.includes(v)) + 1;
        }
        return;
      }
      const get = (k) => (head[k] > 0 ? row.getCell(head[k]).value : null);
      const ld = text(get("ldCode")).replace(/\D/g, "");
      const lot = lotParts(get("lot"));
      const sp = specialDigit(get("special"));
      const date = notice(get("noticeDate"));
      if (ld.length !== 10 || !lot || !sp || !date) {
        skipped++;
        if (skipped <= 5) console.warn(`건너뜀 ${file} ${ws.name} ${i}행:`, vals.slice(0, 8).join(" | "));
        return;
      }
      rows.push({
        pnu: `${ld}${sp}${String(lot[0]).padStart(4, "0")}${String(lot[1]).padStart(4, "0")}`,
        year: Number(date.slice(0, 4)),
        notice_date: date,
        building_no: text(get("buildingNo")),
        block: text(get("block")),
        dong: text(get("dong")),
        floor: text(get("floor")),
        ho: text(get("ho")),
        price_per_m2: num(get("price")),
        private_area: num(get("privateArea")),
        shared_area: num(get("sharedArea")),
      });
    });
    if (!head) console.warn(`${file} ${ws.name}: 머리글(법정동코드·고시가격)을 찾지 못했습니다.`);
  }
}

console.log(`읽음 ${rows.length}건, 건너뜀 ${skipped}건`);
if (dry) {
  console.log(rows.slice(0, 5));
  process.exit(0);
}

const BATCH = 1000;
for (let i = 0; i < rows.length; i += BATCH) {
  const res = await fetch(`${URL_}/rest/v1/realty_commercial_prices?on_conflict=pnu,year,building_no,block,dong,floor,ho`, {
    method: "POST",
    headers: {
      apikey: SECRET,
      Authorization: `Bearer ${SECRET}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows.slice(i, i + BATCH)),
  });
  if (!res.ok) {
    console.error(`저장 실패 ${i}~: ${res.status} ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  process.stdout.write(`\r저장 ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
}
console.log("\n완료");
