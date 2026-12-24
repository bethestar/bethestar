"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArticleQnaScene,
  AskScene,
  CalcScene,
  ChangesScene,
  ChipsScene,
  CloseScene,
  ExpandScene,
  RealtyScene,
  SaveScene,
  SearchScene,
  SideScene,
  TocScene,
  ToolsScene,
} from "./DemoScenes";

/**
 * 첫 방문자용 사용 시연. 실제 화면을 줄인 모형(DemoScenes)이 저절로 움직인다(동영상 없이 HTML로 그림).
 * 장 4개(법령 읽기·계산·조회·묻고 답하기·놓치지 않기) 안에 장면이 있다. 위에는 장 탭만, 장 안에서는 점으로 넘긴다.
 * 움직임 줄이기 설정이면 애니메이션 없이 마지막 장면을 보여 준다.
 */

const TICK_MS = 380;

export type Scene = {
  id: string;
  label: string;
  title: string;
  desc: string;
  /** 직접 해 보기 링크(없으면 링크를 그리지 않음) */
  href?: string;
  cta?: string;
  /** 한 번 도는 데 걸리는 tick 수(끝나면 잠깐 멈췄다가 처음부터) */
  ticks: number;
  /** PC에서만 되는 기능 */
  pcOnly?: boolean;
  render: (t: number) => ReactNode;
};

export type Chapter = { id: string; label: string; scenes: Scene[] };

const LAW = "/tax/income-tax";

