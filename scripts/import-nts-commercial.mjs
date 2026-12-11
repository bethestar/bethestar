// 국세청 상업용건물·오피스텔 기준시가 파일(공공데이터포털 "국세청_상업용건물 오피스텔 기준시가", 2005년~)을
// Supabase 표 realty_commercial_lots 에 넣는다 (supabase/migrations/0006_realty_commercial_lots.sql 먼저 실행).
//
// 두 단계로 돈다. 필지마다 전 연도를 한 줄에 묶어 넣기 때문에, 모든 연도 파일을 먼저 나눠 둔 뒤 넣는다.
//
//   1) 나누기: node import-nts-commercial.mjs split --out <작업폴더> <파일…>
//      파일(xlsx·csv)을 읽어 시군구(법정동코드 앞 5자리)별 작업 파일에 한 줄씩 적는다. --dry 면 적지 않고 집계만 낸다.
//      한 해가 여러 파일로 나뉜 연도도 모두 넣는다. 같은 해 정정판이 따로 있으면 정정판 하나만 넣는다.
//   2) 넣기:   node --env-file=<키 파일> import-nts-commercial.mjs load --dir <작업폴더> [--dry]
//      작업 파일을 필지별로 묶어 gzip 한 뒤 저장한다. --dry 면 저장하지 않고 압축 크기만 낸다.
//      필요한 환경변수: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY(서버 전용 키, 커밋 금지)
//
// 파일 형식(2005~2026년 파일 실물 확인):
// - 머리글 15칸: 상가건물번호, 상가종류코드(옛 이름 건물구분), 고시일자, 법정동코드, 특수지코드, 번지, 호(부번),
//   상가건물블록주소(건물명), 상가건물동주소, 건물층구분코드, 상가건물층주소, 상가건물호주소, 고시가격, 전용면적(옛 이름 전유면적),
//   공유면적(옛 이름 공용면적). "고시가격(원)", "전용면적(㎡)"처럼 단위가 붙은 해가 있어 괄호는 떼고 맞춘다.
// - 특수지코드: 2019년까지 숫자(0 일반, 1 산, 2 이상 가·확정예정 등), 2020년부터 글자(일반지번, 산, 가,확정예정지번).
//   가·확정예정지번 등은 필지고유번호를 만들 수 없어 건너뛴다.
// - 건물층구분코드: 2019년까지 숫자(1 지하, 4 지상, 5 옥탑), 2020년부터 글자(지하층, 지상층 …). 층은 "지하1", "옥탑1"처럼 적는다.
// - 번지·호는 0을 채운 해("0080")와 안 채운 해("80")가 있다. 영문이 섞인 번지("0CB1")는 건너뛴다.
// - csv 는 CP949(EUC-KR) 이고, 모든 칸에 따옴표가 있는 해도 있다.
// - 상가건물번호는 해마다 다시 매겨질 수 있어, 연도를 잇는 열쇠로 쓰지 않는다(필지 + 동·층·호로 잇는다).
//
// 키 값은 출력하지 않는다. 오류 때는 응답 상태와 본문 앞부분만 적는다.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import readline from "node:readline";

const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (name) => argv.includes(name);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const positional = argv.slice(1).filter((a, i, all) => !a.startsWith("--") && !(i > 0 && ["--out", "--dir", "--encoding"].includes(all[i - 1])));
const dry = flag("--dry");

function usage() {
  console.error(
    "사용:\n  node import-nts-commercial.mjs split --out <작업폴더> [--dry] [--encoding euc-kr|utf-8] <파일.xlsx|csv> ...\n" +
      "  node --env-file=<키 파일> import-nts-commercial.mjs load --dir <작업폴더> [--dry]",
  );
  process.exit(1);
}

// ───────────────────────── 공통 ─────────────────────────

