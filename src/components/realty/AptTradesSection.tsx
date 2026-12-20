"use client";

import { useEffect, useState } from "react";
import DateField from "@/components/realty/DateField";
import { getAptTrades, type AptTradeRow } from "@/lib/realty/remote";
import type { Fetched } from "@/lib/realty/types";
import { todayKst } from "@/lib/realty/regions";

const SHOW = 10;
const won = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR"));
const area = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
const day = (d: string) => d.replace(/-/g, ".");
/** 요약 줄 금액: 1억 이상은 "16.5억", 그 아래는 "9,800만" */
const short = (v: number | null) => {
  if (v === null) return "-";
  if (v >= 100_000_000) return `${(Math.round(v / 10_000_000) / 10).toLocaleString("ko-KR")}억`;
  return `${Math.round(v / 10_000).toLocaleString("ko-KR")}만`;
};

/** 날짜(YYYY-MM-DD)에 개월 수를 더한다. 그 달에 같은 날이 없으면 말일. (lib/realty/aptTrades addMonths와 같음, 서버 모듈이라 따로 둠) */
function addMonths(date: string, n: number): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7)) - 1 + n;
  const d = Number(date.slice(8, 10));
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`));

/** 홈택스 상속·증여재산 평가하기(화면 UTERNAAW41, 세금신고 > 상속세 신고 > 재산평가하기·모의계산). 로그인해야 열린다. */
const HOMETAX_EVAL = "https://hometax.go.kr/websquare/websquare.html?w2xPath=/ui/pp/index_pp.xml&tmIdx=41&tm2lIdx=4108000000&tm3lIdx=4108040100";

type Check = { kind: "상속" | "증여"; base: string; filed: string };
/**
 * 유사매매사례 확인 기간. 상속세 및 증여세법 시행령 제49조 제1항: 상속은 평가기준일 전후 6개월, 증여는 전 6개월~후 3개월.
 * 같은 조 제4항 괄호: 신고했으면 평가기준일 전 6개월부터 신고일까지의 거래만.
 */
function period(c: Check) {
  const start = addMonths(c.base, -6);
  const lawEnd = addMonths(c.base, c.kind === "상속" ? 6 : 3);
  const end = c.filed && c.filed < lawEnd ? c.filed : lawEnd;
  return { start, end };
}

/**
 * 공동주택가격 화면 아래: 같은 단지(지번)의 최근 12개월 아파트 매매 실거래가.
 * 늘 필요하지는 않아 기본은 접어 두고 한 줄 요약(건수·가장 최근 거래)만 보인다. 인쇄는 화면 그대로.
 * 세대를 골랐으면 그 세대와 전용면적 차이가 5% 이내인 거래에 표시를 단다(상속세 및 증여세법 시행규칙 제15조 제3항 제1호의 면적 요건만 본 것).
 */
export default function AptTradesSection({ pnu, complex, unitArea, asOf }: { pnu: string; complex: string; unitArea: number | null; asOf?: string }) {
  const today = todayKst();
  const [state, setState] = useState<{ key: string; r: Fetched<AptTradeRow[]> } | null>(null);
  const [cand, setCand] = useState<{ key: string; r: Fetched<AptTradeRow[]> } | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [kind, setKind] = useState<Check["kind"]>("상속");
  const [formError, setFormError] = useState("");
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const key = `${pnu}|${complex}`;
  useEffect(() => {
    let on = true;
    getAptTrades(pnu, complex).then((r) => on && setState({ key, r }));
    return () => {
      on = false;
    };
  }, [pnu, complex, key]);
  const per = check ? period(check) : null;
  const fetchTo = per ? (per.end > today ? today : per.end) : "";
  const candKey = per ? `${key}|${per.start}|${fetchTo}` : "";
  useEffect(() => {
    if (!per || per.start > today) return;
    let on = true;
    getAptTrades(pnu, complex, { from: per.start, to: fetchTo }).then((r) => on && setCand({ key: candKey, r }));
    return () => {
      on = false;
    };
    // per는 candKey로 대신 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candKey]);
  const base = state?.key === key ? state.r : null;
  const candR = check ? (per && per.start > today ? { source: "live" as const, data: [] } : cand?.key === candKey ? cand.r : null) : null;
  const r = check ? candR : base;
  const near = (a: number | null) => unitArea !== null && a !== null && Math.abs(a - unitArea) <= unitArea * 0.05;
  const rows = r?.data ?? [];
  // 후보: 기간 안(조회 범위가 곧 기간) + 세대를 골랐으면 전용면적 ±5%
  const isCand = (t: AptTradeRow) => (unitArea === null ? true : near(t.area));
  const cands = check ? rows.filter(isCand) : [];
  const closest = check && cands.length ? cands.reduce((a, b) => (dayDiff(b.date, check.base) < dayDiff(a.date, check.base) ? b : a)) : null;
  const shown = all ? rows : rows.slice(0, SHOW);
  const latest = (base?.data ?? [])[0];
  const baseRows = base?.data ?? [];
  const summary = !base
    ? "불러오는 중…"
    : base.source === "error"
      ? "불러오지 못했습니다"
      : !baseRows.length
        ? "최근 12개월 매매 신고 없음"
        : `${baseRows.length}건 · 최근 ${day(latest.date)} ${area(latest.area)}㎡ ${latest.floor ? `${latest.floor}층 ` : ""}${short(latest.amount)}`;

  return (
    <section className="mt-6">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left hover:border-gray-300 print:rounded-none"
      >
        <span className="min-w-0">
          <span className="text-[15px] font-bold text-gray-900">실거래가</span>
          <span className="ml-2 text-sm text-gray-500">최근 12개월</span>
          <span className={`mt-0.5 block truncate text-sm sm:ml-3 sm:mt-0 sm:inline ${base?.source === "error" ? "text-red-600" : "text-gray-700"}`}>{summary}</span>
        </span>
        <span aria-hidden="true" className={`shrink-0 text-xs text-gray-400 transition-transform print:hidden ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
      </button>

      {open && (
        <div className={`mt-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 print:rounded-none print:border-0 print:bg-white print:p-0 ${check ? "" : "print:hidden"}`}>
          <form
            className="flex flex-wrap print:hidden items-center gap-x-3 gap-y-2 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const b = String(f.get("base") ?? "");
              const fd = String(f.get("filed") ?? "");
              if (!b) return setFormError("평가기준일을 넣어 주세요.");
              if (fd && fd < b) return setFormError("신고일은 평가기준일보다 앞설 수 없습니다.");
              setFormError("");
              setAll(false);
              setCheck({ kind, base: b, filed: fd });
            }}
          >
            <span className="font-semibold text-gray-900">유사매매사례 후보</span>
            <span role="radiogroup" aria-label="세목" className="inline-flex overflow-hidden rounded-lg border border-gray-300 bg-white">
              {(["상속", "증여"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={`px-3 py-1.5 ${kind === k ? "bg-brand-600 font-semibold text-white" : "text-gray-700 hover:bg-gray-50"}`}
                >
                  {k}
                </button>
              ))}
            </span>
            <label className="inline-flex items-center gap-1.5 text-gray-700">
              <span className="whitespace-nowrap">평가기준일</span>
              <DateField name="base" label="평가기준일" defaultValue={asOf ?? today} min="2006-01-01" max="2099-12-31" width="w-[7.5rem]" />
            </label>
            <label className="inline-flex items-center gap-1.5 text-gray-700">
              <span className="whitespace-nowrap">신고일</span>
              <DateField name="filed" label="신고일" defaultValue="" min="2006-01-01" max="2099-12-31" placeholder="선택" width="w-[7.5rem]" />
            </label>
            <span className="inline-flex gap-2">
              <button type="submit" className="rounded-lg bg-gray-900 px-3 py-1.5 font-semibold text-white hover:bg-gray-700">
                찾기
              </button>
              {check && (
                <button type="button" onClick={() => (setCheck(null), setAll(false))} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-50">
                  최근 12개월 보기
                </button>
              )}
            </span>
          </form>
          {formError && <p className="mt-2 text-[13px] text-red-600">{formError}</p>}
          {check && per && (
            <p className="mt-2 text-[13px] leading-relaxed text-gray-700 print:mt-0">
              유사매매사례 후보: {check.kind} · 계약일 {day(per.start)}~{day(per.end)}
              {check.filed && per.end === check.filed ? " (평가기준일 전 6개월~신고일)" : check.kind === "상속" ? " (평가기준일 전후 6개월)" : " (평가기준일 전 6개월~후 3개월)"}
              {per.end > today && <span className="text-gray-500"> · 오늘 이후는 아직 신고 전</span>}
              {candR && candR.source !== "error" && (
                <span className="font-semibold text-gray-900">
                  {" "}
                  → 후보 {cands.length}건{unitArea === null ? "(면적 미확인)" : ""}
                  {closest && ` · 평가기준일에 가장 가까운 후보 ${day(closest.date)} ${short(closest.amount)}`}
                </span>
              )}
            </p>
          )}
        </div>
      )}

      {open && check && !r && <p className="mt-2 text-sm text-gray-500">불러오는 중…</p>}
      {open && r && (
        <>
          {r.source === "error" && <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">실거래가를 불러오지 못했습니다. {r.message}</p>}
          {check && r.source !== "error" && rows.length === 0 && <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">이 기간에 신고된 매매가 없습니다.</p>}
          {r.source !== "error" && rows.length > 0 && (
            <>
              {r.source === "demo" && <p className="mt-2 text-[13px] text-amber-800">화면 확인용 예시 자료입니다.</p>}
              <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
                <table className="w-full text-sm sm:min-w-[600px]">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">계약일</th>
                      <th scope="col" className="hidden whitespace-nowrap px-3 py-2.5 text-center font-semibold sm:table-cell">동</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">층</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">전용면적(㎡)</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-semibold">거래금액(원)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((t, i) => (
                      <tr key={i} className={`border-b border-gray-100 last:border-0 ${check && isCand(t) ? "bg-brand-50/60" : ""} ${check && !isCand(t) ? "[&>td]:text-gray-400" : ""}`}>
                        <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums text-gray-900 sm:px-3">
                          {day(t.date)}
                          {check && isCand(t) && <span className="ml-1 inline-flex h-5 items-center rounded-full bg-brand-600 px-1.5 align-[1px] text-[11px] font-semibold text-white">{t === closest ? "가장 가까움" : "후보"}</span>}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-center text-gray-900 sm:table-cell">{t.dong ? `${t.dong.replace(/동$/, "")}동` : "-"}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums text-gray-900 sm:px-3">{t.floor || "-"}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums text-gray-900 sm:px-3">
                          {area(t.area)}
                          {near(t.area) && <span className="ml-1 inline-flex h-5 items-center rounded-full border border-brand-300 bg-brand-50 px-1.5 align-[1px] text-[11px] font-semibold text-brand-700">±5%</span>}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-center tabular-nums text-gray-900 sm:px-3">{won(t.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-sm print:hidden">
                {rows.length > SHOW && !all ? (
                  <button type="button" onClick={() => setAll(true)} className="text-brand-700 underline underline-offset-2">
                    나머지 {rows.length - SHOW}건 펼치기 ▾
                  </button>
                ) : (
                  <button type="button" onClick={() => (setAll(false), setOpen(false))} className="text-brand-700 underline underline-offset-2">
                    접기 ▴
                  </button>
                )}
              </p>
            </>
          )}
          <div className="mt-2 space-y-0.5 text-[13px] text-gray-500">
            <p>국토교통부 아파트 매매 실거래가 공개 자료입니다. 해제된 거래는 뺐고, 호는 공개되지 않습니다. 동은 소유권 이전등기가 끝난 거래만 나옵니다.</p>
            {unitArea !== null && rows.length > 0 && <p>±5%: 고른 세대와 전용면적 차이가 5% 이내인 거래입니다.</p>}
            {check && (
              <p>
                후보는 같은 단지·기간{unitArea !== null ? "·전용면적 5% 이내" : ""}만 본 것입니다. 공동주택가격 5% 이내 요건(상속세 및 증여세법 시행규칙 제15조 제3항 제1호)과 특수관계인 거래 여부는 이 자료로 판정할 수 없습니다.
                {unitArea === null && " 세대를 고르면 전용면적 요건도 봅니다."}
              </p>
            )}
            <p>
              최종 판정은 홈택스 유사매매사례가액 조회로 확인하세요.{" "}
              <a href={HOMETAX_EVAL} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-brand-700 underline underline-offset-2">
                홈택스 상속·증여재산 평가하기 ↗
              </a>{" "}
              (로그인 필요)
            </p>
          </div>
        </>
      )}
    </section>
  );
}
