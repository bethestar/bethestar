import type { ReactNode } from "react";

/**
 * 사용 시연 장면(실제 화면을 줄인 모형). t는 장면 안 시간(tick)이다.
 *
 * 사실 확인(2026-12-19):
 * - 조문 문구·목차: 국가법령정보센터 현행본. 소득세법(시행 2026.7.1.) 제3장 목차·제89조①3가, 소득세법 시행령(시행 2026.12.3.) 제154조①.
 * - 계산 숫자: 사이트 계산 함수 calcAcq(src/lib/calc/acquisitionTax.ts) 실행값.
 *   개인·매매·주택·취득가액 5억원·1주택·전용 85㎡ 이하 → 취득세 1% 5,000,000 / 지방교육세 0.1% 500,000 / 농특세 비과세 / 합계 5,500,000.
 * - 세무 일정 줄(1.11 원천세, 1.25 부가세 2기 확정): 홈 "다가오는 세무 일정"이 2026-12-19에 보여 준 값.
 * - 버튼·칩 이름: 각 기능 코드(law/SideView·ArticlePrecs·ArticleHistory·ArticleQna·PrintPick·PcToc·LawFind, memo, bookmark,
 *   realty, calc/CalcKit, close, biz, accounts, forms, law/changes)에 쓰인 이름 그대로.
 * - 확인하지 못한 값(판례 수, 공시가격, 다른 글 제목 등)은 숫자·글 대신 회색 막대로 그린다.
 */

export function typed(text: string, t: number, start: number, perTick = 1): string {
  const n = Math.max(0, Math.min(text.length, Math.floor((t - start + 1) * perTick)));
  return text.slice(0, n);
}

/** 눌리는 곳 표시 */
export function Tap({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute -right-1 -bottom-1 flex h-5 w-5">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-60 motion-reduce:hidden" />
      <span className="relative inline-flex h-5 w-5 rounded-full border-2 border-white bg-brand-500 shadow" />
    </span>
  );
}

function Caret({ on }: { on: boolean }) {
  return on ? <span aria-hidden="true" className="ml-px inline-block h-4 w-px animate-pulse bg-gray-900 align-middle motion-reduce:hidden" /> : null;
}

/** 확인하지 않은 글·숫자 자리 */
function Bar({ w = "w-4/5", tone = "bg-gray-200" }: { w?: string; tone?: string }) {
  return <span className={`block h-2 rounded ${w} ${tone}`} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-gray-200 bg-white p-3 ${className}`}>{children}</div>;
}

export function Fade({ on, children, className = "" }: { on: boolean; children: ReactNode; className?: string }) {
  return <div className={`transition-opacity duration-300 ${on ? "opacity-100" : "opacity-0"} ${className}`}>{children}</div>;
}

function Open({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div className={`grid transition-all duration-500 ${on ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
      <div className="overflow-hidden">{children}</div>
    </div>
  );
}

function Chip({ children, on = false, tone = "gray" }: { children: ReactNode; on?: boolean; tone?: "gray" | "amber" }) {
  const base = tone === "amber" ? "border-amber-300 bg-amber-50 text-amber-800" : on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-600";
  return <span className={`relative inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${base}`}>{children}</span>;
}

function Star({ on }: { on: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 transition ${on ? "fill-amber-400 text-amber-400" : "fill-none text-gray-400"}`} stroke="currentColor" strokeWidth="2">
      <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}

function Pencil({ on }: { on: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 ${on ? "text-brand-600" : "text-gray-400"}`} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 20h4L19 9l-4-4L4 16z" />
    </svg>
  );
}

