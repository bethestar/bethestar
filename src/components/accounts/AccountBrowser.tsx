"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ACCOUNTS, SOURCES, accountByCode, displayName, type Account, type Statement } from "@/data/accounts/standardAccounts";
import { CORP_TAX_LAW_HREF, taxLinksFor, type TaxLink } from "@/data/accounts/taxLinks";

const TABS: { id: Statement; label: string }[] = [
  { id: "bs", label: "재무상태표" },
  { id: "is", label: "손익계산서" },
];

const squash = (s: string) => s.replace(/[\sㆍ·.,()「」]/g, "").toLowerCase();

function path(a: Account): string {
  const names: string[] = [];
  let p = a.parent !== undefined ? accountByCode(a.statement, a.parent) : undefined;
  while (p) {
    names.unshift(p.name);
    p = p.parent !== undefined ? accountByCode(p.statement, p.parent) : undefined;
  }
  return names.join(" › ");
}

function TaxLinks({ a }: { a: Account }) {
  // 차감 계정(대손충당금·감가상각누계액 등)은 여러 번 되풀이돼 화면이 어지러우므로 줄마다 달지 않는다.
  const links = a.contra ? [] : taxLinksFor(a.name);
  if (!links.length) return null;
  return <LinkChips links={links} />;
}

function LinkChips({ links }: { links: TaxLink[] }) {
  return (
    <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
      {links.map((l) => (
        <Link
          key={l.anchor}
          href={`${CORP_TAX_LAW_HREF}#${l.anchor}`}
          className="rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 hover:bg-brand-100"
          title={`법인세법 ${l.label}`}
        >
          법인세법 {l.label.split(" ")[0]}
        </Link>
      ))}
    </span>
  );
}

function Row({ a, showPath }: { a: Account; showPath?: boolean }) {
  const pad = showPath ? 0 : Math.max(0, a.level - 1) * 16;
  const head = a.level === 0 && !showPath;
  return (
    <li className="flex items-baseline gap-3 py-1.5" style={{ paddingLeft: pad }}>
      <span className="w-10 shrink-0 text-right font-mono text-sm tabular-nums text-gray-400">{a.code}</span>
      <span className="min-w-0">
        <span className={`${head ? "font-bold text-gray-900" : a.contra ? "text-gray-500" : "text-gray-800"}`}>
          {showPath ? displayName(a) : a.contra ? `(${a.name})` : a.name || "(서식 빈칸)"}
        </span>
        <TaxLinks a={a} />
        {showPath && path(a) && <span className="block text-xs text-gray-400">{path(a)}</span>}
      </span>
    </li>
  );
}

export default function AccountBrowser() {
  const [tab, setTab] = useState<Statement>("bs");
  const [q, setQ] = useState("");

  const list = useMemo(() => ACCOUNTS.filter((a) => a.statement === tab), [tab]);
  const query = q.trim();
  const hits = useMemo(() => {
    if (!query) return [];
    const sq = squash(query);
    const isCode = /^\d+$/.test(query);
    return ACCOUNTS.filter((a) => (isCode ? String(a.code) === query : squash(a.name).includes(sq)));
  }, [query]);
  const hitLinks = useMemo(() => {
    const out: TaxLink[] = [];
    for (const a of hits) for (const l of taxLinksFor(a.name)) if (!out.includes(l)) out.push(l);
    return out;
  }, [hits]);

  // 대분류(level 0)별로 묶는다. 합계·손익 줄은 하위 계정 없이 한 줄로 보인다.
  const groups = useMemo(() => {
    const out: { head: Account; rows: Account[] }[] = [];
    for (const a of list) {
      if (a.level === 0) out.push({ head: a, rows: [] });
      else out.at(-1)?.rows.push(a);
    }
    return out;
  }, [list]);

  return (
    <div>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="계정과목 이름이나 코드 (예: 기업업무추진비, 85)"
        className="w-full rounded-xl border border-gray-300 px-4 py-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        aria-label="계정과목 검색"
      />

      {query ? (
        <section className="mt-5">
          {hitLinks.length > 0 && (
            <p className="mb-2 text-sm text-gray-600">
              관련 조문
              <LinkChips links={hitLinks} />
            </p>
          )}
          <p className="text-sm text-gray-500">{hits.length ? `${hits.length}개 찾음` : "찾는 계정과목이 없어요. 서식에 없는 계정은 비슷한 항목의 \"기타\"란에 적어요."}</p>
          {(["bs", "is"] as Statement[]).map((s) => {
            const rows = hits.filter((a) => a.statement === s);
            if (!rows.length) return null;
            return (
              <div key={s} className="mt-4">
                <h2 className="text-sm font-semibold text-gray-700">{SOURCES[s].title}</h2>
                <ul className="mt-1 divide-y divide-gray-100">
                  {rows.map((a) => (
                    <Row key={`${s}${a.code}`} a={a} showPath />
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      ) : (
        <>
          <div className="mt-5 flex gap-2" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === t.id ? "bg-brand-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {groups.map((g) =>
              g.rows.length ? (
                <details key={g.head.code} className="rounded-xl border border-gray-200 bg-white">
                  <summary className="flex cursor-pointer items-baseline gap-3 px-4 py-3">
                    <span className="w-10 shrink-0 text-right font-mono text-sm tabular-nums text-gray-400">{g.head.code}</span>
                    <span className="font-semibold text-gray-900">{g.head.name}</span>
                    <span className="ml-auto text-xs text-gray-400">{g.rows.length}개</span>
                  </summary>
                  <ul className="border-t border-gray-100 px-4 py-2">
                    {g.rows.map((a) => (
                      <Row key={a.code} a={a} />
                    ))}
                  </ul>
                </details>
              ) : (
                <div key={g.head.code} className="flex items-baseline gap-3 rounded-xl bg-gray-50 px-4 py-3">
                  <span className="w-10 shrink-0 text-right font-mono text-sm tabular-nums text-gray-400">{g.head.code}</span>
                  <span className="font-semibold text-gray-700">{g.head.name}</span>
                </div>
              ),
            )}
          </div>
        </>
      )}
    </div>
  );
}
