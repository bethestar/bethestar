"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  EVENT_KINDS,
  EXEMPTIONS,
  dayDow,
  dayText,
  eventKind,
  perShare,
  type HaltState,
  type PriceRow,
  type SearchResponse,
  type StockHit,
  type StockItem,
  type StockOutcome,
  type StockResult,
} from "@/lib/calc/listedStock";
import { DateInput, Field, Notice, Segmented, Select } from "./CalcKit";
import { searchStock } from "./useStock";

const act = (path: string, id: string) => `/tax/inheritance-gift-tax/${path}#${id}`;
export const LAW = {
  avg: act("law", "a63"),
  period: act("enforcement-decree", "a52-2"),
  premium: act("law", "a63"),
  exempt: act("enforcement-decree", "a53"),
};
export const marketName = (m: string) => (m.startsWith("KOSPI") ? "유가증권" : m.startsWith("KOSDAQ") ? "코스닥" : m === "KONEX" ? "코넥스" : m);
export const wonText = (v: bigint) => v.toLocaleString("ko-KR");

/** 근거 목록. 링크는 사이트 안 조문과 국세법령정보시스템 문서다 */
export const STOCK_BASIS = [
  { text: "전후 각 2개월 종가 평균, 최대주주등 20% 할증 — 상속세 및 증여세법 제63조①1호가목·③", href: LAW.avg },
  { text: "평가기간 줄이기, 거래정지·관리종목, 매매가 없는 날 — 상증법 시행령 제52조의2", href: LAW.period },
  { text: "할증하지 않는 주식 9가지, 1년 안 양도·증여분 합산 — 상증법 시행령 제53조④~⑧", href: LAW.exempt },
  { text: "4개월이 안 되는 기간, 상장주식으로 평가하는 관리종목 — 상증법 시행규칙 제16조의3", href: act("enforcement-rules", "a16-3") },
  { text: "사유가 발생한 날의 다음날은 권리락일 — 상증법 기본통칙 63-0…2", href: act("general-rules", "r63-0-2") },
  { text: "평가기간 예시 — 상증법 집행기준 63-52의2-2", href: act("execution-standards", "e63-52_2-2") },
  { text: "기준일이 권리락일이면 그날부터 — 재산세과-23(2012.1.18.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000147507" },
  { text: "합병은 합병을 할 날의 다음 날부터 — 서면-2019-법령해석재산-0516(2021.9.28.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000515363" },
  { text: "액면분할·병합은 변경상장일부터 — 서일46014-10382(2002.3.21.)", href: "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=010000000000053717" },
  { text: "기준일 뒤 주주배정 증자는 권리락일 전날까지 — 대법원 2013두23058(2016.6.9.)" },
  { text: "기준일 앞 주주배정 증자는 권리락일부터, 실권주 제3자 배정도 같음 — 대법원 2014두14327(2016.6.23.)" },
  { text: "제3자 배정 증자는 공시일 다음 날부터 — 수원지방법원 2012구합3324(2014.11.26.)" },
];
export const STOCK_NOTES = [
  "종가는 금융위원회 주식시세정보(공공데이터포털, 한국거래소 자료)입니다. 수정주가가 아니라 그날의 실제 종가이고, 다음 영업일 오후 1시 이후에 들어옵니다.",
  "1주당 가액은 종가 평균의 원 미만을 버린 금액이고, 여기에 주식 수를 곱합니다(할증이 있으면 20%를 더한 뒤 다시 원 미만을 버립니다). 단수 처리를 정한 규정이 없어 홈택스 평가 화면과 같은 방식으로 맞췄습니다.",
  "끝나는 달에 해당일이 없으면 그달 말일을 끝날로 합니다(국세기본법 제4조, 민법 제160조③).",
  "감자와 회사 분할도 액면분할처럼 바뀐 가격으로 거래가 시작된 날부터(기준일 뒤면 그 전날까지) 평균합니다(기본통칙 63-0…2②와 서일46014-10382를 적용한 해석).",
  "우선주는 그 우선주의 종가로 평균합니다. ETF 등 집합투자증권은 평가기준일의 기준가격으로 평가하고(시행령 제58조③), 상장 준비 중인 주식과 증자로 받은 미상장 신주는 제63조②에 따라 따로 평가하므로 여기서 계산하지 않습니다.",
  "2028년 1월 1일 이후 상속·증여분의 최대주주등 주식은 제63조④(법률 제22150호)가 적용될 수 있습니다. 시행령이 공포되면 계산에 반영합니다.",
  "2026년 12월 24일 국가법령정보센터 현행 조문으로 확인했습니다.",
];

