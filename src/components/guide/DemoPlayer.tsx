"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

/**
 * 첫 방문자용 사용 시연. 실제 화면을 줄인 모형이 저절로 움직인다(동영상 없이 HTML로 그림).
 * - 모형 속 조문은 국가법령정보센터 현행본 문구 그대로 줄여 옮겼다(2026-12-19 확인):
 *   소득세법 제89조①3가(시행 2026.7.1.), 소득세법 시행령 제154조①(시행 2026.12.3.).
 * - 계산 숫자는 사이트 계산 함수 calcAcq(src/lib/calc/acquisitionTax.ts)로 돌린 값이다:
 *   개인·매매·주택·취득가액 5억원·1주택·전용 85㎡ 이하 → 취득세 1% 5,000,000 / 지방교육세 0.1% 500,000 / 농특세 비과세 / 합계 5,500,000.
 * - 움직임 줄이기 설정이면 애니메이션 없이 마지막 장면을 보여 준다.
 */

const TICK_MS = 380;

type Step = {
  id: string;
  label: string;
  title: string;
  desc: string;
  href: string;
  cta: string;
  /** 한 번 도는 데 걸리는 tick 수(끝나면 잠깐 멈췄다가 처음부터) */
  ticks: number;
  render: (t: number) => ReactNode;
};

const SEARCH_WORD = "1세대1주택";
const PRICE_TEXT = "500,000,000";

function typed(text: string, t: number, start: number, perTick = 1): string {
  const n = Math.max(0, Math.min(text.length, Math.floor((t - start + 1) * perTick)));
  return text.slice(0, n);
}