export const DEMO_CHAPTERS: Chapter[] = [
  {
    id: "law",
    label: "법령 읽기",
    scenes: [
      {
        id: "search",
        label: "검색",
        title: "찾고 싶은 말을 그대로 검색하세요",
        desc: "조문·판례·조세심판원·해석·커뮤니티 글을 한 번에 찾아 분야별로 나눠 보여 줍니다.",
        href: "/search?q=1%EC%84%B8%EB%8C%801%EC%A3%BC%ED%83%9D",
        cta: "직접 검색해 보기",
        ticks: 22,
        render: (t) => <SearchScene t={t} />,
      },
      {
        id: "expand",
        label: "조문 펼치기",
        title: "\u201C대통령령으로 정하는\u201D을 누르면 그 자리에서 펼쳐져요",
        desc: "위임 문구와 인용된 조문(제20조, 「법인세법」 제52조 등)을 누르면 창을 옮기지 않고 본문 안에서 바로 읽습니다.",
        href: LAW,
        cta: "소득세법에서 해 보기",
        ticks: 20,
        render: (t) => <ExpandScene t={t} />,
      },
      {
        id: "side",
        label: "나란히 보기",
        pcOnly: true,
        title: "조문 옆에 기본통칙·집행기준을 나란히",
        desc: "\u201C나란히 보기\u201D를 켜면 오른쪽 칸에 지금 읽는 조문의 기본통칙·집행기준이 뜨고, 스크롤하면 따라 바뀝니다.",
        href: LAW,
        cta: "소득세법에서 켜 보기",
        ticks: 26,
        render: (t) => <SideScene t={t} />,
      },
      {
        id: "chips",
        label: "판례·연혁",
        title: "조문 제목 옆 칩으로 판례와 개정 이력까지",
        desc: "\u201C판례\u201D는 이 조문을 참조한 판례를, \u201C연혁\u201D은 과거 판 조문과 바뀐 글자를 그 자리에서 보여 줍니다.",
        href: LAW,
        cta: "소득세법에서 해 보기",
        ticks: 24,
        render: (t) => <ChipsScene t={t} />,
      },
      {
        id: "save",
        label: "별·메모·인쇄",
        title: "자주 보는 조문은 별표, 메모, 골라서 인쇄",
        desc: "별표한 조문과 메모는 내 정보에 모이고(회원), 조문 앞 체크로 필요한 조문만 인쇄·PDF·한글 파일로 저장합니다.",
        href: LAW,
        cta: "소득세법에서 해 보기",
        ticks: 24,
        render: (t) => <SaveScene t={t} />,
      },
      {
        id: "toc",
        label: "목차·찾기",
        title: "목차가 읽는 곳을 따라오고, 법 안에서 바로 찾기",
        desc: "목차는 읽는 장·절만 펼쳐지고, \u201C이 법에서 찾기\u201D로 낱말이 든 조문을 차례로 찾아갑니다.",
        href: LAW,
        cta: "소득세법에서 해 보기",
        ticks: 22,
        render: (t) => <TocScene t={t} />,
      },
    ],
  },
  {
    id: "calc",
    label: "계산·조회",
    scenes: [
      {
        id: "calc",
        label: "계산기",
        title: "세액과 계산 과정, 근거 조문까지",
        desc: "숫자만 넣으면 세액이 바로 나오고, 어떤 세율·산식을 썼는지와 근거 조문을 함께 보여 줍니다.",
        href: "/calculator/acquisition-tax-calc",
        cta: "취득세 계산기 열기",
        ticks: 22,
        render: (t) => <CalcScene t={t} />,
      },
      {
        id: "realty",
        label: "부동산 정보",
        title: "주소 하나로 공시가격·규제지역·세율",
        desc: "공시가격, 조정대상지역·투기과열지구·투기지역을 한 화면에 보여 주고, 취득일을 넣으면 보유기간·세율·장기보유특별공제율이 나옵니다.",
        href: "/realty",
        cta: "부동산 정보 열기",
        ticks: 24,
        render: (t) => <RealtyScene t={t} />,
      },
      {
        id: "tools",
        label: "양식·실무 도구",
        title: "매달 쓰는 실무 도구",
        desc: "근로계약서 작성, 월 마감 기한, 거래처 사업자 상태, 계정과목 코드를 한곳에서 해결합니다.",
        href: "/calculator",
        cta: "계산기·도구 보기",
        ticks: 24,
        render: (t) => <ToolsScene t={t} />,
      },
    ],
  },
  {
    id: "ask",
    label: "묻고 답하기",
    scenes: [
      {
        id: "ask",
        label: "계산으로 질문",
        title: "막히면 계산 결과 그대로 동료에게 물어보세요",
        desc: "\u201C이 계산으로 질문하기\u201D를 누르면 세무·회계 Q&A 글쓰기에 입력값과 결과가 채워집니다.",
        href: "/community/qna",
        cta: "세무·회계 Q&A 둘러보기",
        ticks: 26,
        render: (t) => <AskScene t={t} />,
      },
      {
        id: "qna",
        label: "조문별 Q&A",
        title: "조문마다 달린 Q&A를 바로 확인",
        desc: "조문 옆 \u201CQ&A\u201D 칩에 그 조문을 근거로 단 글이 모이고, \u201C이 조문으로 질문하기\u201D로 바로 물을 수 있어요.",
        href: LAW,
        cta: "소득세법에서 해 보기",
        ticks: 20,
        render: (t) => <ArticleQnaScene t={t} />,
      },
    ],
  },
  {
    id: "alert",
    label: "놓치지 않기",
    scenes: [
      {
        id: "changes",
        label: "개정 알림",
        title: "바뀌는 조문을 미리, 별표한 조문은 메일로",
        desc: "연도별 세법 개정을 시행일별로 보고, 즐겨찾기한 조문에 개정이 생기면 메일로 받습니다.",
        href: "/tax/changes",
        cta: "연도별 개정 보기",
        ticks: 18,
        render: (t) => <ChangesScene t={t} />,
      },
      {
        id: "close",
        label: "월 마감",
        title: "이번 달 기한은 월 마감 도우미로",
        desc: "원천세·부가세 등 신고·납부 기한을 공휴일까지 반영해 모아 보고, 끝낸 일은 체크합니다.",
        href: "/close",
        cta: "월 마감 도우미 열기",
        ticks: 20,
        render: (t) => <CloseScene t={t} />,
      },
    ],
  },
];

