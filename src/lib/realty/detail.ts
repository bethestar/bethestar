import { withUnit } from "./unitName";
import { APT_ADJUSTMENTS } from "./aptNotice";
import type { AptPrice, AttachedLot, BuildingInfo, BuildingRecap, DataSource } from "./types";
import { lotLabel } from "./pnu";
import { getAptDongs, getAptPrices, getAptUnits, findLotsByName, getHousePrices, getLandLedger, getLandPrices } from "./vworld";
import { getBuildingData, getCommercialPrices } from "./remote";
import { todayKst } from "./regions";

/** 상세 화면 종류 */
export const KINDS = ["land", "apt", "house", "commercial"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  land: "토지정보",
  apt: "공동주택가격",
  house: "개별주택가격",
  commercial: "상업용건물 기준시가",
};

export const KIND_SOURCE: Record<Kind, string> = {
  land: "국토교통부 개별공시지가·토지대장 (브이월드)",
  apt: "국토교통부 공동주택가격 (브이월드)",
  house: "국토교통부 개별주택가격 (브이월드)",
  commercial: "국세청 상업용건물·오피스텔 기준시가 (공공데이터포털 파일)",
};

export interface Column {
  key: string;
  label: string;
  /** int: 천 단위 쉼표, area: 소수 둘째 자리까지 */
  fmt?: "int" | "area";
}

export type Cell = string | number | null;

export interface Unit {
  dong: string;
  floor: string;
  ho: string;
  area: number | null;
}

export interface UnitSel {
  dong?: string;
  floor?: string;
  ho?: string;
}

export interface Detail {
  kind: Kind;
  pnu: string;
  /** 지번 주소 (법정동 이름을 못 얻으면 번지만) */
  address: string;
  ldName: string;
  /** 표 위에 보일 부제 (단지 이름·동·호 등) */
  subtitle: string;
  columns: Column[];
  /** 연도 범위를 적용한 줄 (최근 연도가 위) */
  rows: Record<string, Cell>[];
  /** 고시된 전체 연도 (범위 고르기용, 최근 연도가 위) */
  years: number[];
  /** 공동주택·상업용: 동·호 목록. 세대를 아직 안 골랐으면 rows 는 비어 있다. */
  units: Unit[];
  /** 동 이름 목록. 값이 있으면 units 에는 고른 동(curDong)의 세대만 들어 있다. */
  dongs: string[];
  curDong: string;
  needUnit: boolean;
  /** 부수토지(건축물대장 부속지번). 토지 화면에는 없다. */
  lots: AttachedLot[];
  lotsMessage: string;
  /** 건물 정보(건축물대장 표제부). 토지 화면에는 없다. */
  buildings: BuildingInfo[];
  buildingsMessage: string;
  /** 건축물대장(표제부) 조회 자체가 실패했다. 이때 빈 목록은 "건물 없음"이 아니다 */
  buildingsFailed: boolean;
  /** 총괄표제부(여러 동 단지 전체). 없으면 null */
  recap: BuildingRecap | null;
  source: DataSource;
  message: string;
  /** 표 아래 덧붙일 말 */
  notes: string[];
}

const LAND_COLS: Column[] = [
  { key: "year", label: "기준연도" },
  { key: "noticeDate", label: "공시일자" },
  { key: "pricePerM2", label: "개별공시지가(원/㎡)", fmt: "int" },
  { key: "area", label: "면적(㎡)", fmt: "area" },
  { key: "landTotal", label: "공시지가 총액(원)", fmt: "int" },
  { key: "category", label: "지목" },
];

/**
 * 토지 기준시가는 개별공시지가(「소득세법」 제99조 제1항 제1호 가목)이고 개별공시지가는 ㎡당 가격이므로,
 * 총액 = 개별공시지가 × 면적. 면적은 현재 토지대장 면적이라 과거 연도에 분할·합병이 있었으면 그해 실제 면적과 다를 수 있다.
 * 원 미만은 반올림한다(상업용 총 기준시가와 같은 처리).
 */