const inputBox =
  "w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-[15px] text-gray-900 tabular-nums outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

/* ── 종목 찾기 ─────────────────────────────────────── */

export function StockPicker({ item, date, onPick, label = "종목" }: { item: Pick<StockItem, "code" | "name" | "market">; date: string; onPick: (h: StockHit | null) => void; label?: string }) {
  const [text, setText] = useState(item.name);
  const [picked, setPicked] = useState(item.code);
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; r: SearchResponse } | null>(null);
  const [at, setAt] = useState(0);
  const listId = useId();
  if (item.code !== picked) {
    setPicked(item.code);
    if (item.code || !open) setText(item.name);
  }
  const q = text.trim();
  const wait = open && q !== "" && !item.code;
  useEffect(() => {
    if (!wait) return;
    const stop = new AbortController();
    const t = setTimeout(() => {
      searchStock(q, date, stop.signal).then(
        (r) => {
          setFound({ q, r });
          setAt(0);
        },
        () => {},
      );
    }, 300);
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [wait, q, date]);
  const hits = wait && found?.q === q && found.r.ok ? found.r.hits : [];
  const pick = (h: StockHit) => {
    onPick(h);
    setText(h.name);
    setOpen(false);
  };
  return (
    <div className="relative">
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={wait}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={hits[at] ? `${listId}-${at}` : undefined}
        autoComplete="off"
        placeholder="이름이나 종목코드"
        className={`${inputBox} ${item.code ? "pr-32" : ""}`}
        value={text}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          if (item.code) onPick(null);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((i) => Math.max(0, Math.min(hits.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
          } else if (e.key === "Enter" && hits[at]) {
            e.preventDefault();
            pick(hits[at]);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {item.code && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 bg-white pl-1 text-xs text-gray-500">
          {item.code} · {marketName(item.market)}
        </span>
      )}
      {wait && (
        <ul id={listId} role="listbox" aria-label="찾은 종목" className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg print:hidden">
          {hits.map((h, i) => (
            <li
              key={h.code}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(h);
              }}
              onMouseEnter={() => setAt(i)}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 text-[15px] ${i === at ? "bg-gray-100" : ""}`}
            >
              <span className="min-w-0 truncate text-gray-900">{h.name}</span>
              <span className="shrink-0 text-xs text-gray-500">
                {h.code} · {marketName(h.market)}
              </span>
            </li>
          ))}
          {!hits.length && (
            <li className="px-3 py-2.5 text-[13px] leading-relaxed text-gray-600">
              {found?.q !== q ? "찾는 중이에요…" : found.r.ok ? "이 날짜에 상장된 주식 중에 없어요. ETF는 기준가격으로 평가하는 상품이라 나오지 않아요." : found.r.message}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function QtyInput({ value, onChange, label = "주식 수" }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <input
      inputMode="numeric"
      aria-label={label}
      placeholder="0"
      className={`${inputBox} text-right`}
      value={value.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12))}
    />
  );
}

/* ── 해당하면 바꾸는 조건 ─────────────────────────────── */

const YES_NO = [
  { value: "no" as const, label: "아니오" },
  { value: "yes" as const, label: "예" },
];
const HAVE = [
  { value: "no" as const, label: "없음" },
  { value: "yes" as const, label: "있음" },
];

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] items-center gap-3">
      <span className="text-sm font-medium text-gray-800">{title}</span>
      {children}
    </div>
  );
}

export function StockConditions({ item, onChange }: { item: StockItem; onChange: (p: Partial<StockItem>) => void }) {
  const events = item.events;
  const setEvent = (i: number, p: Partial<StockItem["events"][number]>) => onChange({ events: events.map((e, j) => (j === i ? { ...e, ...p } : e)) });
  return (
    <div className="space-y-3 [&>*+*]:border-t [&>*+*]:border-gray-100 [&>*+*]:pt-3">
      <div className="space-y-3">
        <Row title="최대주주등 주식">
          <Segmented ariaLabel="최대주주등 주식" value={item.major ? "yes" : "no"} onChange={(v) => onChange({ major: v === "yes", exempt: "" })} options={YES_NO} />
        </Row>
        {item.major && (
          <Field label="할증 제외 사유" hint="최대주주등은 평가기준일 전 1년 안에 양도·증여한 주식을 더해 판정해요">
            <Select ariaLabel="할증 제외 사유" value={item.exempt} onChange={(v) => onChange({ exempt: v })} options={EXEMPTIONS} />
          </Field>
        )}
      </div>
      <div className="space-y-3">
        <Row title="증자·합병·분할">
          <Segmented
            ariaLabel="증자·합병·분할"
            value={events.length ? "yes" : "no"}
            onChange={(v) => onChange({ events: v === "yes" ? (events.length ? events : [{ kind: "rights", date: "" }]) : [] })}
            options={HAVE}
          />
        </Row>
        {events.map((e, i) => (
          <div key={i} className="space-y-3 rounded-xl bg-gray-50 p-3">
            <Field label={events.length > 1 ? `사유 ${i + 1}` : "사유"}>
              <Select ariaLabel={`사유 ${i + 1}`} value={e.kind} onChange={(v) => setEvent(i, { kind: v })} options={EVENT_KINDS} />
            </Field>
            <Field label={eventKind(e.kind).dateLabel} hint={eventKind(e.kind).hint}>
              <DateInput ariaLabel={`${eventKind(e.kind).dateLabel} ${i + 1}`} value={e.date} onChange={(v) => setEvent(i, { date: v })} />
            </Field>
            {events.length > 1 && (
              <button type="button" onClick={() => onChange({ events: events.filter((_, j) => j !== i) })} className="min-h-9 text-[13px] text-gray-500 underline-offset-2 hover:underline print:hidden">
                이 사유 빼기
              </button>
            )}
          </div>
        ))}
        {events.length > 0 && events.length < 6 && (
          <button type="button" onClick={() => onChange({ events: [...events, { kind: "rights", date: "" }] })} className="min-h-10 w-full rounded-xl border border-dashed border-gray-300 text-sm text-gray-600 hover:bg-gray-50 print:hidden">
            + 사유 추가
          </button>
        )}
      </div>
      <div className="space-y-3">
        <Row title="거래정지·관리종목">
          <Segmented ariaLabel="거래정지·관리종목" value={item.halt === "no" ? "no" : "yes"} onChange={(v) => onChange({ halt: v === "yes" ? "yes" : "no" })} options={HAVE} />
        </Row>
        {item.halt !== "no" && (
          <Field label="정지·지정된 까닭">
            <Select<HaltState>
              ariaLabel="정지·지정된 까닭"
              value={item.halt}
              onChange={(v) => onChange({ halt: v })}
              options={[
                { value: "yes", label: "아래에 해당하지 않음" },
                { value: "fair", label: "공시의무 위반 등이고 정상 거래됨" },
              ]}
            />
          </Field>
        )}
      </div>
      <a href="https://kind.krx.co.kr" target="_blank" rel="noreferrer" className="block text-[13px] text-brand-700 hover:underline print:hidden">
        한국거래소 공시(KIND) 보기 ↗
      </a>
    </div>
  );
}

/* ── 종가 그래프 ───────────────────────────────────── */

export function PriceChart({ r }: { r: StockResult }) {
  const rows = r.used;
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(505);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e.contentRect.width > 0 && setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = useMemo(() => {
    const [H, L, R, T, B] = [180, 2, 2, 24, 24];
    const avg = r.avg.sum / r.avg.n;
    const lo = Math.min(...rows.map((x) => x[1]));
    const hi = Math.max(...rows.map((x) => x[1]));
    const x = (i: number) => (rows.length < 2 ? w / 2 : L + (i * (w - L - R)) / (rows.length - 1));
    const y = (v: number) => (hi === lo ? (H - B + T) / 2 : T + ((hi - v) * (H - T - B)) / (hi - lo));
    // 기준일 또는 그 앞의 마지막 거래일
    let k = -1;
    rows.forEach((p, i) => {
      if (p[0] <= r.day.base) k = i;
    });
    return { H, T, B, x, y, avgY: y(avg), k, line: rows.map((p, i) => `${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ") };
  }, [rows, r, w]);
  if (rows.length < 2) return null;
  const move = (clientX: number) => {
    const b = box.current?.getBoundingClientRect();
    if (b) setHover(Math.max(0, Math.min(rows.length - 1, Math.round(((clientX - b.left) / b.width) * (rows.length - 1)))));
  };
  const h = hover === null ? null : rows[hover];
  // 글자가 서로 겹치거나 밖으로 나가지 않게: 왼쪽 "기준일", 오른쪽 "평균"
  const baseX = g.k < 0 ? 0 : Math.max(38, Math.min(w - 150, g.x(g.k)));
  return (
    <div ref={box} className="touch-pan-y select-none" onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={g.H} viewBox={`0 0 ${w} ${g.H}`} className="block max-w-full" role="img" aria-label={`평가기간 종가 그래프. 평균 ${perShare(r.avg)}원, ${dayText(rows[0][0])}부터 ${dayText(rows.at(-1)![0])}까지`}>
        {g.k >= 0 && <rect x={0} y={g.T} width={g.x(g.k)} height={g.H - g.T - g.B} fill="#f9fafb" />}
        {g.k >= 0 && <line x1={g.x(g.k)} x2={g.x(g.k)} y1={g.T} y2={g.H - g.B} stroke="#9ca3af" />}
        <line x1={0} x2={w} y1={g.avgY} y2={g.avgY} stroke="#e8590c" strokeWidth={1.5} strokeDasharray="5 4" />
        <polyline fill="none" stroke="#374151" strokeWidth={2} strokeLinejoin="round" points={g.line} />
        {h && (
          <>
            <line x1={g.x(hover!)} x2={g.x(hover!)} y1={g.T} y2={g.H - g.B} stroke="#d1d5db" />
            <circle cx={g.x(hover!)} cy={g.y(h[1])} r={4} fill="#111827" stroke="#fff" strokeWidth={2} />
          </>
        )}
        <g fontSize={12} fill="#4b5563">
          {h ? (
            <text x={0} y={14} fill="#111827" fontWeight={600}>
              {dayDow(h[0])} {h[1].toLocaleString("ko-KR")}원
            </text>
          ) : (
            g.k >= 0 && (
              <text x={baseX} y={14} textAnchor="middle">
                기준일 {dayText(r.day.base).slice(5)}
              </text>
            )
          )}
          <text x={w} y={14} textAnchor="end" fill="#c2410c">
            평균 {perShare(r.avg).replace(/\.\d+$/, "")}원
          </text>
          <text x={0} y={g.H - 6}>
            {dayText(rows[0][0]).slice(5)}
          </text>
          <text x={w} y={g.H - 6} textAnchor="end">
            {dayText(rows.at(-1)![0]).slice(5)}
          </text>
        </g>
      </svg>
      {/* 공공데이터포털 이용허락: 출처표시(제1유형) */}
      <p className="mt-1 text-xs text-gray-500">종가 출처: 금융위원회 주식시세정보(공공데이터포털)</p>
    </div>
  );
}

/* ── 결과 ─────────────────────────────────────────── */

const listDays = (d: string[]) => `${d.slice(0, 3).map(dayDow).join(", ")}${d.length > 3 ? ` 등 ${d.length}일` : ""}`;

/** 결과 앞에 꼭 알릴 것 */
export function StockNotices({ r, date, item, onJump }: { r: StockResult; date: string; item: StockItem; onJump?: (day: string) => void }) {
  const alt = (why: StockResult["alts"][number]["why"]) => r.alts.find((a) => a.why === why)?.avg;
  const money = (a: NonNullable<ReturnType<typeof alt>>) => (a.value === null ? `1주당 ${wonText(a.unit)}원` : `평가액 ${wonText(a.value)}원`);
  const closing = alt("closing");
  const monthEnd = alt("monthEnd");
  const jump = alt("jump");
  const blankDate = item.events.some((e) => !e.date);
  return (
    <div className="mt-3 space-y-2 empty:hidden">
      {item.halt === "yes" && (
        <Notice tone="warn">
          거래정지·관리종목 기간이 전후 2개월 안에 있으면 상장주식 평가를 쓰지 않고 <b>비상장주식 평가방법</b>으로 평가해요(시행령 제52조의2③). 아래 금액은 참고 값이에요.
        </Notice>
      )}
      {item.halt === "fair" && <Notice tone="warn">고른 까닭에 따라 상장주식 평균액으로 계산했어요. 공시의무 위반이나 사업보고서 제출의무 위반 등으로 관리종목이 됐지만 적정하게 시가를 반영해 정상 거래되는 주식은 이 평균액을 써요(시행규칙 제16조의3②).</Notice>}
      {r.low && <Notice tone="warn">2028년 이후 최대주주등 주식이에요. 1주당 순자산가치가 <b>{wonText(BigInt(Math.floor(r.avg.sum / r.avg.n / 0.8)))}원</b>을 넘으면 할증 전 평균이 그 80%보다 낮아 비상장주식 방식의 평가 대상이 돼요(상증법 제63조④, 법률 제22150호). 순자산가치 계산법은 시행령에 맡겨져 있어 지금은 종가 평균으로 계산했고, 시행령이 공포되면 반영해요.</Notice>}
      {r.until && (
        <Notice tone="warn">
          평가기간이 {dayText(r.period.to)}까지라 아직 확정되지 않았어요. {dayText(r.until)}까지의 종가로 낸 <b>잠정 금액</b>이에요.
        </Notice>
      )}
      {blankDate && <Notice tone="warn">날짜를 넣지 않은 사유는 계산에 반영되지 않았어요.</Notice>}
      {r.day.moved && !r.day.closing && (
        <Notice>
          평가기준일 {dayDow(date)}은 매매가 없는 날이라 전일인 <b>{dayDow(r.day.base)}</b>을 기준으로 계산했어요(시행령 제52조의2④).
        </Notice>
      )}
      {closing && (
        <Notice>
          증시가 쉰 날이라 직전 거래일인 <b>{dayDow(r.day.base)}</b>을 기준으로 계산했어요. 홈택스 평가 화면과 같은 방식이고, 납회기간을 전일 기준으로 본 회신(서일46014-10598, 2002.5.7.)도 있어요. {dayDow(r.day.closing!)}은 관공서 공휴일이 아니라서(시행령 제52조의2④) 기준일을 옮기지 않고 세면 {dayText(closing.from)}~{dayText(closing.to)}, {money(closing)}이에요.
        </Notice>
      )}
      {monthEnd && (
        <Notice>
          끝나는 달에 {Number(r.day.base.slice(8))}일이 없어 말일인 {dayText(r.period.to)}까지 평균했어요(민법 제160조③). {dayText(monthEnd.to)}까지로 세면 {money(monthEnd)}이에요.
        </Notice>
      )}
      {r.period.outside > 0 && <Notice>전후 2개월 밖의 사유 {r.period.outside}건은 평가기간에 영향을 주지 않아 빼고 계산했어요.</Notice>}
      {(r.period.before?.kind === "third" || r.period.after?.kind === "third") && (
        <Notice>제3자 배정 증자는 공시일을 사유가 생긴 날로 본 1심 판결(수원지방법원 2012구합3324)을 따랐어요. 이를 직접 정한 규정은 없어요.</Notice>
      )}
      {r.short && <Notice>평가기간 중간에 거래가 시작된 종목이라 있는 기간의 종가로만 평균했어요(시행규칙 제16조의3①).</Notice>}
      {r.idle.length > 0 && item.halt === "no" && <Notice tone="warn">{listDays(r.idle)}에 거래가 없어요. 거래정지였다면 위의 거래정지·관리종목을 &quot;있음&quot;으로 바꿔 주세요.</Notice>}
      {r.jumps.length > 0 && (
        <Notice tone="warn">
          {listDays(r.jumps)}에 기준가격이 전일 종가와 달라요. 권리락·분할 등이 있었던 날로 보여요. 위 금액은 {r.jumps.length > 1 ? "이 날들을" : "이 날을"} 사유로 넣지 않은 평균이에요.
          {jump && <> 권리락일로 넣으면 {dayText(jump.from)}~{dayText(jump.to)}, {money(jump)}이에요.</>}
          {onJump && r.jumps.length === 1 && item.events.length === 0 && (
            <button type="button" onClick={() => onJump(r.jumps[0])} className="ml-1.5 font-medium underline underline-offset-2 print:hidden">
              권리락일로 넣기
            </button>
          )}
        </Notice>
      )}
    </div>
  );
}

const lawLink = "mt-0.5 block w-fit text-xs text-brand-700 underline underline-offset-2 hover:text-brand-800";

/** 계산 과정: 기간 → 평균 → 할증 → 평가액 */
export function StockSteps({ r, item }: { r: StockResult; item: StockItem }) {
  const cut = [r.period.before, r.period.after].filter((e) => e !== undefined);
  const cutLabel = cut.map((e) => `${eventKind(e.kind).label.replace(/\(.*\)/, "")} ${dayText(e.date)}`).join(", ");
  const exempt = EXEMPTIONS.find((e) => e.value === item.exempt && e.value);
  const lines = [
    { k: "평가기간", v: `${dayText(r.avg.from)} ~ ${dayText(r.avg.to)}`, sub: cut.length ? `${cutLabel}로 줄임` : "", out: `${r.avg.n}거래일`, law: cut.length ? "시행령 제52조의2②" : "상증법 제63조①1호가목", href: cut.length ? LAW.period : LAW.avg },
    { k: "종가 평균", v: `${r.avg.sum.toLocaleString("ko-KR")} ÷ ${r.avg.n}`, sub: "", out: `${perShare(r.avg)}원`, law: "상증법 제63조①1호가목", href: LAW.avg },
    {
      k: "할증",
      v: r.premium ? "최대주주등 20%" : item.major ? "없음(제외 사유)" : "없음",
      sub: item.major && exempt ? exempt.label : "",
      out: "",
      law: item.major && exempt ? "시행령 제53조⑧" : "상증법 제63조③",
      href: item.major && exempt ? LAW.exempt : LAW.premium,
    },
  ];
  return (
    <dl className="divide-y divide-gray-100 text-sm">
      {lines.map((l) => (
        <div key={l.k} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
          <dt className="col-span-2 text-[13px] text-gray-500 sm:col-span-1">{l.k}</dt>
          <dd className="min-w-0 tabular-nums text-gray-900">
            {l.v}
            {l.sub && <span className="block text-xs text-gray-500">{l.sub}</span>}
            <a href={l.href} target="_blank" rel="noreferrer" className={lawLink}>
              {l.law}
            </a>
          </dd>
          <dd className="text-right font-semibold tabular-nums text-gray-900">{l.out}</dd>
        </div>
      ))}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
        <dt className="col-span-2 text-[13px] text-gray-500 sm:col-span-1">1주당 가액</dt>
        <dd className="min-w-0 tabular-nums text-gray-900">{r.premium ? `${wonText(BigInt(r.avg.sum) / BigInt(r.avg.n))} × 120%, 원 미만 버림` : "평균의 원 미만 버림"}</dd>
        <dd className="text-right font-semibold tabular-nums text-gray-900">{wonText(r.avg.unit)}원</dd>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
        <dt className="col-span-2 text-[13px] text-gray-500 sm:col-span-1">평가액</dt>
        <dd className="min-w-0 tabular-nums text-gray-900">{r.avg.value === null ? "주식 수를 넣으면 나와요" : `${wonText(r.avg.unit)} × ${Number(item.qty).toLocaleString("ko-KR")}주`}</dd>
        <dd className="text-right font-semibold tabular-nums text-gray-900">{r.avg.value === null ? "" : `${wonText(r.avg.value)}원`}</dd>
      </div>
    </dl>
  );
}

export function DailyPrices({ rows, base }: { rows: PriceRow[]; base: string }) {
  return (
    <details className="group rounded-2xl border border-gray-200 bg-white">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-gray-800 sm:px-5">
        <span>
          일별 종가 <span className="font-normal text-gray-500">{rows.length}일</span>
        </span>
        <span className="text-gray-400 transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-gray-100 px-4 py-3 sm:px-5">
        <ul className="gap-x-8 text-[13px] sm:columns-2 print:columns-3">
          {rows.map((p) => (
            <li key={p[0]} className={`flex break-inside-avoid justify-between gap-3 border-b border-gray-50 py-1.5 tabular-nums ${p[0] === base ? "font-semibold text-brand-700" : "text-gray-700"}`}>
              <span>
                {dayDow(p[0])}
                {p[0] === base && " 기준일"}
              </span>
              <span>{p[1].toLocaleString("ko-KR")}</span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** 엑셀에 붙는 결과 글자 */
export function stockCopy(date: string, item: StockItem, r: StockResult): string {
  return [
    ["종목", `${item.name}(${item.code}, ${marketName(item.market)})`],
    ["평가기준일", `${date}${r.day.moved ? ` (${r.day.base} 기준)` : ""}`],
    ["평가기간", `${r.avg.from} ~ ${r.avg.to} (${r.avg.n}거래일)`],
    ["종가 합계", String(r.avg.sum)],
    ["1주당 평균", perShare(r.avg)],
    ["할증", r.premium ? "20%" : "없음"],
    ["1주당 가액", String(r.avg.unit)],
    ["주식 수", item.qty],
    ["평가액", r.avg.value === null ? "" : String(r.avg.value)],
    ...(r.until ? [["상태", `잠정(${r.until}까지)`]] : []),
    ...(item.halt === "yes" ? [["상태", "참고 값(거래정지·관리종목)"]] : []),
  ]
    .map((l) => l.join("\t"))
    .join("\n");
}
export const okOf = (o: StockOutcome | undefined): StockResult | null => (o?.ok ? o : null);