export function Check({ on }: { on: boolean }) {
  return (
    <span className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border transition ${on ? "border-brand-600 bg-brand-600" : "border-gray-300 bg-white"}`}>
      {on && (
        <svg viewBox="0 0 24 24" className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth="3.5">
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
    </span>
  );
}

/* ───────────── 1. 법령 읽기 ───────────── */

const SEARCH_WORD = "1세대1주택";

export function SearchScene({ t }: { t: number }) {
  const word = typed(SEARCH_WORD, t, 3);
  const results = t >= 12;
  const tabs = ["통합", "법령", "판례", "조세심판원", "해석", "커뮤니티"];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-xl border-2 border-brand-500 bg-white px-3 py-2">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-brand-600" fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className="min-w-0 flex-1 truncate text-sm text-gray-900">
          {word || <span className="text-gray-400">법령·판례·커뮤니티 글 검색</span>}
          <Caret on={!results && word.length > 0} />
        </span>
        <span className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold text-white transition ${t >= 10 && t < 12 ? "bg-brand-700" : "bg-brand-600"}`}>
          검색
          <Tap show={t >= 9 && t < 12} />
        </span>
      </div>
      <Fade on={results}>
        <div className="flex gap-1 overflow-hidden">
          {tabs.map((x, i) => (
            <span key={x} className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${i === 0 ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>
              {x}
            </span>
          ))}
        </div>
        <Card className="mt-2">
          <div className="text-[11px] font-semibold text-gray-500">조문</div>
          <div className="mt-1 text-sm font-semibold text-gray-900">
            소득세법 시행령 제154조(<mark className="rounded bg-brand-100 px-0.5 text-gray-900">1세대1주택</mark>의 범위)
          </div>
          {(["판례", "조세심판원", "해석"] as const).map((k, i) => (
            <Fade key={k} on={t >= 14 + i * 2} className="mt-3">
              <div className="text-[11px] font-semibold text-gray-500">{k}</div>
              <div className="mt-1.5 space-y-1">
                <Bar />
                <Bar w="w-3/5" tone="bg-gray-100" />
              </div>
            </Fade>
          ))}
        </Card>
      </Fade>
    </div>
  );
}

export function ExpandScene({ t }: { t: number }) {
  const open = t >= 9;
  return (
    <Card className="text-[13px] leading-relaxed text-gray-800">
      <div className="text-sm font-bold text-gray-900">제89조(비과세 양도소득)</div>
      <p className="mt-1 text-gray-600">① 다음 각 호의 소득에 대해서는 양도소득에 대한 소득세를 과세하지 아니한다. …</p>
      <p className="mt-1 text-gray-600">3. 다음 각 목의 어느 하나에 해당하는 주택 … 의 양도로 발생하는 소득</p>
      <p className="mt-1">
        가. 1세대가 1주택을 보유하는 경우로서{" "}
        <span className={`relative rounded px-0.5 font-medium text-brand-700 underline decoration-brand-300 underline-offset-2 transition ${t >= 5 ? "bg-brand-50" : ""}`}>
          대통령령으로 정하는 요건
          <Tap show={t >= 6 && t < 10} />
        </span>
        을 충족하는 주택
      </p>
      <Open on={open}>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-gray-900">소득세법 시행령 제154조(1세대1주택의 범위) ①</span>
            <span aria-hidden="true" className="text-xs text-gray-400">✕</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-gray-700">
            법 제89조제1항제3호가목에서 &ldquo;대통령령으로 정하는 요건&rdquo;이란 1세대가 양도일 … 현재 국내에 1주택을 보유하고 있는 경우로서 해당 주택의
            보유기간이 2년 … 이상인 것 …을 말한다. …
          </p>
          <p className="mt-1.5 text-[11px] text-gray-500">상자 안 링크도 다시 펼칠 수 있어요.</p>
        </div>
      </Open>
    </Card>
  );
}

