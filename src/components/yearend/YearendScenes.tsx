import type { Chapter } from "@/components/guide/DemoPlayer";
import { Card, Check, Fade, Tap, typed } from "@/components/guide/DemoScenes";
import { CHECKS, YEAREND_STEPS, md, reminderText, type Employee } from "@/lib/yearend";

/**
 * 연말정산 도우미 사용법 시연(실제 화면을 줄인 모형). t는 장면 안 시간(tick)이다.
 * - 단계 이름·날짜·설명·체크 칸·안내 문구는 src/lib/yearend.ts 값을 그대로 쓴다(화면과 같은 값).
 * - 직원 이름(김민지·이서준·박지우)과 2월 급여일 2월 25일은 시연용 예시다.
 * - 버튼 이름은 YearendBoard.tsx에 쓰인 이름 그대로.
 */

const NAMES = ["김민지", "이서준", "박지우"];
const SAMPLE_PAYDAY = "2027-02-25";

function stepDate(key: string): string {
  const s = YEAREND_STEPS.find((x) => x.key === key)!;
  if (s.end === "payday") return "2월 급여일";
  if (s.end === "month") return "";
  return s.start ? `${md(s.start)}~${md(s.end)}` : md(s.end);
}

function TimelineScene({ t }: { t: number }) {
  const shown = Math.min(YEAREND_STEPS.length, Math.max(0, t - 1));
  const focusKey = t >= 15 ? "open" : "consent";
  const s = YEAREND_STEPS.find((x) => x.key === focusKey)!;
  return (
    <div className="space-y-3">
      <Card>
        <div className="relative flex justify-between pt-5">
          <span className="absolute left-[3%] right-[3%] top-[27px] h-0.5 bg-gray-200" aria-hidden />
          <Fade on={t >= 9} className="absolute left-[6%] top-0 -translate-x-1/2">
            <span className="rounded-full bg-gray-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">오늘</span>
          </Fade>
          {YEAREND_STEPS.map((x, i) => {
            const on = x.key === focusKey && t >= 9;
            return (
              <span key={x.key} className={`relative z-10 flex w-[13%] flex-col items-center transition-opacity duration-300 ${i < shown ? "opacity-100" : "opacity-0"}`}>
                <span className={`relative h-3 w-3 rounded-full border-2 ${on ? "border-brand-600 bg-brand-500" : "border-gray-300 bg-white"}`}>
                  {x.key === "open" && <Tap show={t >= 12 && t < 15} />}
                </span>
                <span className={`mt-1 text-[10px] ${on ? "font-bold text-brand-700" : "text-gray-500"}`}>{x.short}</span>
              </span>
            );
          })}
        </div>
      </Card>
      <Fade on={t >= 9}>
        <Card className="border-brand-200 bg-brand-50">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-bold text-brand-700">{stepDate(s.key)}</span>
            <span className="text-sm font-semibold text-gray-900">{s.title}</span>
          </div>
          <p className="mt-1 text-[11px] text-gray-500">{s.who}</p>
          {s.note && <p className="mt-1 text-xs leading-relaxed text-gray-600">{s.note}</p>}
          <p className="mt-1 text-[10px] text-gray-400 underline">근거: {s.basis}</p>
        </Card>
      </Fade>
    </div>
  );
}