export function landTotal(pricePerM2: number | null, area: number | null): number | null {
  if (pricePerM2 === null || area === null) return null;
  return Math.round(pricePerM2 * area);
}
const APT_COLS: Column[] = [
  { key: "year", label: "기준연도" },
  { key: "noticeDate", label: "공시일자" },
  { key: "complex", label: "단지명" },
  { key: "dong", label: "동" },
  { key: "ho", label: "호" },
  { key: "area", label: "전용면적(㎡)", fmt: "area" },
  { key: "price", label: "공동주택가격(원)", fmt: "int" },
];
const HOUSE_COLS: Column[] = [
  { key: "year", label: "기준연도" },
  { key: "price", label: "개별주택가격(원)", fmt: "int" },
  { key: "landArea", label: "토지대장 면적(㎡)", fmt: "area" },
  { key: "plotArea", label: "산정 대지면적(㎡)", fmt: "area" },
  { key: "buildingArea", label: "건물 연면적(㎡)", fmt: "area" },
  { key: "calcBuildingArea", label: "산정 건물면적(㎡)", fmt: "area" },
];
const COMMERCIAL_COLS: Column[] = [
  { key: "year", label: "기준연도" },
  { key: "noticeDate", label: "시행일" },
  { key: "dong", label: "동" },
  { key: "floor", label: "층" },
  { key: "ho", label: "호" },
  { key: "pricePerM2", label: "기준시가(원/㎡)", fmt: "int" },
  { key: "privateArea", label: "전용면적(㎡)", fmt: "area" },
  { key: "sharedArea", label: "공유면적(㎡)", fmt: "area" },
  { key: "buildingArea", label: "건물면적(전용+공유, ㎡)", fmt: "area" },
  { key: "total", label: "총 기준시가(원)", fmt: "int" },
];

/**
 * 호별 기준시가 = 고시한 단위면적(㎡)당 가액 × 건물면적(전용면적 + 공용면적).
 * 근거: 「2026년 오피스텔 및 상업용 건물에 대한 기준시가 고시」(국세청고시 제2025-38호) 제5조 제1항.
 * 면적은 소수 셋째 자리까지 맞춰 더하고, 금액은 원 단위로 반올림한다(고시에 원 미만 처리 규정은 없다).
 */
export function commercialTotal(pricePerM2: number | null, privateArea: number | null, sharedArea: number | null): { buildingArea: number | null; total: number | null } {
  if (privateArea === null && sharedArea === null) return { buildingArea: null, total: null };
  const buildingArea = Math.round(((privateArea ?? 0) + (sharedArea ?? 0)) * 1000) / 1000;
  return { buildingArea, total: pricePerM2 === null ? null : Math.round(pricePerM2 * buildingArea) };
}

/** 종류별 표 열 (엑셀도 이 정의를 쓴다) */
export const KIND_COLUMNS: Record<Kind, Column[]> = { land: LAND_COLS, apt: APT_COLS, house: HOUSE_COLS, commercial: COMMERCIAL_COLS };

function inRange(year: number, from?: number, to?: number) {
  return (!from || year >= from) && (!to || year <= to);
}

function worst(...s: DataSource[]): DataSource {
  return s.includes("error") ? "error" : s.includes("demo") ? "demo" : "live";
}

/**
 * 브라우저에서 돈다: 가격은 브이월드를 직접 부르고, 건축물대장·상업용 기준시가는 세무인 서버(/api/realty)를 거친다.
 */
/** 상세 화면·엑셀이 함께 쓰는 자료. from·to 를 비우면 고시된 전체 연도. */
type LoadOpt = { from?: number; to?: number; unit?: UnitSel };

export async function loadDetail(kind: Kind, pnu: string, opt: LoadOpt = {}): Promise<Detail> {
  const { from, to } = opt;
  const [ledger, land] = await Promise.all([getLandLedger(pnu), getLandPrices(pnu)]);
  const ldName = ledger.data?.ldName || land.data.ldName;
  const base: Detail = {
    kind,
    pnu,
    // 동 이름을 못 받았으면(브이월드 연결 실패) 번지만 덩그러니 보이지 않게 알린다
    address: ldName ? `${ldName} ${lotLabel(pnu)}` : land.source === "error" || ledger.source === "error" ? `${lotLabel(pnu)} (동 이름을 불러오지 못함)` : lotLabel(pnu),
    ldName,
    subtitle: "",
    columns: [],
    rows: [],
    years: [],
    units: [],
    dongs: [],
    curDong: "",
    needUnit: false,
    lots: [],
    lotsMessage: "",
    buildings: [],
    buildingsMessage: "",
    buildingsFailed: false,
    recap: null,
    source: "live",
    message: "",
    notes: [],
  };

  if (kind === "land") {
    return {
      ...base,
      columns: LAND_COLS,
      years: land.data.years.map((y) => y.year),
      rows: land.data.years
        .filter((y) => inRange(y.year, from, to))
        .map((y) => ({ year: y.year, noticeDate: y.noticeDate, pricePerM2: y.pricePerM2, area: ledger.data?.area ?? null, landTotal: landTotal(y.pricePerM2, ledger.data?.area ?? null), category: ledger.data?.category ?? "" })),
      source: worst(land.source, ledger.source),
      message: land.message || ledger.message || "",
      notes: ["면적·지목은 현재 토지대장 기준입니다. 과거 연도의 면적·지목은 제공되지 않습니다.", "공시지가 총액 = 개별공시지가(원/㎡) × 현재 면적(소득세법 제99조 제1항 제1호 가목), 원 미만 반올림. 분할·합병된 필지는 과거 연도 총액이 실제와 다를 수 있습니다."],
    };
  }

  // 건축물대장(서버 경로)은 가격 자료와 동시에 받는다.
  const buildingData = getBuildingData(pnu, ldName);
  const priced = await loadPriced(kind, pnu, base, opt, buildingData);
  const { lots, buildings, recap } = await buildingData;
  return {
    ...priced,
    lots: lots.data,
    lotsMessage: lots.source === "live" ? "" : (lots.message ?? ""),
    buildings: buildings.data,
    buildingsMessage: buildings.source === "live" ? "" : (buildings.message ?? ""),
    buildingsFailed: buildings.source === "error",
    recap: recap?.data ?? null,
  };
}

