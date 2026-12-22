import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import NewsTabs from "@/components/home/NewsTabs";
import { getLawChanges, getNtsPress, NTS_PRESS_LIST_URL, upcomingEffective, type LawChange } from "@/lib/taxNews";
import { getLegisNotices, getMofePress, getPassedBills, MOFE_LIST_URL, type LegisNotice, type PassedBill } from "@/lib/taxNewsMore";

// 홈 화면 "세무 소식": 탭 3개(2026-12-15 사용자 승인 시안 semuin-news/tabs-v1).
// - 보도자료: 국세청 + 재정경제부(세제·부동산 관련만). 제목·링크만, 본문은 원문으로.
// - 개정안: 정부 세법 입법예고(의견 받는 중) + 국회 본회의 통과 세법안. "굵직한 것만"(사용자).
// - 시행: 곧 시행·최근 공포(국가법령정보센터, 타법개정 제외).
// 언론 기사는 저작권 때문에 쓰지 않는다.

const PRESS_COUNT = 6;
const RECENT_DAYS = 90;
const UPCOMING_DAYS = 60;
const RECENT_COUNT = 4;
const PASSED_DAYS = 120;

/** 한국 시간(UTC+9) 기준 오늘(YYYY-MM-DD). connection() 뒤에서만 부른다. */
function koreaToday(): string {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const dot = (d: string) => {
  const [y, m, day] = d.split("-");
  return `${y}.${Number(m)}.${Number(day)}.`;
};
const md = (d: string) => {
  const [, m, day] = d.split("-");
  return `${Number(m)}.${Number(day)}`;
};
const dday = (d: string, today: string) =>
  Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

const Label = ({ children }: { children: React.ReactNode }) => (
  <div className="mb-1 text-xs font-semibold text-gray-500">{children}</div>
);
const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-3 text-sm text-gray-400">{children}</p>;
const Loading = () => <div className="min-h-[240px]" />;

export default function TaxNews() {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-gray-900">세무 소식</h2>
      <NewsTabs
        tabs={[
          { label: "보도자료", panel: <Suspense fallback={<Loading />}><PressPanel /></Suspense> },
          { label: "개정안", panel: <Suspense fallback={<Loading />}><BillsPanel /></Suspense> },
          { label: "시행", panel: <Suspense fallback={<Loading />}><LawChanges /></Suspense> },
        ]}
      />
      <p className="mt-4 text-xs leading-relaxed text-gray-400">
        출처: 국세청·재정경제부 보도자료, 국민참여입법센터, 열린국회정보, 국가법령정보센터. 제목을 누르면 원문으로 이동해요.
      </p>
    </section>
  );
}

// ───────────────────────── 보도자료 ─────────────────────────

interface PressRow {
  key: string;
  src: "국세청" | "재정경제부";
  title: string;
  dept: string;
  date: string;
  url: string;
}