const flatten = (chapters: Chapter[]) => chapters.flatMap((c, ci) => c.scenes.map((s, si) => ({ ...s, ci, si })));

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
  /** 보여 줄 장(없으면 홈 첫 방문 시연) */
  chapters?: Chapter[];
};

export default function DemoPlayer({ onFinish, keyboard = false, chapters = DEMO_CHAPTERS }: Props) {
  const flat = useMemo(() => flatten(chapters), [chapters]);
  const [i, setI] = useState(0);
  const [t, setT] = useState(0);
  const reduced = useReducedMotion();
  const step = flat[i];
  const chapter = chapters[step.ci];

  const go = useCallback((n: number) => {
    setI(Math.max(0, Math.min(flat.length - 1, n)));
    setT(0);
  }, [flat.length]);
  const goChapter = (ci: number) => go(flat.findIndex((s) => s.ci === ci));

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setT((x) => (x + 1) % (flat[i].ticks + HOLD_TICKS)), TICK_MS);
    return () => window.clearInterval(id);
  }, [i, reduced, flat]);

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
  const last = i === flat.length - 1;
  const sceneShare = Math.min(1, shownT / step.ticks);

  return (
    <div>
      {/* 장 탭: 누르면 그 장의 첫 장면으로. 아래 막대는 장 안에서 어디쯤인지 */}
      <div className="flex gap-1" role="tablist" aria-label="시연 장">
        {chapters.map((c, ci) => {
          const on = ci === step.ci;
          const pct = ci < step.ci ? 100 : on ? ((step.si + sceneShare) / c.scenes.length) * 100 : 0;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => goChapter(ci)}
              className={`min-w-0 flex-1 rounded-lg px-1 py-1.5 text-center text-xs font-medium transition ${on ? "bg-brand-50 text-brand-700" : "text-gray-500 hover:bg-gray-50"}`}
            >
              <span className="block truncate">{c.label}</span>
              <span className="mt-1 block h-0.5 overflow-hidden rounded-full bg-gray-100">
                <span className="block h-full bg-brand-500 transition-[width] duration-300 ease-linear" style={{ width: `${pct}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      {/* 장 안 장면: 점 + 지금 장면 이름 */}
      <div className="mt-3 flex items-center gap-2">
        <div className="flex items-center gap-1" aria-label={`${chapter.label} 장면`}>
          {chapter.scenes.map((sc, si) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => go(flat.findIndex((x) => x.ci === step.ci && x.si === si))}
              aria-label={`${si + 1}. ${sc.label}`}
              aria-current={si === step.si ? "step" : undefined}
              className="flex h-6 items-center px-0.5"
            >
              <span className={`block h-1.5 rounded-full transition-all ${si === step.si ? "w-4 bg-brand-500" : "w-1.5 bg-gray-300 hover:bg-gray-400"}`} />
            </button>
          ))}
        </div>
        <span className="text-xs font-medium text-gray-700">{step.label}</span>
        {step.pcOnly && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500">PC</span>}
      </div>

      <div role="tabpanel" aria-label={`${chapter.label} · ${step.label}`}>
        <h3 className="mt-1.5 text-base font-bold text-gray-900 sm:text-lg">{step.title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{step.desc}</p>
        {/* 모형 화면: 장식용이라 읽기 도구에는 설명만 읽힌다 */}
        <div className="mt-3 min-h-[264px] rounded-2xl bg-gray-50 p-3 sm:p-4" aria-hidden="true">
          {step.render(shownT)}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        {step.href && step.cta && (
          <Link href={step.href} onClick={onFinish} className="min-w-0 truncate text-sm font-medium text-brand-700 hover:underline">
            {step.cta} &rarr;
          </Link>
        )}
        <div className="ml-auto flex shrink-0 gap-2">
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