const text = (v) => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object" && "richText" in v) return v.richText.map((t) => t.text).join("").trim();
  if (typeof v === "object" && "text" in v) return String(v.text).trim();
  if (typeof v === "object" && "result" in v) return String(v.result).trim();
  return String(v).trim();
};
const num = (v) => {
  const s = text(v).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
/** 작업 파일 한 칸: 탭·줄바꿈은 공백으로 */
const cell = (s) => String(s ?? "").replace(/[\t\r\n]+/g, " ");

// ───────────────────────── 1) 나누기 ─────────────────────────

const COLS = {
  ldCode: ["법정동코드"],
  special: ["특수지코드"],
  lot: ["번지"],
  sub: ["호"],
  noticeDate: ["고시일자"],
  name: ["상가건물블록주소"],
  dong: ["상가건물동주소"],
  floorKind: ["건물층구분코드", "상가건물층구분코드", "층구분코드"],
  floor: ["상가건물층주소"],
  ho: ["상가건물호주소"],
  price: ["고시가격"],
  privateArea: ["전용면적", "전유면적"],
  sharedArea: ["공유면적", "공용면적"],
};
const REQUIRED = Object.keys(COLS);
/** 머리글 맞추기: 공백·괄호(단위) 떼기, 끝의 ㎡·m2 떼기 */
const normHead = (h) => text(h).replace(/\s+/g, "").replace(/\(.*?\)/g, "").replace(/(㎡|m2|M2)$/, "");

function findHead(vals) {
  const heads = vals.map(normHead);
  if (!heads.includes("법정동코드") || !heads.includes("고시가격")) return null;
  const idx = {};
  for (const [k, names] of Object.entries(COLS)) idx[k] = heads.findIndex((h) => names.includes(h));
  const missing = REQUIRED.filter((k) => idx[k] < 0);
  if (missing.length) throw new Error(`머리글에 없는 칸: ${missing.map((k) => COLS[k][0]).join(", ")} / 실제 머리글: ${heads.join(", ")}`);
  return idx;
}

/** 특수지코드 → 필지고유번호 11번째 자리(일반 1, 산 2). 그 밖은 null(건너뜀). */
function specialDigit(raw) {
  const s = text(raw);
  if (s === "" || s === "0" || s === "일반지번" || s === "일반") return "1";
  if (s === "1" || s === "산") return "2";
  return null;
}

/** 건물층구분코드 + 층 → "지하1" · "옥탑1" · "3" */
function floorLabel(kindRaw, floorRaw) {
  const k = text(kindRaw);
  const f = text(floorRaw);
  if (f === "") return f;
  if (/^(지하|B|옥탑)/i.test(f)) return f;
  if (k === "1" || k.startsWith("지하")) return `지하${f}`;
  if (k === "5" || k.startsWith("옥탑")) return `옥탑${f}`;
  return f;
}

function lotParts(rawLot, rawSub) {
  const s = text(rawLot).replace(/\s+/g, "").replace(/번지$/, "");
  const sub = text(rawSub).replace(/\s+/g, "");
  if (!/^\d{1,4}$/.test(s)) return null;
  if (sub === "") return [Number(s), 0];
  if (!/^\d{1,4}$/.test(sub)) return null;
  return [Number(s), Number(sub)];
}

/** 고시일자 → YYYY-MM-DD. 문자 "20260101"·"2026-01-01", 날짜 값, 엑셀 날짜 일련번호를 받는다. */
function noticeDate(raw) {
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  if (typeof raw === "number" && raw > 20000 && raw < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + raw * 86400000).toISOString().slice(0, 10);
  }
  const s = text(raw).replace(/[^\d]/g, "");
  return s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
}

/** csv 한 줄 → 칸 (따옴표 안의 쉼표·"" 처리) */
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

function detectEncoding(file) {
  if (opt("--encoding")) return opt("--encoding");
  const fd = fs.openSync(file, "r");
  const buf = Buffer.alloc(65536);
  const n = fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  if (n >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return "utf-8";
  try {
    // 끝에서 잘린 글자는 빼고 본다
    new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, Math.max(0, n - 4)));
    return "utf-8";
  } catch {
    return "euc-kr";
  }
}

/** 파일의 줄을 [칸 값…] 배열로 차례로 낸다(시트가 바뀌면 { sheet } 를 낸다). */
async function* readRows(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".xlsx") {
    const ExcelJS = (await import("exceljs")).default;
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(file, { sharedStrings: "cache", worksheets: "emit", hyperlinks: "ignore", styles: "ignore" });
    let n = 0;
    for await (const ws of reader) {
      yield { sheet: ++n };
      for await (const row of ws) yield (row.values ?? []).slice(1);
    }
    return;
  }
  if (ext === ".csv" || ext === ".txt") {
    const enc = detectEncoding(file);
    const dec = new TextDecoder(enc);
    yield { sheet: 1, encoding: enc };
    let rest = "";
    for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
      rest += dec.decode(chunk, { stream: true });
      const lines = rest.split(/\r?\n/);
      rest = lines.pop() ?? "";
      for (const l of lines) if (l !== "") yield parseCsvLine(l.replace(/^﻿/, ""));
    }
    rest += dec.decode();
    if (rest.trim() !== "") yield parseCsvLine(rest);
    return;
  }
  throw new Error(`xlsx·csv 만 읽습니다: ${file}`);
}