async function PressPanel() {
  await connection();
  const today = koreaToday();
  const [nts, mofe] = await Promise.allSettled([getNtsPress(), getMofePress(today)]);
  const rows: PressRow[] = [
    ...(nts.status === "fulfilled" ? nts.value.map((p) => ({ key: `n${p.id}`, src: "국세청" as const, ...p })) : []),
    ...(mofe.status === "fulfilled" ? mofe.value.map((p) => ({ key: `m${p.id}`, src: "재정경제부" as const, ...p })) : []),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, PRESS_COUNT);

  if (rows.length === 0) return <Empty>지금은 보도자료를 불러오지 못했어요.</Empty>;
  return (
    <div>
      <ul className="lg:grid lg:grid-cols-2 lg:gap-x-10">
        {rows.map((p, i) => (
          // 휴대폰에서는 4개만, 넓은 화면에서 6개
          <li key={p.key} className={`border-b border-gray-100 ${i >= 4 ? "hidden sm:block" : ""}`}>
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="group block py-3">
              <span className="line-clamp-2 text-[15px] leading-snug text-gray-800 group-hover:text-brand-700">{p.title}</span>
              <span className="mt-1 block text-xs text-gray-400">
                <span className={`font-semibold ${p.src === "국세청" ? "text-gray-500" : "text-brand-700"}`}>{p.src}</span>
                {p.dept && <> · {p.dept}</>} · {dot(p.date)}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-4 text-xs text-gray-500">
        <a href={NTS_PRESS_LIST_URL} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700">
          국세청 전체 &rarr;
        </a>
        <a href={MOFE_LIST_URL} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700">
          재정경제부 전체 &rarr;
        </a>
      </div>
    </div>
  );
}

// ───────────────────────── 개정안 ─────────────────────────

async function BillsPanel() {
  await connection();
  const today = koreaToday();
  const [notices, bills] = await Promise.allSettled([getLegisNotices(), getPassedBills(today, PASSED_DAYS)]);
  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
      <div className="pt-3">
        <Label>정부 입법예고 · 의견 받는 중</Label>
        {notices.status === "rejected" ? (
          <Empty>준비 중이에요.</Empty>
        ) : (
          <NoticeList items={notices.value} today={today} />
        )}
      </div>
      <div className="mt-2 border-t border-gray-100 pt-3 lg:mt-0 lg:border-0">
        <Label>국회 본회의 통과</Label>
        {bills.status === "rejected" ? <Empty>준비 중이에요.</Empty> : <PassedList items={bills.value} />}
      </div>
    </div>
  );
}

function NoticeList({ items, today }: { items: LegisNotice[]; today: string }) {
  const open = items.filter((n) => !n.end || n.end >= today).slice(0, 3);
  if (open.length === 0) return <Empty>지금 의견을 받는 세법 개정안은 없어요.</Empty>;
  return (
    <ul>
      {open.map((n) => (
        <li key={n.id} className="border-b border-gray-100 last:border-0">
          <a href={n.url} target="_blank" rel="noopener noreferrer" className="group block py-2.5">
            <span className="line-clamp-2 text-[15px] leading-snug text-gray-800 group-hover:text-brand-700">{n.title}</span>
            <span className="mt-0.5 block text-xs text-gray-400">
              {n.ministry && <>{n.ministry} · </>}
              {n.end && <span className="text-brand-600">의견 마감 {md(n.end)} (D-{Math.max(0, dday(n.end, today))})</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function PassedList({ items }: { items: PassedBill[] }) {
  const byDate = new Map<string, PassedBill[]>();
  for (const b of items) {
    const list = byDate.get(b.date) ?? [];
    if (!list.some((x) => x.name === b.name)) list.push(b);
    byDate.set(b.date, list);
  }
  const groups = [...byDate.entries()].slice(0, 2);
  if (groups.length === 0) return <Empty>최근 {PASSED_DAYS}일 동안 통과한 세법 개정안이 없어요.</Empty>;
  return (
    <ul>
      {groups.map(([date, bills]) => (
        <li key={date} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 py-2 sm:grid-cols-[76px_minmax(0,1fr)]">
          <span className="whitespace-nowrap text-[15px] font-bold text-brand-600">{md(date)}</span>
          <span className="text-[15px] leading-snug text-gray-800">
            {bills.map((b, i) => (
              <span key={b.id}>
                <a href={b.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand-700">
                  {b.name}
                </a>
                {i < bills.length - 1 && <span className="text-gray-400">, </span>}
              </span>
            ))}
            <span className="text-gray-500"> 개정안</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────── 시행 ─────────────────────────

async function LawChanges() {
  await connection();
  const today = koreaToday();
  let data: { recent: LawChange[]; upcoming: LawChange[] };
  try {
    data = await getLawChanges(today, RECENT_DAYS, UPCOMING_DAYS);
  } catch {
    return <Empty>지금은 법령 정보를 불러오지 못했어요.</Empty>;
  }
  return <LawChangeItems today={today} recent={data.recent} upcoming={data.upcoming} />;
}

const SHOWN_NAMES = 4;

export function LawChangeItems({ today, recent, upcoming }: { today: string; recent: LawChange[]; upcoming: LawChange[] }) {
  const groups = upcomingEffective(upcoming, today, UPCOMING_DAYS).slice(0, 2);
  const latest = [...recent]
    .sort((a, b) => b.promulgatedAt.localeCompare(a.promulgatedAt) || a.name.localeCompare(b.name, "ko"))
    .slice(0, RECENT_COUNT);

  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
      <div className="pt-3">
        <div className="flex items-baseline justify-between">
          <Label>곧 시행</Label>
          <Link href="/tax/changes" className="text-xs text-gray-500 hover:text-brand-700">
            연도별 개정 전체 →
          </Link>
        </div>
        {groups.length === 0 ? (
          <Empty>앞으로 {UPCOMING_DAYS}일 안에 시행되는 개정이 없어요.</Empty>
        ) : (
          <ul>
            {groups.map((g) => {
              const shown = g.laws.slice(0, SHOWN_NAMES);
              const more = g.laws.length - shown.length;
              return (
                <li key={g.date} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 py-2 sm:grid-cols-[76px_minmax(0,1fr)]">
                  <span className="whitespace-nowrap text-[15px] font-bold text-brand-600">
                    {md(g.date)}
                    <span className="ml-1 text-xs font-medium text-gray-400">D-{dday(g.date, today)}</span>
                  </span>
                  <span className="text-[15px] leading-snug text-gray-800">
                    {shown.map((l, i) => (
                      <span key={l.href}>
                        <Link href={l.href} className="hover:text-brand-700">
                          {l.name}
                        </Link>
                        {i < shown.length - 1 && <span className="text-gray-400">, </span>}
                      </span>
                    ))}
                    {more > 0 && <span className="text-gray-500"> 외 {more}개</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-2 border-t border-gray-100 pt-3 lg:mt-0 lg:border-0">
        <Label>최근 공포</Label>
        {latest.length === 0 ? (
          <Empty>최근 {RECENT_DAYS}일 동안 공포된 개정이 없어요.</Empty>
        ) : (
          <ul>
            {latest.map((c, i) => {
              const next = c.effectiveAt.find((d) => d > today);
              const shown = next ?? c.effectiveAt[c.effectiveAt.length - 1];
              return (
                <li
                  key={`${c.lawId}-${c.promulgatedAt}-${c.promulgationNo}`}
                  className={`border-b border-gray-100 last:border-0 ${i >= 3 ? "hidden sm:block" : ""}`}
                >
                  <Link href={c.href} className="group block py-2.5">
                    <span className="block truncate text-[15px] text-gray-800 group-hover:text-brand-700">{c.name}</span>
                    <span className="mt-0.5 block text-xs text-gray-400">
                      {c.kind && <>{c.kind} · </>}공포 {dot(c.promulgatedAt)}
                      {shown && (
                        <>
                          {" · "}
                          {next ? <span className="text-brand-600">시행 {dot(shown)} 예정</span> : <>시행 {dot(shown)}</>}
                        </>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