/** 눌리는 곳 표시: 손가락 대신 작은 원이 퍼진다 */
function Tap({ show }: { show: boolean }) {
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

/* ① 검색 */
function SearchMock({ t }: { t: number }) {
  const word = typed(SEARCH_WORD, t, 3);
  const pressed = t >= 10 && t < 12;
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
        <span className={`relative rounded-lg px-2.5 py-1 text-xs font-semibold text-white transition ${pressed ? "bg-brand-700" : "bg-brand-600"}`}>
          검색
          <Tap show={t >= 9 && t < 12} />
        </span>
      </div>
      <div className={`transition-opacity duration-300 ${results ? "opacity-100" : "opacity-0"}`}>
        <div className="flex gap-1 overflow-hidden">
          {tabs.map((x, i) => (
            <span key={x} className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${i === 0 ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>
              {x}
            </span>
          ))}
        </div>
        <div className="mt-2 rounded-xl border border-gray-200 bg-white p-3">
          <div className="text-[11px] font-semibold text-gray-500">조문</div>
          <div className="mt-1 text-sm font-semibold text-gray-900">
            소득세법 시행령 제154조(<mark className="rounded bg-brand-100 px-0.5 text-gray-900">1세대1주택</mark>의 범위)
          </div>
          {(["판례", "조세심판원", "해석"] as const).map((k, i) => (
            <div key={k} className={`mt-3 transition-opacity duration-300 ${t >= 14 + i * 2 ? "opacity-100" : "opacity-0"}`}>
              <div className="text-[11px] font-semibold text-gray-500">{k}</div>
              <div className="mt-1.5 h-2 w-4/5 rounded bg-gray-200" />
              <div className="mt-1 h-2 w-3/5 rounded bg-gray-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ② 조문 속 인용 펼치기 */
function LawMock({ t }: { t: number }) {
  const hover = t >= 5;
  const open = t >= 9;
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 text-[13px] leading-relaxed text-gray-800">
      <div className="text-sm font-bold text-gray-900">제89조(비과세 양도소득)</div>
      <p className="mt-1 text-gray-600">① 다음 각 호의 소득에 대해서는 양도소득에 대한 소득세를 과세하지 아니한다. …</p>
      <p className="mt-1 text-gray-600">3. 다음 각 목의 어느 하나에 해당하는 주택 … 의 양도로 발생하는 소득</p>
      <p className="mt-1">
        가. 1세대가 1주택을 보유하는 경우로서{" "}
        <span className={`relative rounded px-0.5 font-medium text-brand-700 underline decoration-brand-300 underline-offset-2 transition ${hover ? "bg-brand-50" : ""}`}>
          대통령령으로 정하는 요건
          <Tap show={t >= 6 && t < 10} />
        </span>
        을 충족하는 주택
      </p>
      <div
        className={`grid transition-all duration-500 ${open ? "mt-2 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
        aria-hidden={!open}
      >
        <div className="overflow-hidden">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-gray-900">소득세법 시행령 제154조(1세대1주택의 범위) ①</span>
              <span aria-hidden="true" className="text-xs text-gray-400">✕</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-gray-700">
              법 제89조제1항제3호가목에서 &ldquo;대통령령으로 정하는 요건&rdquo;이란 1세대가 양도일 … 현재 국내에 1주택을 보유하고 있는 경우로서 해당
              주택의 보유기간이 2년 … 이상인 것 …을 말한다. …
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ③ 계산기 */
function CalcMock({ t }: { t: number }) {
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
      <div className="rounded-xl border border-gray-200 bg-white p-3 text-xs">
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
      </div>
      <div className={`rounded-xl border border-gray-200 bg-white p-3 text-xs transition-opacity duration-300 ${result ? "opacity-100" : "opacity-30"}`}>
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
        <div className={`mt-2 transition-opacity duration-300 ${t >= 14 ? "opacity-100" : "opacity-0"}`}>
          <div className="font-semibold text-gray-900">계산 과정</div>
          <p className="mt-0.5 text-gray-600">세율 = 1% (제11조①8호가목, 6억원 이하)</p>
          <div className="mt-1.5 text-brand-700">근거 조문과 계산 기준 ▸</div>
        </div>
      </div>
    </div>
  );
}

/* ④ 계산 결과로 질문 */
function AskMock({ t }: { t: number }) {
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
      <div
        className={`mt-2.5 rounded-xl border border-gray-200 bg-white p-3 text-xs transition-all duration-500 ${write ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
        aria-hidden={!write}
      >
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">세무 Q&amp;A</span>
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

export const DEMO_STEPS: Step[] = [
  {
    id: "search",
    label: "검색",
    title: "찾고 싶은 말을 그대로 검색하세요",
    desc: "조문·판례·조세심판원·해석·커뮤니티 글을 한 번에 찾아 분야별로 나눠 보여 줍니다.",
    href: "/search?q=1%EC%84%B8%EB%8C%801%EC%A3%BC%ED%83%9D",
    cta: "직접 검색해 보기",
    ticks: 26,
    render: (t) => <SearchMock t={t} />,
  },
  {
    id: "law",
    label: "조문 펼치기",
    title: "\u201C대통령령으로 정하는\u201D을 누르면 그 자리에서 펼쳐져요",
    desc: "시행령·시행규칙으로 창을 옮기지 않고, 위임된 조문과 인용된 조문을 본문 안에서 바로 읽습니다.",
    href: "/tax/income-tax",
    cta: "소득세법에서 해 보기",
    ticks: 24,
    render: (t) => <LawMock t={t} />,
  },
  {
    id: "calc",
    label: "계산기",
    title: "세액과 계산 과정, 근거 조문까지",
    desc: "숫자만 넣으면 세액이 바로 나오고, 어떤 세율·산식을 썼는지와 근거 조문을 함께 보여 줍니다.",
    href: "/calculator/acquisition-tax-calc",
    cta: "취득세 계산기 열기",
    ticks: 26,
    render: (t) => <CalcMock t={t} />,
  },
  {
    id: "ask",
    label: "질문하기",
    title: "막히면 계산 결과 그대로 동료에게 물어보세요",
    desc: "\u201C이 계산으로 질문하기\u201D를 누르면 세무 Q&A 글쓰기에 입력값과 결과가 채워집니다.",
    href: "/community/qna",
    cta: "세무 Q&A 둘러보기",
    ticks: 30,
    render: (t) => <AskMock t={t} />,
  },
];

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCE_QUERY);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCE_QUERY).matches,
    () => false,
  );
}

const HOLD_TICKS = 8; // 마지막 장면에서 멈춰 있는 시간

type Props = {
  /** 마지막 단계에서 "시작하기"를 눌렀을 때(창으로 띄웠을 때만) */
  onFinish?: () => void;
  /** 키보드 ←/→로 단계 이동 */
  keyboard?: boolean;
};

export default function DemoPlayer({ onFinish, keyboard = false }: Props) {
  const [i, setI] = useState(0);
  const [t, setT] = useState(0);
  const reduced = useReducedMotion();
  const step = DEMO_STEPS[i];

  const go = useCallback((n: number) => {
    setI(Math.max(0, Math.min(DEMO_STEPS.length - 1, n)));
    setT(0);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setT((x) => (x + 1) % (DEMO_STEPS[i].ticks + HOLD_TICKS)), TICK_MS);
    return () => window.clearInterval(id);
  }, [i, reduced]);

  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboard, i, go]);

  const shownT = reduced ? step.ticks : t;
  const last = i === DEMO_STEPS.length - 1;

  return (
    <div>
      {/* 단계 표시: 누르면 그 단계로 */}
      <div className="flex gap-1.5" role="tablist" aria-label="시연 단계">
        {DEMO_STEPS.map((s, n) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={n === i}
            onClick={() => go(n)}
            className={`min-w-0 flex-1 rounded-lg px-1 py-1.5 text-center text-xs font-medium transition ${
              n === i ? "bg-brand-50 text-brand-700" : "text-gray-500 hover:bg-gray-50"
            }`}
          >
            <span className="tabular-nums">{n + 1}</span> <span className="truncate">{s.label}</span>
            <span className="mt-1 block h-0.5 overflow-hidden rounded-full bg-gray-100">
              <span
                className="block h-full bg-brand-500 transition-[width] duration-300 ease-linear"
                style={{ width: n < i ? "100%" : n === i ? `${Math.min(100, (shownT / step.ticks) * 100)}%` : "0%" }}
              />
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4" role="tabpanel" aria-label={`${i + 1}단계 ${step.label}`}>
        <h3 className="text-base font-bold text-gray-900 sm:text-lg">{step.title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{step.desc}</p>
        {/* 모형 화면: 장식용이라 읽기 도구에는 설명만 읽힌다 */}
        <div className="mt-3 min-h-[248px] rounded-2xl bg-gray-50 p-3 sm:p-4" aria-hidden="true">
          {step.render(shownT)}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Link href={step.href} onClick={onFinish} className="text-sm font-medium text-brand-700 hover:underline">
          {step.cta} &rarr;
        </Link>
        <div className="ml-auto flex gap-2">
          {i > 0 && (
            <button type="button" onClick={() => go(i - 1)} className="min-h-10 rounded-xl border border-gray-300 px-3.5 text-sm text-gray-700 hover:bg-gray-50">
              이전
            </button>
          )}
          {!last ? (
            <button type="button" onClick={() => go(i + 1)} className="min-h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
              다음
            </button>
          ) : onFinish ? (
            <button type="button" onClick={onFinish} className="min-h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
              시작하기
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