async function split() {
  const out = opt("--out");
  const files = positional;
  if (!files.length || (!dry && !out)) usage();
  if (!dry) {
    fs.mkdirSync(out, { recursive: true });
    if (fs.readdirSync(out).some((f) => f.endsWith(".tsv"))) {
      console.error(`${out} 에 작업 파일이 이미 있습니다. 빈 폴더를 쓰세요(같은 줄이 두 번 들어가지 않게).`);
      process.exit(1);
    }
  }
  const streams = new Map();
  const write = (sgg, line) => {
    let w = streams.get(sgg);
    if (!w) {
      w = fs.createWriteStream(path.join(out, `${sgg}.tsv`), { flags: "a" });
      streams.set(sgg, w);
    }
    return w.write(line) ? null : new Promise((r) => w.once("drain", r));
  };

  for (const file of files) {
    const t0 = Date.now();
    const st = { read: 0, skipped: new Map(), special: new Map(), floorKind: new Map(), years: new Map(), sheets: 0, encoding: "", heads: "" };
    const bump = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
    let head = null;
    for await (const vals of readRows(file)) {
      if (!Array.isArray(vals)) {
        st.sheets = vals.sheet;
        if (vals.encoding) st.encoding = vals.encoding;
        head = null;
        continue;
      }
      if (!head) {
        head = findHead(vals);
        if (head && !st.heads) st.heads = vals.map(normHead).join(",");
        continue;
      }
      const get = (k) => vals[head[k]];
      bump(st.special, text(get("special")));
      bump(st.floorKind, text(get("floorKind")));
      const ld = text(get("ldCode")).replace(/\D/g, "");
      const sp = specialDigit(get("special"));
      const lot = lotParts(get("lot"), get("sub"));
      const date = noticeDate(get("noticeDate"));
      const why = ld.length !== 10 ? "법정동코드" : !sp ? `특수지코드 ${text(get("special"))}` : !lot ? "번지" : !date ? "고시일자" : null;
      if (why) {
        bump(st.skipped, why);
        continue;
      }
      st.read++;
      const year = date.slice(0, 4);
      bump(st.years, `${year}(${date})`);
      if (dry) continue;
      const pnu = `${ld}${sp}${String(lot[0]).padStart(4, "0")}${String(lot[1]).padStart(4, "0")}`;
      const line =
        [year, pnu, date, cell(text(get("name"))), cell(text(get("dong"))), cell(floorLabel(get("floorKind"), get("floor"))), cell(text(get("ho"))), num(get("price")) ?? "", num(get("privateArea")) ?? "", num(get("sharedArea")) ?? ""].join("\t") + "\n";
      const wait = write(ld.slice(0, 5), line);
      if (wait) await wait;
    }
    if (!st.heads) throw new Error(`${file}: 머리글(법정동코드·고시가격)을 찾지 못했습니다.`);
    // 특수지코드가 숫자인 해에 0(일반)이 가장 많지 않으면 코드 뜻이 다른 것이니 멈춘다
    const numeric = [...st.special.keys()].filter((k) => /^\d+$/.test(k));
    if (numeric.length) {
      const top = [...st.special.entries()].sort((a, b) => b[1] - a[1])[0][0];
      if (top !== "0") throw new Error(`${file}: 숫자 특수지코드에서 가장 많은 값이 0(일반)이 아니라 ${top} 입니다. 코드 뜻을 확인하세요.`);
    }
    const fmt = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k || "(빈칸)"} ${v}`).join(", ");
    console.log(
      [
        `■ ${path.basename(file)} (${((Date.now() - t0) / 1000).toFixed(0)}초, 시트 ${st.sheets}${st.encoding ? `, ${st.encoding}` : ""})`,
        `  머리글: ${st.heads}`,
        `  읽음 ${st.read}줄 / 연도: ${fmt(st.years)}`,
        `  건너뜀: ${fmt(st.skipped) || "없음"}`,
        `  특수지코드: ${fmt(st.special)}`,
        `  건물층구분코드: ${fmt(st.floorKind)}`,
      ].join("\n"),
    );
  }
  await Promise.all([...streams.values()].map((w) => new Promise((r) => w.end(r))));
  if (!dry) console.log(`작업 파일 ${streams.size}개 → ${out}`);
}

// ───────────────────────── 2) 넣기 ─────────────────────────

/** 작업 파일 하나(시군구) → 필지별 묶음 */
async function buildLots(file, stat) {
  const lots = new Map();
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    const [year, pnu, date, name, dong, floor, ho, price, priv, shared] = line.split("\t");
    let lot = lots.get(pnu);
    if (!lot) {
      lot = { keys: new Map(), years: new Map() };
      lots.set(pnu, lot);
    }
    const key = `${dong}\t${floor}\t${ho}`;
    let i = lot.keys.get(key);
    if (i === undefined) {
      i = lot.keys.size;
      lot.keys.set(key, i);
    }
    let y = lot.years.get(year);
    if (!y) {
      y = { d: date, names: new Map(), rows: new Map() };
      lot.years.set(year, y);
    }
    if (y.rows.has(i)) stat.dup++;
    let ni = y.names.get(name);
    if (ni === undefined) {
      ni = y.names.size;
      y.names.set(name, ni);
    }
    const n = (s) => (s === "" ? null : Number(s));
    y.rows.set(i, [n(price), n(priv), n(shared), ni]);
    stat.lines++;
  }
  return lots;
}

function encodeLot(lot) {
  const u = [...lot.keys.keys()].map((k) => k.split("\t"));
  const y = {};
  const years = [...lot.years.keys()].sort();
  for (const yr of years) {
    const src = lot.years.get(yr);
    const p = new Array(u.length).fill(null);
    const a = new Array(u.length).fill(null);
    const s = new Array(u.length).fill(null);
    const b = new Array(u.length).fill(null);
    for (const [i, [price, priv, shared, ni]] of src.rows) {
      p[i] = price;
      a[i] = priv;
      s[i] = shared;
      b[i] = ni;
    }
    const entry = { d: src.d, n: [...src.names.keys()], p, a, s };
    if (src.names.size > 1) entry.b = b;
    y[yr] = entry;
  }
  return { years: years.map(Number), gz: zlib.gzipSync(JSON.stringify({ v: 1, u, y }), { level: 9 }) };
}

async function load() {
  const dir = opt("--dir");
  if (!dir) usage();
  const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const SECRET = (process.env.SUPABASE_SECRET_KEY ?? "").replace(/\s+/g, "");
  if (!dry && (!URL_ || !SECRET)) {
    console.error("NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY 가 필요합니다(--env-file 로 키 파일을 주세요).");
    process.exit(1);
  }
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".tsv")).sort();
  const stat = { lines: 0, dup: 0, lots: 0, bytes: 0, maxBytes: 0, maxPnu: "", years: new Map() };
  const t0 = Date.now();

  let batch = [];
  let batchBytes = 0;
  const send = async () => {
    if (!batch.length) return;
    if (!dry) {
      for (let attempt = 1; ; attempt++) {
        const res = await fetch(`${URL_}/rest/v1/realty_commercial_lots?on_conflict=pnu`, {
          method: "POST",
          headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify(batch),
        });
        if (res.ok) break;
        const body = (await res.text()).slice(0, 300);
        if (attempt >= 3 || res.status < 500) {
          console.error(`\n저장 실패: ${res.status} ${body}`);
          process.exit(1);
        }
        await new Promise((r) => setTimeout(r, 3000 * attempt));
      }
    }
    batch = [];
    batchBytes = 0;
  };

  for (const f of files) {
    const lots = await buildLots(path.join(dir, f), stat);
    for (const [pnu, lot] of lots) {
      const { years, gz } = encodeLot(lot);
      stat.lots++;
      stat.bytes += gz.length;
      if (gz.length > stat.maxBytes) {
        stat.maxBytes = gz.length;
        stat.maxPnu = pnu;
      }
      for (const yr of years) stat.years.set(yr, (stat.years.get(yr) ?? 0) + 1);
      batch.push({ pnu, years, data: `\\x${gz.toString("hex")}`, updated_at: new Date().toISOString() });
      batchBytes += gz.length;
      if (batch.length >= 300 || batchBytes >= 1_000_000) await send();
    }
    await send();
    process.stdout.write(`\r${f} 까지: 필지 ${stat.lots}, 압축 ${(stat.bytes / 1048576).toFixed(1)}MB`);
  }
  await send();
  console.log(
    [
      "",
      `${dry ? "(저장 안 함) " : ""}필지 ${stat.lots}곳, 줄 ${stat.lines}, 같은 해·같은 동·층·호 중복 ${stat.dup}줄(뒤 줄로 덮음)`,
      `압축 합계 ${(stat.bytes / 1048576).toFixed(1)}MB, 가장 큰 필지 ${stat.maxPnu} ${(stat.maxBytes / 1024).toFixed(0)}KB, ${((Date.now() - t0) / 1000).toFixed(0)}초`,
      `연도별 필지 수: ${[...stat.years.entries()].sort((a, b) => a[0] - b[0]).map(([y, n]) => `${y} ${n}`).join(", ")}`,
    ].join("\n"),
  );
}

if (cmd === "split") await split();
else if (cmd === "load") await load();
else usage();
