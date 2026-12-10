import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  getLawChanges,
  getNtsPress,
  NTS_PRESS_LIST_URL,
  upcomingEffective,
  type LawChange,
  type PressItem,
} from "@/lib/taxNews";

// 홈 화면 "세무 소식": 국세청 보도자료(제목·링크만) + 세법 개정·시행(국가법령정보센터).
// 언론 기사는 저작권 때문에 쓰지 않는다. 보도자료 본문은 옮기지 않고 국세청 글로 보낸다.

const PRESS_COUNT = 6;
const RECENT_DAYS = 90;
const UPCOMING_DAYS = 60;
const RECENT_COUNT = 5;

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

export default function TaxNews() {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
      <h2 className="text-lg font-extrabold text-gray-900">세무 소식</h2>
      <div className="mt-3 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-10">
        <div>
          <div className="flex items-baseline justify-between border-b border-gray-900 pb-2">
            <h3 className="text-[15px] font-bold text-gray-900">국세청 보도자료</h3>
            <a
              href={NTS_PRESS_LIST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-gray-500 hover:text-brand-700"
            >
              더 보기 &rarr;
            </a>
          </div>
          <Suspense fallback={<ul className="min-h-[300px]" />}>
            <PressList />
          </Suspense>
        </div>
        <div>
          <div className="flex items-baseline justify-between border-b border-gray-900 pb-2">
            <h3 className="text-[15px] font-bold text-gray-900">세법 개정·시행</h3>
            <Link href="/tax" className="text-sm text-gray-500 hover:text-brand-700">
              법령 &rarr;
            </Link>
          </div>
          <Suspense fallback={<div className="min-h-[300px]" />}>
            <LawChanges />
          </Suspense>
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-gray-400">
        출처: 국세청 누리집 보도자료, 국가법령정보센터. 보도자료는 국세청 원문으로, 법령은 세무인 법령 본문으로 이동해요.
      </p>
    </section>
  );
}

async function PressList() {
  await connection();
  let items: PressItem[];
  try {
    items = (await getNtsPress()).slice(0, PRESS_COUNT);
  } catch {
    return <Unavailable href={NTS_PRESS_LIST_URL} label="국세청 보도자료 바로 가기" external />;
  }
  return <PressItems items={items} />;
}

export function PressItems({ items }: { items: PressItem[] }) {
  return (
    <ul>
      {items.map((p, i) => (
        // 휴대폰에서는 4개만(화면이 길어지지 않게), 넓은 화면에서 6개
        <li key={p.id} className={`border-b border-gray-100 last:border-0 ${i >= 4 ? "hidden sm:block" : ""}`}>
          <a href={p.url} target="_blank" rel="noopener noreferrer" className="group block py-3">
            <span className="line-clamp-2 text-[15px] leading-snug text-gray-800 group-hover:text-brand-700">
              {p.title}
            </span>
            <span className="mt-1 block text-xs text-gray-400">
              {p.dept && <>{p.dept} · </>}
              {dot(p.date)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

async function LawChanges() {
  await connection();
  const today = koreaToday();
  let data: { recent: LawChange[]; upcoming: LawChange[] };
  try {
    data = await getLawChanges(today, RECENT_DAYS, UPCOMING_DAYS);
  } catch {
    return <Unavailable href="/tax" label="세법 보러 가기" />;
  }
  return <LawChangeItems today={today} recent={data.recent} upcoming={data.upcoming} />;
}

function KindBadge({ kind }: { kind: string }) {
  const other = kind.startsWith("타법");
  return (
    <span
      className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
        other ? "bg-gray-100 text-gray-500" : "bg-brand-50 text-brand-700"
      }`}
    >
      {kind || "개정"}
    </span>
  );
}

export function LawChangeItems({ today, recent, upcoming }: { today: string; recent: LawChange[]; upcoming: LawChange[] }) {
  const groups = upcomingEffective(upcoming, today, UPCOMING_DAYS).slice(0, 2);
  const latest = [...recent]
    .sort((a, b) => b.promulgatedAt.localeCompare(a.promulgatedAt) || a.name.localeCompare(b.name, "ko"))
    .slice(0, RECENT_COUNT);

  return (
    <div>
      {groups.length > 0 && (
        <div className="pt-3">
          <div className="mb-1 text-xs font-semibold text-gray-500">곧 시행</div>
          <ul>
            {groups.map((g) => (
              <li key={g.date} className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 py-2 sm:grid-cols-[76px_minmax(0,1fr)]">
                <span className="whitespace-nowrap text-[15px] font-bold text-brand-600">
                  {md(g.date)}
                  <span className="ml-1 text-xs font-medium text-gray-400">D-{dday(g.date, today)}</span>
                </span>
                <span className="flex flex-wrap gap-x-2 gap-y-1 text-[15px] leading-snug text-gray-800">
                  {g.laws.map((l, i) => (
                    <Link key={l.href} href={l.href} className="hover:text-brand-700">
                      {l.name}
                      {i < g.laws.length - 1 && <span className="text-gray-300">,</span>}
                    </Link>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={groups.length > 0 ? "mt-2 border-t border-gray-100 pt-3" : "pt-3"}>
        <div className="mb-1 text-xs font-semibold text-gray-500">최근 공포</div>
        {latest.length === 0 ? (
          <p className="py-3 text-sm text-gray-400">최근 {RECENT_DAYS}일 동안 공포된 개정이 없어요.</p>
        ) : (
          <ul>
            {latest.map((c) => {
              const next = c.effectiveAt.find((d) => d > today);
              const shown = next ?? c.effectiveAt[c.effectiveAt.length - 1];
              return (
                <li key={`${c.lawId}-${c.promulgatedAt}-${c.promulgationNo}`} className="border-b border-gray-100 last:border-0">
                  <Link href={c.href} className="group block py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] text-gray-800 group-hover:text-brand-700">{c.name}</span>
                      <KindBadge kind={c.kind} />
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-400">
                      공포 {dot(c.promulgatedAt)}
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

function Unavailable({ href, label, external }: { href: string; label: string; external?: boolean }) {
  const cls = "mt-3 inline-block text-sm font-medium text-brand-700 hover:underline";
  return (
    <div className="py-6 text-sm text-gray-500">
      지금은 목록을 불러오지 못했어요.
      <br />
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
          {label} &rarr;
        </a>
      ) : (
        <Link href={href} className={cls}>
          {label} &rarr;
        </Link>
      )}
    </div>
  );
}