/** 주택·상업용 가격 부분 (건물 정보·부수토지는 loadDetail 이 붙인다) */
async function loadPriced(kind: Kind, pnu: string, base: Detail, opt: LoadOpt, buildingData?: ReturnType<typeof getBuildingData>): Promise<Detail> {
  const { from, to, unit = {} } = opt;
  if (kind === "house") {
    const h = await getHousePrices(pnu);
    return {
      ...base,
      columns: HOUSE_COLS,
      years: h.data.map((r) => r.year),
      rows: h.data.filter((r) => inRange(r.year, from, to)).map((r) => ({ ...r })),
      source: h.source,
      message: h.message ?? "",
      // 개별주택가격은 시장·군수·구청장이 결정·공시하고 시·군·구 게시판·홈페이지에 게시한다(시행령 제38조 제2항).
      // 관보처럼 한곳에 모인 공시일 자료가 없어 공시일자 열은 두지 않는다.
      notes: h.data.length
        ? ["개별주택가격은 시·군·구가 공시해 공시일이 한곳에 모여 있지 않아 공시일자를 표시하지 않습니다. 법정 기한은 1월 1일 기준 4월 30일, 6월 1일 기준 9월 30일입니다(「부동산 가격공시에 관한 법률 시행령」 제38조 제1항·제34조)."]
        : [],
    };
  }

  if (kind === "apt") {
    const thisYear = Number(todayKst().slice(0, 4));
    // 큰 단지는 세대 전체(수천 건)를 받지 않고, 동 목록을 먼저 받아 고른 동의 세대만 받는다.
    let dongs = await getAptDongs(pnu);
    let curDong = unit.dong && dongs.includes(unit.dong) ? unit.dong : (dongs[0] ?? "");
    let units = dongs.length ? await getAptUnits(pnu, thisYear, curDong) : await getAptUnits(pnu, thisYear);
    // 동 이름이 가격 자료와 맞지 않으면(그 동의 세대 0건) 세대 전체를 받는 방식으로 돌아간다.
    if (dongs.length && units.source !== "error" && units.data.length === 0) {
      dongs = [];
      curDong = "";
      units = await getAptUnits(pnu, thisYear);
    }
    base.dongs = dongs;
    base.curDong = curDong;
    const list: Unit[] = units.data.map((u) => ({ dong: u.dong, floor: u.floor, ho: u.ho, area: u.area }));
    const picked = unit.ho !== undefined && list.some((u) => u.dong === (unit.dong ?? "") && u.ho === unit.ho);
    if (!picked) return { ...base, columns: APT_COLS, units: list, needUnit: list.length > 0, source: units.source, message: units.message ?? "" };
    const a = await getAptPrices(pnu, { dong: unit.dong || undefined, ho: unit.ho });
    // 동 이름이 없는 단지는 dongNm 없이 호만으로 조회되므로, 동까지 같은 줄만 남긴다
    const own = a.data.filter((r) => r.dong === (unit.dong ?? "") && r.ho === unit.ho);
    const { rows: mine, joined } = await joinOtherLots(pnu, base.ldName, own, unit.dong ?? "", unit.ho ?? "", buildingData);
    const notes = joined.length
      ? [`같은 단지(단지코드 ${mine.find((r) => r.code)?.code})의 같은 동·호가 연도에 따라 다른 지번에 등록돼 있어 이어서 보여 줍니다: ${joinedNote(pnu, mine)}.`]
      : [];
    notes.push(aptNoticeNote(mine));
    return {
      ...base,
      subtitle: [mine[0]?.complex, unit.dong && withUnit(unit.dong, "동"), withUnit(unit.ho ?? "", "호")].filter(Boolean).join(" "),
      columns: APT_COLS,
      units: list,
      years: mine.map((r) => r.year),
      rows: mine.filter((r) => inRange(r.year, from, to)).map((r) => ({ year: r.year, noticeDate: r.noticeDate ?? "", complex: r.complex, dong: r.dong, ho: r.ho, area: r.area, price: r.price })),
      source: worst(units.source, a.source),
      message: a.message ?? "",
      notes,
    };
  }

  // commercial
  const units = await getCommercialPrices(pnu, { latestOnly: true });
  const list: Unit[] = units.data.map((u) => ({ dong: u.dong, floor: u.floor, ho: u.ho, area: u.privateArea }));
  const picked = unit.ho !== undefined && list.some((u) => u.dong === (unit.dong ?? "") && u.floor === (unit.floor ?? "") && u.ho === unit.ho);
  const notes = [
    "기준시가는 ㎡당 가격입니다. 국세청이 고시한 건물(오피스텔, 일정 규모 이상 상업용 건물)만 값이 있습니다.",
    "총 기준시가 = ㎡당 기준시가 × 건물면적(전용면적 + 공유면적)입니다(국세청고시 제2025-38호 제5조 제1항). 원 미만은 반올림했습니다.",
    // 시행일은 국세청 파일의 고시일자 칸 값(해마다 그해 1월 1일). 실제 고시는 전년 12월 말(관보 확인)이고,
    // 고시 부칙이 "1월 1일 이후 최초로 상속개시·증여·양도하는 분부터 적용"으로 정한다(제2025-38호·제2024-39호 부칙 제2조).
    // 재산정 고시(제2026-5호, 2026.2.27.)도 "2026년 1월 1일 이후 상속·증여·양도분부터 적용"이라 1월 1일 경계는 같다.
    "시행일은 그해 1월 1일입니다. 국세청 고시 부칙에 따라 1월 1일 이후 상속·증여·양도분부터 적용됩니다(실제 고시는 전년 12월 말).",
  ];
  if (!picked) return { ...base, columns: COMMERCIAL_COLS, units: list, needUnit: list.length > 0, source: units.source, message: units.message ?? "", notes };
  const c = await getCommercialPrices(pnu, { dong: unit.dong ?? "", floor: unit.floor ?? "", ho: unit.ho });
  return {
    ...base,
    subtitle: [unit.dong && withUnit(unit.dong, "동"), unit.floor && `${unit.floor}층`, withUnit(unit.ho ?? "", "호")].filter(Boolean).join(" "),
    columns: COMMERCIAL_COLS,
    units: list,
    years: c.data.map((r) => r.year),
    rows: c.data
      .filter((r) => inRange(r.year, from, to))
      .map((r) => ({ year: r.year, noticeDate: r.noticeDate, dong: r.dong ? withUnit(r.dong, "동") : "", floor: r.floor, ho: r.ho ? withUnit(r.ho, "호") : "", pricePerM2: r.pricePerM2, privateArea: r.privateArea, sharedArea: r.sharedArea, ...commercialTotal(r.pricePerM2, r.privateArea, r.sharedArea) })),
    source: worst(units.source, c.source),
    message: c.message ?? "",
    notes,
  };
}