export function SideScene({ t }: { t: number }) {
  const on = t >= 6;
  const second = t >= 15;
  const exec = t >= 20;
  const articles = [
    { no: "제89조", title: "비과세 양도소득" },
    { no: "제95조", title: "양도소득금액과 장기보유 특별공제액" },
  ];
  const cur = second ? articles[1] : articles[0];
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-2 text-xs text-gray-600">
        <span>나란히 보기</span>
        <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${on ? "bg-brand-600" : "bg-gray-300"}`}>
          <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${on ? "translate-x-4" : "translate-x-0.5"}`} />
          <Tap show={t >= 3 && t < 7} />
        </span>
      </div>
      <div className={`grid gap-2 transition-all duration-500 ${on ? "grid-cols-2" : "grid-cols-[5rem_1fr]"}`}>
        {!on && (
          <Card className="space-y-1.5 p-2 text-[10px] text-gray-500">
            <div className="font-semibold text-gray-700">목차</div>
            <Bar w="w-full" tone="bg-gray-100" />
            <Bar w="w-4/5" tone="bg-gray-100" />
            <Bar w="w-full" tone="bg-gray-100" />
          </Card>
        )}
        <Card className="space-y-2 p-2.5 text-xs">
          {articles.map((a) => (
            <div key={a.no} className={`rounded-md p-1.5 transition ${a.no === cur.no && on ? "bg-brand-50" : ""}`}>
              <div className="font-semibold text-gray-900">
                {a.no}({a.title})
              </div>
              <div className="mt-1 space-y-1">
                <Bar w="w-full" tone="bg-gray-100" />
                <Bar w="w-3/4" tone="bg-gray-100" />
              </div>
            </div>
          ))}
        </Card>
        {on && (
          <Card className="p-2.5 text-xs">
            <p className="text-[10px] text-gray-500">함께 보기 · 보고 있는 조문을 따라 바뀌어요</p>
            <p className="mt-1 truncate font-semibold text-gray-900">
              {cur.no}({cur.title})
            </p>
            <div className="mt-1.5 flex gap-1">
              <Chip on={!exec}>기본통칙</Chip>
              <Chip on={exec}>집행기준</Chip>
            </div>
            <div className="mt-2 space-y-1.5">
              <Bar w="w-full" />
              <Bar w="w-5/6" tone="bg-gray-100" />
              <Bar w="w-full" />
              <Bar w="w-2/3" tone="bg-gray-100" />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

export function ChipsScene({ t }: { t: number }) {
  const hist = t >= 5 && t < 15;
  const precs = t >= 16;
  return (
    <Card className="text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-bold text-gray-900">제89조(비과세 양도소득)</span>
        <Chip on={precs}>
          판례
          <Tap show={t >= 14 && t < 17} />
        </Chip>
        <Chip on={hist}>
          연혁
          <Tap show={t >= 3 && t < 6} />
        </Chip>
        <Chip>Q&amp;A</Chip>
      </div>
      <Open on={hist}>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
          <div className="font-semibold text-gray-900">개정 이력과 과거 조문</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-gray-500">
            <span className="rounded border border-gray-200 bg-white px-1.5">‹ 이전 판</span>
            <span className="rounded border border-gray-200 bg-white px-1.5">다음 판 ›</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-gray-700">
            … <span className="rounded bg-emerald-100 px-1 text-emerald-800">추가</span> 된 글자와{" "}
            <span className="rounded bg-rose-100 px-1 text-rose-700 line-through">삭제</span> 된 글자를 색으로 보여 줘요.
          </p>
        </div>
      </Open>
      <Open on={precs}>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
          <div className="font-semibold text-gray-900">판례 · 누르면 판시사항이 펼쳐져요</div>
          <div className="mt-2 space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-1">
                <Bar w="w-2/5" />
                <Bar w="w-full" tone="bg-gray-100" />
              </div>
            ))}
          </div>
        </div>
      </Open>
      <p className="mt-2 text-[11px] text-gray-500">
        개정이 예정된 조문에는 <Chip tone="amber">시행예정</Chip> 칩이 붙어요.
      </p>
    </Card>
  );
}

const MEMO = "다음 주 상담 때 보유기간 확인";

