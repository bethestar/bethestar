"use client";

import { useState } from "react";

/** 자주 찾는 서식은 처음에 이만큼만 보여 준다. */
const FREQUENT_FIRST = 8;

export interface FormItem {
  key: string;
  label: string; // [별지 제40호서식]
  title: string;
  source: string; // 소득세법 시행규칙
  pdfUrl: string;
  fileUrl: string;
}

/**
 * 양식 화면: 검색칸 → (검색 전) 자주 찾는 서식 + 법령별 접힌 전체 목록 / (검색 중) 찾은 서식만.
 * 삭제된 서식은 서버에서 미리 뺀다.
 */
export default function FormsBrowser({
  groups,
  frequent,
  frequentSource,
}: {
  groups: { source: string; items: FormItem[] }[];
  /** 국세청 자주찾는서식과 짝이 맞은 서식 */
  frequent: FormItem[];
  frequentSource?: { label: string; url: string };
}) {
  const [q, setQ] = useState("");
  const [moreFrequent, setMoreFrequent] = useState(false);
  const shownFrequent = moreFrequent ? frequent : frequent.slice(0, FREQUENT_FIRST);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  const found =
    words.length === 0
      ? []
      : groups
          .flatMap((g) => g.items)
          .filter((f) => {
            const hay = `${f.label} ${f.title}`.toLowerCase().replace(/\s+/g, "");
            return words.every((w) => hay.includes(w));
          });

  return (
    <div>
      <div className="relative mb-8">
        <svg className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
        </svg>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`서식 이름이나 번호로 찾기 (전체 ${total}건)`}
          className="w-full rounded-xl border border-gray-200 py-3 pl-12 pr-4 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        />
      </div>

      {words.length > 0 ? (
        <section>
          <p className="mb-3 text-sm text-gray-500">
            찾은 서식 <span className="font-semibold text-gray-900">{found.length}</span>건
          </p>
          {found.length > 0 ? <FormRows items={found} showSource={groups.length > 1} /> : <Empty text="맞는 서식이 없어요. 다른 낱말로 찾아 보세요." />}
        </section>
      ) : (
        <>
          {frequent.length > 0 && (
            <section className="mb-10">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-bold text-gray-900">자주 찾는 서식</h2>
                {frequentSource && (
                  <a href={frequentSource.url} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-400 hover:text-brand-700">
                    기준: {frequentSource.label}
                  </a>
                )}
              </div>
              <FormRows items={shownFrequent} showSource={groups.length > 1} />
              {frequent.length > FREQUENT_FIRST && (
                <button
                  type="button"
                  onClick={() => setMoreFrequent((v) => !v)}
                  className="mt-2 w-full rounded-lg py-2 text-sm text-gray-500 hover:bg-gray-50 hover:text-brand-700"
                >
                  {moreFrequent ? "접기" : `${frequent.length - FREQUENT_FIRST}건 더 보기`}
                </button>
              )}
            </section>
          )}

          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900">전체 서식</h2>
            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {groups
                .filter((g) => g.items.length > 0)
                .map((g) => (
                  <details key={g.source} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
                      <span className="font-medium text-gray-800">{g.source}</span>
                      <span className="flex items-center gap-2 text-gray-400">
                        {g.items.length}건
                        <svg className="h-4 w-4 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </span>
                    </summary>
                    <div className="border-t border-gray-100 p-2">
                      <FormRows items={g.items} bare />
                    </div>
                  </details>
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function FormRows({ items, showSource, bare }: { items: FormItem[]; showSource?: boolean; bare?: boolean }) {
  return (
    <ul className={bare ? "divide-y divide-gray-100" : "divide-y divide-gray-100 rounded-xl border border-gray-200"}>
      {items.map((f) => (
        <li key={f.key} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="line-clamp-1 text-sm text-gray-800" title={f.title}>
              {f.title.replace(/[[\]]/g, "")}
            </p>
            <p className="mt-0.5 text-xs text-gray-400">
              {showSource ? `${f.source} ` : ""}
              {f.label.replace(/^\[|\]$/g, "")}
            </p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {f.pdfUrl && <FileLink href={f.pdfUrl} label="PDF" />}
            {f.fileUrl && <FileLink href={f.fileUrl} label="HWP" />}
          </div>
        </li>
      ))}
    </ul>
  );
}

function FileLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded-md border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:border-brand-300 hover:text-brand-700"
    >
      {label}
    </a>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-500">{text}</p>;
}