/**
 * 같은 단지가 해마다 다른 지번으로 공시된 경우(실측: 부산 동래구 안락동 안락경동리인 — 2016~2025년은 1258,
 * 2026년은 1259) 고른 지번에 없는 연도를 다른 지번에서 찾아 잇는다. 후보 지번은 건축물대장 부속지번과
 * 단지 이름 주소 검색 결과이고, 브이월드 단지코드(aphusCode)가 같은 줄만 쓴다. 고른 지번에 있는 연도는 그대로 둔다.
 */
async function joinOtherLots(
  pnu: string,
  ldName: string,
  own: AptPrice[],
  dong: string,
  ho: string,
  buildingData?: ReturnType<typeof getBuildingData>,
): Promise<{ rows: AptPrice[]; joined: string[] }> {
  const code = own.find((r) => r.code)?.code;
  if (!code) return { rows: own, joined: [] };
  const cands = new Set<string>();
  if (buildingData) (await buildingData).lots.data.forEach((l) => cands.add(l.pnu));
  const dongName = ldName.split(" ").pop() ?? "";
  const complex = (own[0]?.complex ?? "").replace(/\s+/g, "");
  if (dongName && complex) (await findLotsByName(`${dongName} ${complex}`)).forEach((p) => cands.add(p));
  cands.delete(pnu);
  // 같은 시군구 안의 지번만, 너무 많이 부르지 않게 최대 6곳
  const others = [...cands].filter((p) => p.slice(0, 5) === pnu.slice(0, 5)).slice(0, 6);
  if (!others.length) return { rows: own, joined: [] };
  const have = new Set(own.map((r) => r.year));
  const extra: AptPrice[] = [];
  const joined: string[] = [];
  const results = await Promise.all(others.map((p) => getAptPrices(p, { dong: dong || undefined, ho })));
  results.forEach((res, i) => {
    const rows = res.data.filter((r) => r.code === code && r.dong === dong && r.ho === ho && !have.has(r.year));
    if (!rows.length) return;
    joined.push(others[i]);
    for (const r of rows) {
      if (have.has(r.year)) continue;
      have.add(r.year);
      extra.push({ ...r, pnu: r.pnu || others[i] });
    }
  });
  const rows = [...own.map((r) => ({ ...r, pnu: r.pnu || pnu })), ...extra].sort((a, b) => b.year - a.year);
  return { rows, joined };
}