function Table({ rows, done, highlight }: { rows: string[]; done: (r: number, c: number) => boolean; highlight?: number }) {
  return (
    <table className="w-full table-fixed text-xs">
      <thead>
        <tr className="border-b border-gray-200 text-[11px] text-gray-500">
          <th className="py-1.5 pl-1 text-left font-medium">이름</th>
          {CHECKS.map((c, ci) => (
            <th key={c.key} className="w-[46px] py-1.5 font-medium">
              {c.short}
              <span className="block text-[10px] font-normal tabular-nums text-gray-400">
                {rows.filter((_, r) => done(NAMES.indexOf(rows[r]), ci)).length}/{rows.length}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((n) => {
          const r = NAMES.indexOf(n);
          return (
            <tr key={n} className={`border-b border-gray-100 ${highlight === r ? "bg-gray-50" : ""}`}>
              <td className="py-1.5 pl-1 font-medium text-gray-900">{n}</td>
              {CHECKS.map((c, ci) => (
                <td key={c.key} className="text-center">
                  <span className="inline-flex">
                    <Check on={done(r, ci)} />
                  </span>
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function PasteScene({ t }: { t: number }) {
  const text = typed(NAMES.join("\n"), t, 2, 1.2);
  const added = t >= 17;
  return (
    <Card className="space-y-3">
      <div className="flex gap-2">
        <div className="min-h-[64px] min-w-0 flex-1 whitespace-pre-line rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs leading-relaxed text-gray-900">
          {added ? <span className="text-gray-400">이름 더 넣기</span> : text || <span className="text-gray-400">직원 이름을 붙여 넣으세요 (한 줄에 한 명, 쉼표도 돼요)</span>}
        </div>
        <span className={`relative self-start rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${t >= 13 ? "bg-brand-600" : "bg-gray-300"}`}>
          추가
          <Tap show={t >= 14 && t < 17} />
        </span>
      </div>
      <Fade on={added}>
        <Table rows={NAMES} done={() => false} />
      </Fade>
    </Card>
  );
}

/** 체크되는 차례: [직원, 칸, 체크되는 tick] */
const TICKS: [number, number, number][] = [
  [0, 0, 3], [1, 0, 3], [2, 0, 3],
  [0, 1, 5], [0, 2, 7], [0, 3, 9],
  [1, 1, 11],
];

function CheckScene({ t }: { t: number }) {
  const done = (r: number, c: number) => TICKS.some(([rr, cc, at]) => rr === r && cc === c && t >= at);
  const allDone = (r: number) => CHECKS.every((_, c) => done(r, c));
  const filter = t >= 17;
  const rows = filter ? NAMES.filter((_, r) => !allDone(r)) : NAMES;
  const doneCount = NAMES.filter((_, r) => allDone(r)).length;
  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-gray-700">
        <span>
          <b className="tabular-nums text-gray-900">{doneCount}</b> / {NAMES.length}명 끝
        </span>
        <span className="h-1 w-16 overflow-hidden rounded-full bg-gray-100">
          <span className="block h-full bg-brand-500 transition-all" style={{ width: `${(doneCount / NAMES.length) * 100}%` }} />
        </span>
        <span className={`relative ml-auto rounded-full border px-2.5 py-0.5 ${filter ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-gray-200 text-gray-600"}`}>
          안 끝난 사람만
          <Tap show={t >= 14 && t < 17} />
        </span>
      </div>
      <Table rows={rows} done={done} />
    </Card>
  );
}

function PaydayScene({ t }: { t: number }) {
  const filled = t >= 8;
  const shownSteps = YEAREND_STEPS.filter((s) => s.end === "payday");
  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-2 text-xs text-gray-600">
          2월 급여일
          <span className={`relative rounded-md border px-2 py-1 tabular-nums ${filled ? "border-brand-500 text-gray-900" : "border-gray-300 text-gray-400"}`}>
            {filled ? "2027. 02. 25." : "연도. 월. 일."}
            <Tap show={t >= 4 && t < 8} />
          </span>
          <span className="text-[10px] text-gray-400">(예시)</span>
        </div>
      </Card>
      {shownSteps.map((s) => (
        <Card key={s.key} className="flex items-baseline gap-2">
          <span className="w-16 shrink-0 text-xs font-bold text-gray-500">{filled ? md(SAMPLE_PAYDAY) : "2월 급여일"}</span>
          <span className="min-w-0 flex-1 text-xs font-semibold text-gray-900">{s.title}</span>
          {!filled && <span className="text-[10px] text-amber-700">급여일을 넣으면 D-day</span>}
        </Card>
      ))}
    </div>
  );
}

function CopyScene({ t }: { t: number }) {
  const open = t >= 6;
  const copied = t >= 15;
  const e: Employee = { id: "demo", name: NAMES[1], done: { list: true, consent: true } };
  const text = reminderText(e, SAMPLE_PAYDAY, "2027-01-10") ?? "";
  return (
    <Card className="relative space-y-2">
      <div className="flex items-center justify-between border-b border-gray-100 pb-1.5 text-xs">
        <span className="relative font-medium text-gray-900">
          {NAMES[1]}
          <Tap show={t >= 3 && t < 6} />
        </span>
        <span className="flex gap-2">
          {CHECKS.map((c, ci) => (
            <Check key={c.key} on={ci < 2} />
          ))}
        </span>
      </div>
      <Fade on={open}>
        <pre className="max-h-[120px] overflow-hidden whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-white p-2 font-sans text-[11px] leading-relaxed text-gray-700">{text}</pre>
        <span className="relative mt-2 inline-block rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white">
          안내 문구 복사
          <Tap show={t >= 11 && t < 15} />
        </span>
      </Fade>
      <Fade on={copied} className="absolute inset-x-0 top-1.5 flex justify-center">
        <span className="rounded-full bg-gray-900 px-3 py-1 text-[11px] text-white shadow">{NAMES[1]}님 안내 문구를 복사했어요</span>
      </Fade>
    </Card>
  );
}

export const YEAREND_CHAPTERS: Chapter[] = [
  {
    id: "schedule",
    label: "일정 보기",
    scenes: [
      {
        id: "timeline",
        label: "타임라인",
        title: "맨 위 타임라인에서 지금 할 일과 기한을 봐요",
        desc: "오늘 위치와 지금 단계가 표시되고, 점을 누르면 그 단계 설명과 근거가 나와요. 기한이 30일 안이면 D-day가 붙어요.",
        ticks: 22,
        render: (t) => <TimelineScene t={t} />,
      },
    ],
  },
  {
    id: "staff",
    label: "직원 챙기기",
    scenes: [
      {
        id: "paste",
        label: "이름 붙여넣기",
        title: "직원 이름을 한꺼번에 붙여 넣어요",
        desc: "엑셀이나 메신저에서 이름만 복사해 붙여 넣고 [추가]를 누르면 표가 생겨요. 주민등록번호·급여는 받지 않아요.",
        ticks: 22,
        render: (t) => <PasteScene t={t} />,
      },
      {
        id: "check",
        label: "체크",
        title: "받은 것은 체크하고, 안 끝난 사람만 골라 봐요",
        desc: "명단·동의·신고서·서류 네 칸을 체크하면 몇 명이 끝났는지 세어 주고, [안 끝난 사람만]으로 챙길 사람만 남겨요.",
        ticks: 22,
        render: (t) => <CheckScene t={t} />,
      },
    ],
  },
  {
    id: "notify",
    label: "안내 보내기",
    scenes: [
      {
        id: "payday",
        label: "2월 급여일",
        title: "2월 급여일을 넣으면 신고서 기한이 날짜로 바뀌어요",
        desc: "공제신고서 제출과 연말정산은 2월 급여일 기준이라, 급여일을 넣어야 D-day와 안내 문구의 날짜가 나와요.",
        ticks: 14,
        render: (t) => <PaydayScene t={t} />,
      },
      {
        id: "copy",
        label: "안내 문구 복사",
        title: "이름을 누르면 그 직원에게 보낼 안내 문구가 나와요",
        desc: "아직 안 낸 것만 골라 기한과 함께 문구를 만들어 줘요. [안 끝난 사람 안내 문구 모두 복사]로 한 번에 복사할 수도 있어요.",
        ticks: 20,
        render: (t) => <CopyScene t={t} />,
      },
    ],
  },
];
