"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import PrintButton from "@/components/PrintButton";
import HwpxButton from "@/components/HwpxButton";
import {
  DAYS,
  MIN_WAGE,
  checkWork,
  minutesBetween,
  type Day,
  type DayHours,
  type Kind,
  type PayUnit,
} from "@/lib/calc/laborContract";
import {
  Basis,
  Card,
  Chip,
  DateInput,
  Field,
  MoneyInput,
  Notice,
  NumberInput,
  Segmented,
  Select,
  Steps,
  lawUrl,
  useSavedState,
  won,
} from "./CalcKit";

const box =
  "w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-[15px] text-gray-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100";

function Text({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <input
      aria-label={ariaLabel}
      className={box}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Time({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  ariaLabel: string;
}) {
  return (
    <input
      type="time"
      aria-label={ariaLabel}
      className={`${box} tabular-nums`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

const STD: DayHours = { start: "09:00", end: "18:00", breakMin: 60 };

const INITIAL = {
  kind: "regular" as Kind,
  employer: "",
  ceo: "",
  employerAddr: "",
  employerTel: "",
  worker: "",
  workerAddr: "",
  workerTel: "",
  start: "2027-01-02",
  end: "",
  place: "",
  job: "",
  workDays: ["월", "화", "수", "목", "금"] as Day[],
  same: STD,
  perDay: {} as Partial<Record<Day, DayHours>>,
  holiday: "일" as Day,
  fullTimeDays: 5 as number | null,
  payUnit: "month" as PayUnit,
  pay: 2_500_000 as number | null,
  allowances: "",
  allowanceSum: null as number | null,
  bonus: "",
  payday: 10 as number | null,
  payMethod: "bank" as "bank" | "cash",
  overtimeRate: 50 as number | null,
  insurance: ["고용보험", "산재보험", "국민연금", "건강보험"] as string[],
  rulesClause: true,
  signDate: "",
};

type S = typeof INITIAL;

const KIND_LABEL: Record<Kind, string> = {
  regular: "기간의 정함이 없는 근로자",
  fixed: "기간제 근로자",
  part: "단시간 근로자",
};

function dayHours(s: S, d: Day): DayHours {
  return s.kind === "part" ? (s.perDay[d] ?? s.same) : s.same;
}

const ymd = (iso: string) =>
  iso
    ? `${iso.slice(0, 4)}년 ${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`
    : "     년     월     일";
const blank = (v: string, w = "\u3000".repeat(6)) => (v.trim() ? v : w);
const hm = (m: number) =>
  m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`;

function P({ n, t, children }: { n: number; t: string; children: ReactNode }) {
  return (
    <div className="mt-[1.1em] break-inside-avoid print:mt-[0.7em]">
      <p className="font-bold">
        {n}. {t}
      </p>
      <div className="mt-[0.3em] space-y-[0.25em] pl-[1em] print:mt-[0.15em] print:space-y-[0.1em]">
        {children}
      </div>
    </div>
  );
}

export default function LaborContractForm() {
  const [s, set, reset] = useSavedState(
    "semuin-form-labor-contract-v1",
    INITIAL,
  );
  const orderedDays = DAYS.filter((d) => s.workDays.includes(d));
  const check = useMemo(() => {
    const days: Partial<Record<Day, DayHours>> = {};
    for (const d of orderedDays) days[d] = dayHours(s, d);
    return checkWork({
      kind: s.kind,
      days,
      fullTimeDays: s.fullTimeDays ?? 5,
      payUnit: s.payUnit,
      pay: s.pay ?? 0,
      fixedAllowance: s.allowanceSum ?? 0,
      start: s.start,
    });
  }, [s, orderedDays]);
  const weeklyHolidayOn = check.weekly >= 15;
  const toggleDay = (d: Day) =>
    set({
      workDays: s.workDays.includes(d)
        ? s.workDays.filter((x) => x !== d)
        : [...s.workDays, d],
    });
  const setPerDay = (d: Day, p: Partial<DayHours>) =>
    set({ perDay: { ...s.perDay, [d]: { ...dayHours(s, d), ...p } } });
  const toggleIns = (x: string) =>
    set({
      insurance: s.insurance.includes(x)
        ? s.insurance.filter((y) => y !== x)
        : [...s.insurance, x],
    });
  const warns = check.issues.filter((x) => x.tone === "warn");
  const missing = [
    !s.employer.trim() && "사업체명",
    !s.worker.trim() && "근로자 성명",
    !s.start && "계약 시작일",
    s.kind === "fixed" && !s.end && "계약 종료일",
    !s.place.trim() && "근무 장소",
    !s.job.trim() && "업무 내용",
    orderedDays.length === 0 && "근무일",
    !(s.pay && s.pay > 0) && "임금",
    !s.payday && "임금 지급일",
  ].filter(Boolean) as string[];

  const payLabel =
    s.payUnit === "month" ? "월급" : s.payUnit === "day" ? "일급" : "시간급";
  const sameAll =
    s.kind !== "part" ||
    orderedDays.every(
      (d) =>
        JSON.stringify(dayHours(s, d)) ===
        JSON.stringify(dayHours(s, orderedDays[0])),
    );

  /* ── 입력 ── */
  const inputs = (
    <div className="min-w-0 space-y-4 print:hidden">
      <Card title="1. 계약 종류">
        <Segmented
          ariaLabel="계약 종류"
          value={s.kind}
          onChange={(v) => set({ kind: v })}
          options={[
            { value: "regular", label: "정규(기간 없음)" },
            { value: "fixed", label: "기간제" },
            { value: "part", label: "단시간" },
          ]}
        />
        <p className="mt-2 text-xs leading-relaxed text-gray-400">
          단시간: 1주 소정근로시간이 같은 사업장 통상 근로자보다 짧은
          근로자(근로기준법 제2조①9호). 기간제·단시간은 기간제법 제17조 사항을
          모두 서면으로 적어야 해요.
        </p>
      </Card>

      <Card title="2. 당사자">
        <div className="grid grid-cols-2 gap-3">
          <Field label="사업체명">
            <Text
              ariaLabel="사업체명"
              value={s.employer}
              onChange={(v) => set({ employer: v })}
            />
          </Field>
          <Field label="대표자">
            <Text
              ariaLabel="대표자"
              value={s.ceo}
              onChange={(v) => set({ ceo: v })}
            />
          </Field>
          <div className="col-span-2">
            <Field label="사업장 주소">
              <Text
                ariaLabel="사업장 주소"
                value={s.employerAddr}
                onChange={(v) => set({ employerAddr: v })}
              />
            </Field>
          </div>
          <Field label="사업장 전화">
            <Text
              ariaLabel="사업장 전화"
              value={s.employerTel}
              onChange={(v) => set({ employerTel: v })}
            />
          </Field>
          <Field label="근로자 성명">
            <Text
              ariaLabel="근로자 성명"
              value={s.worker}
              onChange={(v) => set({ worker: v })}
            />
          </Field>
          <div className="col-span-2">
            <Field label="근로자 주소">
              <Text
                ariaLabel="근로자 주소"
                value={s.workerAddr}
                onChange={(v) => set({ workerAddr: v })}
              />
            </Field>
          </div>
          <Field label="근로자 연락처">
            <Text
              ariaLabel="근로자 연락처"
              value={s.workerTel}
              onChange={(v) => set({ workerTel: v })}
            />
          </Field>
        </div>
        <p className="mt-2 text-xs text-gray-400">
          입력한 내용은 이 브라우저에만 저장돼요. 주민등록번호는 계약서에 넣지
          않아도 돼요.
        </p>
      </Card>

      <Card title="3. 기간·장소·업무">
        <div className="grid grid-cols-2 gap-3">
          <Field label="근로 시작일">
            <DateInput
              ariaLabel="근로 시작일"
              value={s.start}
              onChange={(v) => set({ start: v })}
            />
          </Field>
          {s.kind === "fixed" ? (
            <Field label="근로 종료일">
              <DateInput
                ariaLabel="근로 종료일"
                value={s.end}
                onChange={(v) => set({ end: v })}
              />
            </Field>
          ) : (
            <Field label="계약 작성일" hint="비우면 근로 시작일">
              <DateInput
                ariaLabel="계약 작성일"
                value={s.signDate}
                onChange={(v) => set({ signDate: v })}
              />
            </Field>
          )}
          <div className="col-span-2">
            <Field label="근무 장소">
              <Text
                ariaLabel="근무 장소"
                value={s.place}
                onChange={(v) => set({ place: v })}
                placeholder="예: 본사 사무실"
              />
            </Field>
          </div>
          <div className="col-span-2">
            <Field label="업무 내용">
              <Text
                ariaLabel="업무 내용"
                value={s.job}
                onChange={(v) => set({ job: v })}
                placeholder="예: 회계·경리 사무"
              />
            </Field>
          </div>
        </div>
      </Card>

      <Card title="4. 근무일·근로시간">
        <Field label="근무 요일">
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d) => (
              <Chip
                key={d}
                on={s.workDays.includes(d)}
                onClick={() => toggleDay(d)}
              >
                {d}
              </Chip>
            ))}
          </div>
        </Field>
        {s.kind !== "part" ? (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Field label="시작">
              <Time
                ariaLabel="시작 시각"
                value={s.same.start}
                onChange={(v) => set({ same: { ...s.same, start: v } })}
              />
            </Field>
            <Field label="끝">
              <Time
                ariaLabel="끝 시각"
                value={s.same.end}
                onChange={(v) => set({ same: { ...s.same, end: v } })}
              />
            </Field>
            <Field label="휴게">
              <NumberInput
                ariaLabel="휴게 분"
                value={s.same.breakMin}
                onChange={(v) => set({ same: { ...s.same, breakMin: v ?? 0 } })}
                unit="분"
                min={0}
                max={240}
                step={10}
              />
            </Field>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {orderedDays.map((d) => {
              const h = dayHours(s, d);
              return (
                <div
                  key={d}
                  className="grid grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)_6.75rem] items-center gap-1.5"
                >
                  <span className="text-center text-sm font-semibold text-gray-700">
                    {d}
                  </span>
                  <Time
                    ariaLabel={`${d} 시작`}
                    value={h.start}
                    onChange={(v) => setPerDay(d, { start: v })}
                  />
                  <Time
                    ariaLabel={`${d} 끝`}
                    value={h.end}
                    onChange={(v) => setPerDay(d, { end: v })}
                  />
                  <NumberInput
                    ariaLabel={`${d} 휴게`}
                    value={h.breakMin}
                    onChange={(v) => setPerDay(d, { breakMin: v ?? 0 })}
                    unit="분"
                    min={0}
                    max={240}
                    step={10}
                  />
                </div>
              );
            })}
            <div className="mt-2">
              <Field
                label="통상 근로자 1주 근로일수"
                hint="단시간 주휴시간 계산(시행령 별표2)"
              >
                <NumberInput
                  ariaLabel="통상 근로자 근로일수"
                  value={s.fullTimeDays}
                  onChange={(v) => set({ fullTimeDays: v })}
                  unit="일"
                  min={1}
                  max={7}
                />
              </Field>
            </div>
          </div>
        )}
        {weeklyHolidayOn && (
          <div className="mt-3">
            <Field label="주휴일">
              <Select
                ariaLabel="주휴일"
                value={s.holiday}
                onChange={(v) => set({ holiday: v })}
                options={DAYS.map((d) => ({
                  value: d,
                  label: `매주 ${d}요일`,
                }))}
              />
            </Field>
          </div>
        )}
        <p className="mt-2 text-xs text-gray-500">
          1주 소정근로{" "}
          <b className="tabular-nums text-gray-800">
            {Math.round(check.weekly * 100) / 100}시간
          </b>
          {weeklyHolidayOn &&
            ` · 주휴 ${Math.round(check.holidayHours * 100) / 100}시간`}
        </p>
      </Card>

      <Card title="5. 임금">
        <div className="space-y-3">
          <Segmented
            ariaLabel="임금 단위"
            value={s.payUnit}
            onChange={(v) => set({ payUnit: v })}
            options={[
              { value: "month", label: "월급" },
              { value: "day", label: "일급" },
              { value: "hour", label: "시간급" },
            ]}
          />
          <Field
            label={`${payLabel}(기본급)`}
            hint={
              MIN_WAGE[Number(s.start.slice(0, 4))]
                ? `${s.start.slice(0, 4)}년 최저임금 시간급 ${won(MIN_WAGE[Number(s.start.slice(0, 4))])}원`
                : undefined
            }
          >
            <MoneyInput
              ariaLabel={payLabel}
              value={s.pay}
              onChange={(v) => set({ pay: v })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="고정 수당 내용"
              hint="예: 식대 20만원, 직책수당 10만원"
            >
              <Text
                ariaLabel="고정 수당 내용"
                value={s.allowances}
                onChange={(v) => set({ allowances: v })}
              />
            </Field>
            <Field
              label="고정 수당 월 합계"
              hint="최저임금 점검에 더함(월급제)"
            >
              <MoneyInput
                ariaLabel="고정 수당 합계"
                value={s.allowanceSum}
                onChange={(v) => set({ allowanceSum: v })}
              />
            </Field>
          </div>
          <Field label="상여금" hint="없으면 비워 두세요">
            <Text
              ariaLabel="상여금"
              value={s.bonus}
              onChange={(v) => set({ bonus: v })}
              placeholder="예: 설·추석 각 기본급 50%"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="지급일">
              <NumberInput
                ariaLabel="임금 지급일"
                value={s.payday}
                onChange={(v) => set({ payday: v })}
                unit="일"
                min={1}
                max={31}
              />
            </Field>
            <Field label="지급 방법">
              <Select
                ariaLabel="지급 방법"
                value={s.payMethod}
                onChange={(v) => set({ payMethod: v })}
                options={[
                  { value: "bank", label: "근로자 명의 계좌 입금" },
                  { value: "cash", label: "근로자에게 직접 지급" },
                ]}
              />
            </Field>
          </div>
          {s.kind === "part" && (
            <Field
              label="초과근로 가산률"
              hint="소정근로시간 초과 시(기간제법 제6조③: 50% 이상, 상시 5명 이상 사업장)"
            >
              <NumberInput
                ariaLabel="초과근로 가산률"
                value={s.overtimeRate}
                onChange={(v) => set({ overtimeRate: v })}
                unit="%"
                min={0}
                max={200}
              />
            </Field>
          )}
        </div>
      </Card>

      <Card title="6. 그 밖의 조항">
        <Field label="사회보험">
          <div className="flex flex-wrap gap-1.5">
            {["고용보험", "산재보험", "국민연금", "건강보험"].map((x) => (
              <Chip
                key={x}
                on={s.insurance.includes(x)}
                onClick={() => toggleIns(x)}
              >
                {x}
              </Chip>
            ))}
          </div>
        </Field>
        <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-gray-900"
            checked={s.rulesClause}
            onChange={(e) => set({ rulesClause: e.target.checked })}
          />
          <span>
            &ldquo;그 밖의 사항은 취업규칙·근로기준법에 따른다&rdquo; 조항 넣기
            <span className="block text-xs text-gray-400">
              시행령 제8조2호(취업규칙 사항 명시)를 갈음하는 문구
            </span>
          </span>
        </label>
        <button
          type="button"
          onClick={reset}
          className="mt-4 min-h-10 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50"
        >
          처음 값으로
        </button>
      </Card>
    </div>
  );

  /* ── 계약서 미리보기(인쇄·한글 저장 대상) ── */
  let n = 0;
  const doc = (
    <article className="mx-auto max-w-[760px] rounded-2xl border border-gray-200 bg-white px-6 py-8 font-serif text-[14px] leading-[1.75] text-gray-900 shadow-sm sm:px-10 sm:py-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:text-[10pt] print:leading-[1.42] print:shadow-none">
      <h1 className="text-center text-[24px] font-bold tracking-[0.3em] print:text-[17pt]">
        근로계약서
      </h1>
      <p className="mt-1 text-center text-[13px] text-gray-500 print:text-[9pt]">
        ({KIND_LABEL[s.kind]})
      </p>
      <p className="mt-6 print:mt-[1.2em]">
        {blank(s.employer)}(이하 &ldquo;사업주&rdquo;)와(과){" "}
        {blank(s.worker, "\u3000".repeat(4))}(이하 &ldquo;근로자&rdquo;)은(는)
        다음과 같이 근로계약을 체결한다.
      </p>

      <P n={++n} t="근로계약기간">
        <p>
          {s.kind === "fixed"
            ? `${ymd(s.start)}부터 ${ymd(s.end)}까지`
            : `${ymd(s.start)}부터 (기간의 정함 없음)`}
        </p>
      </P>
      <P n={++n} t="근무 장소">
        <p>{blank(s.place)}</p>
      </P>
      <P n={++n} t="업무 내용">
        <p>{blank(s.job)}</p>
      </P>
      <P
        n={++n}
        t={s.kind === "part" ? "근로일 및 근로일별 근로시간" : "소정근로시간"}
      >
        {sameAll && orderedDays.length > 0 ? (
          <p>
            매주 {orderedDays.join("·")}요일,{" "}
            {dayHours(s, orderedDays[0]).start}부터{" "}
            {dayHours(s, orderedDays[0]).end}까지 (휴게시간{" "}
            {dayHours(s, orderedDays[0]).breakMin}분 제외, 1일{" "}
            {hm(
              Math.max(
                0,
                (minutesBetween(
                  dayHours(s, orderedDays[0]).start,
                  dayHours(s, orderedDays[0]).end,
                ) ?? 0) - dayHours(s, orderedDays[0]).breakMin,
              ),
            )}
            )
          </p>
        ) : (
          <table className="w-full border-collapse text-center text-[13px] print:text-[9.5pt]">
            <thead>
              <tr>
                {["요일", "시작", "끝", "휴게", "근로시간"].map((h) => (
                  <th
                    key={h}
                    className="border border-gray-400 px-1 py-1 font-semibold print:py-[1px]"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orderedDays.map((d) => {
                const h = dayHours(s, d);
                const w = Math.max(
                  0,
                  (minutesBetween(h.start, h.end) ?? 0) - h.breakMin,
                );
                return (
                  <tr key={d}>
                    <td className="border border-gray-400 px-1 py-1 print:py-[1px]">{d}</td>
                    <td className="border border-gray-400 px-1 py-1 print:py-[1px]">
                      {h.start}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 print:py-[1px]">
                      {h.end}
                    </td>
                    <td className="border border-gray-400 px-1 py-1 print:py-[1px]">
                      {h.breakMin}분
                    </td>
                    <td className="border border-gray-400 px-1 py-1 print:py-[1px]">
                      {hm(w)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p>1주 소정근로시간: {Math.round(check.weekly * 100) / 100}시간</p>
        {s.kind === "part" && (
          <p>
            소정근로시간을 넘는 근로는 근로자의 동의를 받아 1주 12시간 이내로
            하며, 초과근로에는 통상임금의 {s.overtimeRate ?? 50}%를 가산하여
            지급한다.
          </p>
        )}
      </P>
      <P n={++n} t="휴일">
        {weeklyHolidayOn ? (
          <p>
            주휴일: 매주 {s.holiday}요일 (1주 소정근로일을 개근한 경우 유급)
          </p>
        ) : (
          <p>
            1주 소정근로시간이 15시간 미만이므로 주휴일 규정을 적용하지
            않는다(근로기준법 제18조③).
          </p>
        )}
        <p>그 밖의 휴일은 근로기준법 및 관련 법령에 따른다.</p>
      </P>
      <P n={++n} t="임금">
        <p>
          {payLabel}: {s.pay ? `${won(s.pay)}원` : "            원"}
        </p>
        {s.allowances.trim() && <p>고정 수당: {s.allowances}</p>}
        <p>상여금: {s.bonus.trim() ? s.bonus : "없음"}</p>
        <p>
          임금 지급일: 매월 {s.payday ?? "    "}일 (휴일인 경우 그 전날 지급)
        </p>
        <p>
          지급 방법:{" "}
          {s.payMethod === "bank"
            ? "근로자 명의 예금통장에 입금"
            : "근로자에게 직접 지급"}
        </p>
      </P>
      <P n={++n} t="연차유급휴가">
        {weeklyHolidayOn ? (
          <p>
            근로기준법에서 정하는 바에 따라 부여한다
            {s.kind === "part"
              ? "(단시간근로자는 시행령 별표2에 따른 시간 단위로 부여)"
              : ""}
            .
          </p>
        ) : (
          <p>
            1주 소정근로시간이 15시간 미만이므로 연차유급휴가 규정을 적용하지
            않는다(근로기준법 제18조③).
          </p>
        )}
      </P>
      <P n={++n} t="사회보험 적용">
        <p>
          {["고용보험", "산재보험", "국민연금", "건강보험"]
            .map((x) => `${s.insurance.includes(x) ? "■" : "□"} ${x}`)
            .join("   ")}
        </p>
      </P>
      <P n={++n} t="근로계약서 교부">
        <p>
          사업주는 근로계약을 체결함과 동시에 이 계약서를 사본하여 근로자의 교부
          요구와 관계없이 근로자에게 내준다(근로기준법 제17조).
        </p>
      </P>
      {s.rulesClause && (
        <P n={++n} t="기타">
          <p>
            이 계약에 정하지 않은 사항은 사업장의 취업규칙과 근로기준법 등 관계
            법령에 따른다.
          </p>
        </P>
      )}

      <div className="break-inside-avoid">
        <p className="mt-8 text-center print:mt-[1em]">
          {ymd(s.signDate || s.start)}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-6 text-[13.5px] print:mt-[0.6em] print:text-[9.5pt]">
          <div className="space-y-1 print:space-y-0">
            <p className="font-bold">(사업주)</p>
            <p>사업체명: {s.employer}</p>
            <p>주소: {s.employerAddr}</p>
            <p>전화: {s.employerTel}</p>
            <p>대표자: {s.ceo} (서명)</p>
          </div>
          <div className="space-y-1 print:space-y-0">
            <p className="font-bold">(근로자)</p>
            <p>성명: {s.worker} (서명)</p>
            <p>주소: {s.workerAddr}</p>
            <p>연락처: {s.workerTel}</p>
          </div>
        </div>
      </div>
    </article>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-32 pt-6 sm:px-6 lg:pb-16 lg:pt-10 print:p-0">
      <div className="print:hidden">
        <nav className="mb-3 text-sm text-gray-400">
          <Link href="/forms" className="hover:text-brand-700">
            양식
          </Link>
          <span className="mx-1.5">›</span>
          <span className="text-gray-700">근로계약서 작성기</span>
        </nav>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          근로계약서 작성기
        </h1>
        <p className="mt-1.5 text-[15px] text-gray-500">
          칸을 채우면 법정 명시사항이 다 들어간 계약서가 오른쪽에 바로
          만들어져요. 최저임금·휴게시간도 함께 점검합니다.
        </p>
        <p className="mt-1 text-xs text-gray-400">
          2026년 12월 14일 현행 법령 기준 · 최저임금 2026·2027년
        </p>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start print:mt-0 print:block">
        {inputs}
        <section
          id="contract"
          className="min-w-0 scroll-mt-32 space-y-4 lg:sticky lg:top-[calc(var(--nav-bottom,121px)+16px)] print:static"
        >
          <div className="space-y-2 print:hidden">
            {missing.length > 0 && (
              <Notice>아직 비어 있는 칸: {missing.join(", ")}</Notice>
            )}
            {warns.map((w, i) => (
              <Notice key={i} tone="warn">
                {w.text}
              </Notice>
            ))}
            {check.issues
              .filter((x) => x.tone === "info")
              .map((w, i) => (
                <Notice key={i}>{w.text}</Notice>
              ))}
            <div className="flex flex-wrap items-center gap-2">
              <PrintButton
                fileName={`근로계약서_${s.worker || "근로자"}`}
                primary
                className="min-h-10"
              />
              <HwpxButton
                fileName={`근로계약서_${s.worker || "근로자"}`}
                header=""
                primary
                className="min-h-10"
              />
              {warns.length === 0 && missing.length === 0 && (
                <span className="text-xs font-medium text-teal-700">
                  ✓ 점검 통과
                </span>
              )}
            </div>
          </div>
          <div className="lg:max-h-[calc(100vh-var(--nav-bottom,121px)-12rem)] lg:overflow-auto print:max-h-none print:overflow-visible">
            {doc}
          </div>
          <div className="print:hidden">
            <Card title="최저임금·근로시간 점검 과정">
              <Steps items={check.steps} />
            </Card>
          </div>
          <div className="print:hidden">
            <Basis
              items={[
                {
                  text: "근로조건 명시·서면 교부(임금 구성·계산·지급방법, 소정근로시간, 휴일, 연차) — 근로기준법 제17조, 위반 시 500만원 이하 벌금(제114조1호)",
                  href: lawUrl("근로기준법", "제17조"),
                },
                {
                  text: "그 밖의 명시사항(장소·업무, 취업규칙 사항, 기숙사) — 근로기준법 시행령 제8조",
                  href: lawUrl("근로기준법시행령", "제8조"),
                },
                {
                  text: "기간제·단시간 서면 명시(계약기간, 근로일·근로일별 근로시간 등) — 기간제법 제17조",
                  href: lawUrl(
                    "기간제및단시간근로자보호등에관한법률",
                    "제17조",
                  ),
                },
                {
                  text: "1주 40시간·1일 8시간 — 근로기준법 제50조 / 휴게 — 제54조",
                  href: lawUrl("근로기준법", "제54조"),
                },
                {
                  text: "주휴일 — 근로기준법 제55조①, 시행령 제30조① / 15시간 미만 미적용 — 제18조③",
                  href: lawUrl("근로기준법", "제55조"),
                },
                {
                  text: "단시간 1일 소정근로시간·연차 — 근로기준법 시행령 별표2",
                  href: lawUrl("근로기준법시행령", "제9조"),
                },
                {
                  text: "임금 매월 1회 이상 일정한 날 지급 — 근로기준법 제43조②",
                  href: lawUrl("근로기준법", "제43조"),
                },
                {
                  text: "최저임금 시간급 환산 — 최저임금법 시행령 제5조①",
                  href: lawUrl("최저임금법시행령", "제5조"),
                },
                {
                  text: "최저임금 2026년 10,320원(고용노동부고시 제2025-47호), 2027년 10,700원(제2026-60호)",
                },
                {
                  text: "단시간 초과근로 동의·1주 12시간·50% 가산 — 기간제법 제6조(상시 5명 이상, 제3조)",
                  href: lawUrl("기간제및단시간근로자보호등에관한법률", "제6조"),
                },
              ]}
              notes={[
                "2026년 12월 14일 국가법령정보센터 현행 조문으로 확인했습니다.",
                "최저임금 점검은 기본급과 입력한 고정 수당만 봅니다. 산입 범위(최저임금법 제6조④)와 수습 감액은 반영하지 않았어요.",
                "상시 4명 이하 사업장은 근로기준법 일부 규정(연장·야간 가산, 연차 등)이 적용되지 않아요(시행령 제7조 별표1). 계약서 문구를 사업장에 맞게 고쳐 쓰세요.",
              ]}
            />
          </div>
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-gray-200 bg-white/95 px-4 py-2.5 shadow-[0_-6px_12px_-10px_rgba(0,0,0,0.3)] backdrop-blur lg:hidden print:hidden">
        <a href="#contract" className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm text-gray-600">
            {warns.length ? (
              <b className="text-amber-700">점검 {warns.length}건</b>
            ) : missing.length ? (
              `빈 칸 ${missing.length}개`
            ) : (
              <b className="text-teal-700">점검 통과</b>
            )}
          </p>
          <span className="shrink-0 text-sm font-medium text-brand-700">
            계약서 보기 ↓
          </span>
        </a>
      </div>
    </div>
  );
}