/** "2026년 1259, 2016~2025년 1258" 꼴 */

/**
 * 공동주택가격 표 아래 공시일 안내. 공시일은 관보 결정공시일(aptNotice.ts)이다.
 * 이의신청 조정 공시는 따로 공고되지만 어느 세대가 조정됐는지는 브이월드 자료로 알 수 없어 안내만 한다.
 */
function aptNoticeNote(rows: AptPrice[]): string {
  const june = rows.filter((r) => r.month === "06").map((r) => r.year);
  const adj = APT_ADJUSTMENTS.filter((a) => rows.some((r) => r.year === a.year && (r.month === "06" ? 6 : 1) === a.month)).at(-1);
  const d = (iso: string) => iso.replaceAll("-", ".") + ".";
  return [
    "공시일자는 관보에 공고된 결정공시일입니다(1월 1일 기준은 4월 말, 6월 1일 기준은 9월 말, 「부동산 가격공시에 관한 법률 시행령」 제43조 제1항).",
    june.length ? `${june.join("·")}년은 6월 1일 기준 가격입니다(시행령 제44조).` : "",
    adj
      ? `이의신청으로 조정된 가격은 따로 조정공시됩니다(예: ${d(adj.date)} ${adj.no}). 어느 세대가 조정됐는지는 이 자료로 알 수 없으니 필요하면 부동산공시가격 알리미에서 확인하세요.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function joinedNote(pnu: string, rows: AptPrice[]): string {
  const byLot = new Map<string, number[]>();
  for (const r of rows) {
    const p = r.pnu || pnu;
    byLot.set(p, [...(byLot.get(p) ?? []), r.year]);
  }
  return [...byLot.entries()]
    .map(([p, ys]) => {
      const lo = Math.min(...ys);
      const hi = Math.max(...ys);
      return `${lo === hi ? lo : `${lo}~${hi}`}년은 ${lotLabel(p)}번지${p === pnu ? "(고른 지번)" : ""}`;
    })
    .join(", ");
}

export function formatCell(v: Cell, fmt?: Column["fmt"]): string {
  if (v === null || v === undefined || v === "") return "-";
  if (typeof v === "number") {
    if (fmt === "int") return v.toLocaleString("ko-KR");
    if (fmt === "area") return v.toLocaleString("ko-KR", { maximumFractionDigits: 2 });
  }
  return String(v);
}

/** 주소 표시줄 값 → 상세 조건 */
export function readDetailParams(sp: Record<string, string | string[] | undefined>, kind: Kind) {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const yr = (k: string) => {
    const n = Number(one(k));
    return Number.isInteger(n) && n >= 1989 && n <= 2100 ? n : undefined;
  };
  let from = yr("from");
  let to = yr("to");
  if (from && to && from > to) [from, to] = [to, from];
  const unit: UnitSel = {};
  const pre = kind === "commercial" ? "c" : "";
  if (kind === "apt" || kind === "commercial") {
    const ho = one(`${pre}ho`);
    // 동만 고르고 호는 아직 안 고른 상태도 있다(큰 단지는 고른 동의 세대만 받으므로 동을 꼭 넘긴다).
    const dong = one(`${pre}dong`);
    if (dong !== undefined && dong !== "") unit.dong = dong.slice(0, 40);
    if (ho !== undefined && ho !== "") {
      unit.ho = ho.slice(0, 40);
      unit.dong = (dong ?? "").slice(0, 40);
      if (kind === "commercial") unit.floor = (one("cfloor") ?? "").slice(0, 40);
    }
  }
  return { pnu: one("pnu") ?? "", from, to, unit };
}