export function SaveScene({ t }: { t: number }) {
  const star = t >= 4;
  const memo = t >= 8;
  const pick1 = t >= 17;
  const pick2 = t >= 19;
  const rows = [
    { no: "제89조", title: "비과세 양도소득", picked: pick1 },
    { no: "제95조", title: "양도소득금액과 장기보유 특별공제액", picked: pick2 },
  ];
  return (
    <div className="relative space-y-2 pb-10 text-xs">
      {rows.map((r, i) => (
        <Card key={r.no} className="p-2.5">
          <div className="flex items-center gap-1.5">
            <span className="relative">
              <Check on={r.picked} />
              <Tap show={(i === 0 && t >= 16 && t < 18) || (i === 1 && t >= 18 && t < 20)} />
            </span>
            <span className="min-w-0 truncate font-semibold text-gray-900">
              {r.no}({r.title})
            </span>
            {i === 0 && (
              <>
                <span className="relative">
                  <Star on={star} />
                  <Tap show={t >= 2 && t < 5} />
                </span>
                <span className="relative">
                  <Pencil on={memo} />
                  <Tap show={t >= 6 && t < 9} />
                </span>
              </>
            )}
          </div>
          {i === 0 && (
            <Open on={memo}>
              <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-2 text-gray-800">
                {typed(MEMO, t, 9, 2)}
                <Caret on={memo && t < 15} />
                <div className="mt-1 text-[10px] text-gray-500">나만 보는 메모 · 회원</div>
              </div>
            </Open>
          )}
        </Card>
      ))}
      <Fade on={pick1} className="absolute inset-x-0 bottom-0 flex justify-center">
        <div className="flex items-center gap-1 rounded-full border border-gray-200 bg-white py-1 pl-3 pr-1 shadow-md">
          <span className="font-semibold text-gray-900">{pick2 ? 2 : 1}개 조문</span>
          <span className="px-1.5 text-gray-500">선택 해제</span>
          <span className="rounded-full bg-brand-600 px-2.5 py-1 font-semibold text-white">인쇄·PDF</span>
          <span className="rounded-full border border-brand-600 px-2 py-1 font-semibold text-brand-700">한글</span>
        </div>
      </Fade>
    </div>
  );
}

export function TocScene({ t }: { t: number }) {
  const cur = t < 10 ? "제89조" : "제95조";
  const find = typed("장기보유", t, 14);
  const toc = [
    { kind: "장", label: "제3장 거주자의 양도소득에 대한 납세의무" },
    { kind: "절", label: "제2절 양도소득에 대한 비과세 및 감면" },
    { kind: "조", label: "제89조 비과세 양도소득", no: "제89조" },
    { kind: "조", label: "제90조 양도소득세액의 감면", no: "제90조" },
    { kind: "절", label: "제4절 양도소득금액의 계산" },
    { kind: "조", label: "제94조 양도소득의 범위", no: "제94조" },
    { kind: "조", label: "제95조 양도소득금액과 장기보유 특별공제액", no: "제95조" },
  ];
  return (
    <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-[1fr_1fr]">
      <Card className="p-2.5">
        <div className="flex items-center justify-between text-[10px] text-gray-500">
          <span>목차</span>
          <span>모두 펼치기</span>
        </div>
        <ul className="mt-1.5 space-y-0.5">
          {toc.map((x) => (
            <li
              key={x.label}
              className={`truncate rounded px-1.5 py-0.5 transition ${x.kind === "장" ? "font-semibold text-gray-900" : x.kind === "절" ? "pl-3 text-[11px] text-gray-500" : "pl-5 text-gray-700"} ${x.no === cur ? "bg-brand-50 font-medium text-brand-800" : ""}`}
            >
              {x.label}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-[10px] text-gray-500">읽는 조문을 따라 목차가 움직여요.</p>
      </Card>
      <Card className="p-2.5">
        <div className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-2 py-1">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="min-w-0 flex-1 text-gray-900">{find || <span className="text-gray-400">이 법에서 찾기</span>}</span>
          <span className="text-gray-400">⌃ ⌄</span>
        </div>
        <div className="mt-2 font-semibold text-gray-900">제95조(양도소득금액과 {find.length === 4 ? <mark className="rounded bg-brand-100 px-0.5 text-gray-900">장기보유</mark> : "장기보유"} 특별공제액)</div>
        <div className="mt-1.5 space-y-1">
          <Bar w="w-full" tone="bg-gray-100" />
          <Bar w="w-5/6" tone="bg-gray-100" />
          <Bar w="w-full" tone="bg-gray-100" />
        </div>
        <p className="mt-2 text-[10px] text-gray-500">폰에서는 위쪽에 지금 위치(장 › 조)가 따라오고, 누르면 목차가 올라와요.</p>
      </Card>
    </div>
  );
}

/* ───────────── 2. 계산·조회 ───────────── */

const PRICE_TEXT = "500,000,000";

export function CalcScene({ t }: { t: number }) {
  const price = typed(PRICE_TEXT, t, 3, 2);
  const done = price.length === PRICE_TEXT.length;
  const result = t >= 11;
  const rows = [
    ["취득세", "1%", "5,000,000"],
    ["지방교육세", "0.1%", "500,000"],
    ["농어촌특별세", "비과세", "0"],
  ];
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <Card className="text-xs">
        <div className="font-semibold text-gray-900">취득세 계산기</div>
        <div className="mt-2 text-gray-500">취득 원인</div>
        <div className="mt-1 flex gap-1">
          {["매매", "상속", "증여", "신축"].map((x, i) => (
            <span key={x} className={`rounded-md px-2 py-0.5 ${i === 0 ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>
              {x}
            </span>
          ))}
        </div>
        <div className="mt-2 text-gray-500">취득가액</div>
        <div className={`mt-1 rounded-md border px-2 py-1 text-right tabular-nums text-gray-900 ${done ? "border-gray-300" : "border-brand-500"}`}>
          {price || <span className="text-gray-300">0</span>}
          <Caret on={!done && price.length > 0} />
          <span className="ml-1 text-gray-500">원</span>
        </div>
        <div className="mt-2 text-gray-500">주택 수 · 면적</div>
        <div className="mt-1 text-gray-800">1주택 · 전용 85㎡ 이하</div>
      </Card>
      <Card className={`text-xs transition-opacity duration-300 ${result ? "opacity-100" : "opacity-30"}`}>
        <div className="text-gray-500">내야 할 세금</div>
        <div className="mt-0.5 text-xl font-extrabold tabular-nums text-gray-900">{result ? "5,500,000원" : "–"}</div>
        <table className="mt-2 w-full tabular-nums">
          <tbody>
            {rows.map(([a, b, c]) => (
              <tr key={a} className="border-t border-gray-100">
                <td className="py-1 text-gray-700">{a}</td>
                <td className="py-1 text-right text-gray-500">{b}</td>
                <td className="py-1 text-right text-gray-900">{result ? c : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Fade on={t >= 14} className="mt-2">
          <div className="font-semibold text-gray-900">계산 과정</div>
          <p className="mt-0.5 text-gray-600">세율 = 1% (제11조①8호가목, 6억원 이하)</p>
          <div className="mt-1.5 text-brand-700">근거 조문과 계산 기준 ▸</div>
        </Fade>
      </Card>
    </div>
  );
}

export function RealtyScene({ t }: { t: number }) {
  const addr = typed("대치동 316", t, 2);
  const found = t >= 10;
  const dated = t >= 17;
  const rowsPrice = ["개별공시지가", "공시지가 총액(원)"];
  const rowsZone = ["조정대상지역", "투기과열지구", "투기지역"];
  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center gap-2 rounded-xl border-2 border-brand-500 bg-white px-3 py-2">
        <span className="min-w-0 flex-1 text-sm text-gray-900">
          {addr || <span className="text-gray-400">동 이름과 번지 또는 도로명 주소</span>}
          <Caret on={!found && addr.length > 0} />
        </span>
      </div>
      <Fade on={found}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Card className="p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-900">소재지</span>
              <span className="rounded-md border border-gray-300 px-1.5 text-[10px] text-gray-600">지도</span>
            </div>
            {rowsPrice.map((r) => (
              <div key={r} className="mt-1.5 flex items-center justify-between gap-2">
                <span className="shrink-0 text-gray-600">{r}</span>
                <Bar w="w-16" />
              </div>
            ))}
            {rowsZone.map((r) => (
              <div key={r} className="mt-1.5 flex items-center justify-between gap-2">
                <span className="shrink-0 text-gray-600">{r}</span>
                <Bar w="w-10" tone="bg-gray-100" />
              </div>
            ))}
          </Card>
          <Card className="p-2.5">
            <div className="font-semibold text-gray-900">양도소득세율·장기보유특별공제율</div>
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-gray-600">취득일</span>
              <span className={`rounded border px-1.5 tabular-nums ${dated ? "border-gray-300 text-gray-900" : "border-brand-500 text-gray-400"}`}>{dated ? "2020-05-01" : "날짜"}</span>
            </div>
            {["보유기간", "세율", "장기보유특별공제율(일반)"].map((r) => (
              <div key={r} className="mt-1.5 flex items-center justify-between gap-2">
                <span className="shrink-0 text-gray-600">{r}</span>
                <Fade on={dated}>
                  <Bar w="w-12" />
                </Fade>
              </div>
            ))}
            <p className="mt-2 text-[10px] text-gray-500">취득일을 넣으면 오늘을 양도일로 보고 계산해요.</p>
          </Card>
        </div>
      </Fade>
    </div>
  );
}

export function ToolsScene({ t }: { t: number }) {
  const tools = [
    { label: "근로계약서 작성기", desc: "법정 명시사항·최저임금 점검, 인쇄·한글 저장" },
    { label: "월 마감 도우미", desc: "이번 달 신고·납부·제출 기한과 알림 메일" },
    { label: "사업자 상태 일괄조회", desc: "거래처 계속·휴업·폐업과 과세유형 (회원)" },
    { label: "계정과목·코드 사전", desc: "표준재무상태표·표준손익계산서 코드 검색" },
  ];
  const on = Math.floor(t / 6) % tools.length;
  return (
    <div className="grid grid-cols-2 gap-2 text-xs">
      {tools.map((x, i) => (
        <Card key={x.label} className={`relative p-2.5 transition ${i === on ? "border-brand-400 bg-brand-50/50" : ""}`}>
          <div className="font-semibold text-gray-900">{x.label}</div>
          <p className="mt-1 leading-snug text-gray-600">{x.desc}</p>
          <Tap show={i === on && t % 6 >= 2 && t % 6 < 4} />
        </Card>
      ))}
      <p className="col-span-2 text-[11px] text-gray-500">법령·서식 화면은 인쇄·PDF와 한글(.hwpx) 파일 저장을 지원해요.</p>
    </div>
  );
}

/* ───────────── 3. 묻고 답하기 ───────────── */

export function AskScene({ t }: { t: number }) {
  const write = t >= 7;
  return (
    <div className="relative">
      <div className={`flex flex-wrap items-center gap-1.5 transition-opacity duration-300 ${write ? "opacity-40" : "opacity-100"}`}>
        <span className="rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-medium text-white">결과 복사</span>
        <span className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs text-gray-700">처음 값으로</span>
        <span className={`relative rounded-lg border px-2.5 py-1 text-xs font-medium text-brand-700 transition ${t >= 4 ? "border-brand-500 bg-brand-50" : "border-brand-200"}`}>
          이 계산으로 질문하기
          <Tap show={t >= 3 && t < 7} />
        </span>
      </div>
      <div className={`mt-2.5 rounded-xl border border-gray-200 bg-white p-3 text-xs transition-all duration-500 ${write ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">세무·회계 Q&amp;A</span>
          <span className="text-gray-400">글쓰기</span>
        </div>
        <div className="mt-2 rounded-md border border-gray-200 p-2 leading-relaxed text-gray-700">
          <div>
            궁금한 점: <span className="text-gray-900">{typed("85㎡ 이하라 농특세가 비과세인 게 맞나요?", t, 10, 2)}</span>
            <Caret on={t >= 10 && t < 22} />
          </div>
          <div className="mt-2 text-gray-500">[세무인 취득세 계산기 결과]</div>
          <div className="tabular-nums text-gray-500">취득세 | 1% | 5,000,000</div>
          <div className="tabular-nums text-gray-500">합계 | 1.1% | 5,500,000</div>
        </div>
        <div className="mt-2 text-gray-500">입력값·결과·근거가 본문에 미리 채워집니다. 고치거나 지울 수 있어요.</div>
      </div>
    </div>
  );
}

export function ArticleQnaScene({ t }: { t: number }) {
  const open = t >= 5;
  return (
    <Card className="text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-bold text-gray-900">제89조(비과세 양도소득)</span>
        <Chip>판례</Chip>
        <Chip>연혁</Chip>
        <Chip on={open}>
          Q&amp;A
          <Tap show={t >= 2 && t < 6} />
        </Chip>
      </div>
      <Open on={open}>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
          <div className="font-semibold text-gray-900">이 조문을 근거로 단 세무·회계 Q&amp;A</div>
          <div className="mt-2 space-y-2">
            {[0, 1].map((i) => (
              <Fade key={i} on={t >= 7 + i * 2} className="space-y-1">
                <Bar w="w-3/4" />
                <Bar w="w-1/3" tone="bg-gray-100" />
              </Fade>
            ))}
          </div>
          <Fade on={t >= 12} className="mt-2.5">
            <span className="relative inline-flex rounded-lg border border-brand-500 bg-white px-2.5 py-1 font-medium text-brand-700">
              이 조문으로 질문하기
              <Tap show={t >= 14 && t < 18} />
            </span>
          </Fade>
        </div>
      </Open>
    </Card>
  );
}

/* ───────────── 4. 놓치지 않기 ───────────── */

export function ChangesScene({ t }: { t: number }) {
  const alert = t >= 12;
  return (
    <div className="space-y-2 text-xs">
      <Card className="p-2.5">
        <div className="font-semibold text-gray-900">연도별 세법 개정</div>
        <p className="mt-0.5 text-[11px] text-gray-500">시행일별로 바뀌는 조문과 신설·삭제를 모아 보여 줘요.</p>
        {[0, 1].map((i) => (
          <Fade key={i} on={t >= 2 + i * 2} className="mt-2 flex items-center gap-2">
            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">시행</span>
            <Bar w="w-2/5" />
            <span className="ml-auto text-[10px] text-gray-500">조문</span>
          </Fade>
        ))}
      </Card>
      <Card className={`p-2.5 transition ${alert ? "border-brand-300" : ""}`}>
        <div className="flex items-center gap-1.5">
          <Star on />
          <span className="font-semibold text-gray-900">즐겨찾기 조문 개정 알림</span>
        </div>
        <p className="mt-1 text-gray-600">별표한 조문이 공포되거나 시행예정 개정이 생기면 메일로 알려 줘요.</p>
        <div className="mt-2 flex items-center gap-1.5">
          <span className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-gray-400">받을 이메일</span>
          <span className={`relative rounded-md px-2.5 py-1 font-semibold text-white ${alert ? "bg-brand-700" : "bg-brand-600"}`}>
            알림 신청
            <Tap show={t >= 9 && t < 13} />
          </span>
        </div>
      </Card>
    </div>
  );
}

export function CloseScene({ t }: { t: number }) {
  const items = [
    { d: "1.11", w: "월", label: "12월분 원천세 납부" },
    { d: "1.25", w: "월", label: "부가가치세 2026년 2기 확정신고·납부" },
  ];
  return (
    <div className="space-y-2 text-xs">
      <Card className="p-2.5">
        <div className="font-semibold text-gray-900">월 마감 도우미</div>
        <ul className="mt-1.5 space-y-1.5">
          {items.map((x, i) => {
            const done = t >= 5 + i * 5;
            return (
              <li key={x.d} className="flex items-center gap-2">
                <span className="relative">
                  <Check on={done} />
                  <Tap show={t >= 3 + i * 5 && t < 6 + i * 5} />
                </span>
                <span className="w-9 shrink-0 font-semibold tabular-nums text-brand-700">{x.d}</span>
                <span className={`min-w-0 truncate ${done ? "text-gray-400 line-through" : "text-gray-800"}`}>{x.label}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-[10px] text-gray-500">기한이 토·일요일·공휴일이면 다음 날로 미뤄서 보여 줘요. 체크 표시는 이 브라우저에만 남아요.</p>
      </Card>
      <Fade on={t >= 14}>
        <Card className="flex items-center gap-2 p-2.5">
          <span className="font-semibold text-gray-900">기한 알림 메일</span>
          <span className="text-gray-600">받을 항목과 받을 때를 골라 메일로 받아요.</span>
        </Card>
      </Fade>
    </div>
  );
}
