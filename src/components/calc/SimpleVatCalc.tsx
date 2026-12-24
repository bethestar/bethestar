"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BIZ, RENT_LIMIT, SIMPLE_LIMIT, judgeVat, noticeApplies, type Biz, type Mode } from "@/lib/calc/simpleVat";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, ResultTools, Segmented, Select, Steps, lawUrl, useSavedState, won } from "./CalcKit";

const THIS_YEAR = 2026;

const INITIAL = {
  corp: "no" as "no" | "yes",
  mode: "prev" as Mode,
  baseYear: String(THIS_YEAR),
  supply: 95_000_000 as number | null,
  startDate: "",
  biz: "general" as Biz,
  cityExcluded: false,
  noticeItem: false,
  noticeArea: false,
  otherGeneral: false,
  otherSupply: null as number | null,
  otherRentSupply: null as number | null,
  doubleEntry: false,
  acquired: false,
  acquiredSupply: null as number | null,
};

export default function SimpleVatCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-simple-vat-v1", INITIAL);
  const y = Number(s.baseYear);
  const r = useMemo(
    () =>
      judgeVat({
        corp: s.corp === "yes",
        mode: s.mode,
        baseYear: y,
        supply: s.supply ?? 0,
        startDate: s.startDate,
        biz: s.biz,
        cityExcluded: s.cityExcluded,
        noticeItem: s.noticeItem,
        noticeArea: s.noticeArea,
        otherGeneral: s.otherGeneral,
        otherSupply: s.otherSupply ?? 0,
        otherRentSupply: s.otherRentSupply ?? 0,
        doubleEntry: s.doubleEntry,
        acquired: s.acquired,
        acquiredSupply: s.acquiredSupply ?? 0,
      }),
    [s, y],
  );
  const biz = BIZ.find((b) => b.value === s.biz) ?? BIZ[0];
  const rentLike = s.biz === "rent" || s.biz === "entertain";
  const verdict = r.ok ? (s.mode === "starting" ? "간이과세 신고 가능" : "간이과세자") : "일반과세자";

  const copyText = () =>
    [
      `간이과세 판정 (${s.mode === "starting" ? `${y}년 신규 개시` : `${y}년 공급대가 기준`})`,
      ["결과", verdict].join("\t"),
      ["적용 기간", r.period].join("\t"),
      ["판정 공급대가", Math.floor(r.base)].join("\t"),
      ...r.reasons.map((x) => ["배제 사유", x].join("\t")),
    ].join("\n");

  const inputs = (
    <>
      <Card title="1. 사업자">
        <div className="space-y-3">
          <Field label="사업자 형태">
            <Segmented
              ariaLabel="사업자 형태"
              value={s.corp}
              onChange={(v) => set({ corp: v })}
              options={[
                { value: "no", label: "개인" },
                { value: "yes", label: "법인" },
              ]}
            />
          </Field>
          <Field label="판정 기준">
            <Segmented
              ariaLabel="판정 기준"
              value={s.mode}
              onChange={(v) => set({ mode: v })}
              options={[
                { value: "prev", label: "작년 실적" },
                { value: "newLast", label: "작년에 개업" },
                { value: "starting", label: "올해 개업" },
              ]}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={s.mode === "starting" ? "개업 연도" : "실적 연도"}>
              <Select
                ariaLabel="연도"
                value={s.baseYear}
                onChange={(v) => set({ baseYear: v })}
                options={[THIS_YEAR - 2, THIS_YEAR - 1, THIS_YEAR, THIS_YEAR + 1].map((x) => ({ value: String(x), label: `${x}년` }))}
              />
            </Field>
            {s.mode === "newLast" && (
              <Field label="개업일" hint={r.months ? `${r.months}개월로 환산` : "12개월 환산에 씀"}>
                <DateInput ariaLabel="개업일" value={s.startDate} onChange={(v) => set({ startDate: v })} />
              </Field>
            )}
          </div>
          <Field label={s.mode === "starting" ? `${y}년 예상 공급대가(부가세 포함)` : `${y}년 공급대가 합계(부가세 포함)`} hint={s.mode === "newLast" ? "개업일부터 12월 31일까지 실제 금액" : undefined}>
            <MoneyInput ariaLabel="공급대가" value={s.supply} onChange={(v) => set({ supply: v })} />
          </Field>
        </div>
      </Card>

      <Card title="2. 업종">
        <Field label="업종" hint={biz.note}>
          <Select ariaLabel="업종" value={s.biz} onChange={(v) => set({ biz: v })} options={BIZ.map((b) => ({ value: b.value, label: b.excluded ? `${b.label} (배제)` : b.label }))} />
        </Field>
        {rentLike && (
          <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-gray-900" checked={s.cityExcluded} onChange={(e) => set({ cityExcluded: e.target.checked })} />
            <span>
              {s.biz === "rent" ? "시 지역(읍·면 제외)에 있고 국세청 고시 규모 이상인 임대사업장" : "특별시·광역시·시 지역(읍·면 제외) 등에 있는 과세유흥장소"}
              <span className="block text-xs text-gray-400">{s.biz === "rent" ? "규칙 제71조③, 고시 별표 2. 건물 연면적(공용면적 포함) 기준이고 ㎡당 공시지가가 높을수록 작아요. 예: 서울은 공시지가 1,000만원 이상이면 62㎡, 100만원 미만이면 770㎡부터" : "규칙 제71조②"}</span>
            </span>
          </label>
        )}
      </Card>

      <Card title="3. 그 밖의 배제 사유">
        <div className="flex flex-wrap gap-2">
          <Chip on={s.otherGeneral} onClick={() => set({ otherGeneral: !s.otherGeneral })}>
            일반과세 사업장 따로 있음
          </Chip>
          <Chip on={s.doubleEntry} onClick={() => set({ doubleEntry: !s.doubleEntry })}>
            전전년도 기준 복식부기의무자
          </Chip>
          <Chip on={s.acquired} onClick={() => set({ acquired: !s.acquired })}>
            일반과세자에게서 사업 양수
          </Chip>
        </div>
        {noticeApplies(s.biz) && (
          <div className="mt-3 border-t border-gray-100 pt-3">
            <p className="mb-2 text-[13px] font-medium text-gray-600">국세청 고시 배제기준에 해당하면 고르세요</p>
            <div className="flex flex-wrap gap-2">
              <Chip on={s.noticeItem} onClick={() => set({ noticeItem: !s.noticeItem })}>
                고시 배제 종목
              </Chip>
              <Chip on={s.noticeArea} onClick={() => set({ noticeArea: !s.noticeArea })}>
                고시 배제 지역
              </Chip>
            </div>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-gray-500">
              <li>종목: 서울·광역시(읍·면 제외)와 수도권 17개 시에서 편의점, 주유소, 자동차 판매, 호텔, 예식장, 골프연습장, 50㎡ 이상 치킨·피자·김밥집 등(별표 3)</li>
              <li>지역: 백화점·대형마트 안과 고시에 적힌 상권의 사업장. 외판원, 개인 용달·화물·택시, 복권·승차권 판매, 가로가판점, 열쇠수리, 자판기는 제외(별표 4)</li>
            </ul>
          </div>
        )}
        <p className="mt-2 text-xs text-gray-400">
          복식부기의무자인지 모르면{" "}
          <Link href="/calculator/bookkeeping-duty" className="text-brand-700 underline underline-offset-2">
            장부 의무 판정
          </Link>
          에서 업종과 수입금액으로 알 수 있어요.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="다른 사업장 공급대가 합계" hint="사업장이 둘 이상일 때(제61조①4호)">
            <MoneyInput ariaLabel="다른 사업장 공급대가" value={s.otherSupply} onChange={(v) => set({ otherSupply: v })} />
          </Field>
          {rentLike && (
            <Field label="그중 임대·유흥 사업장 합계" hint="4,800만원 기준에 더함">
              <MoneyInput ariaLabel="다른 임대·유흥 사업장 공급대가" value={s.otherRentSupply} onChange={(v) => set({ otherRentSupply: v })} />
            </Field>
          )}
          {s.acquired && (
            <Field label="양수 뒤 공급대가(12개월 환산)" hint="영 제109조②8호 단서">
              <MoneyInput ariaLabel="양수 뒤 공급대가" value={s.acquiredSupply} onChange={(v) => set({ acquiredSupply: v })} />
            </Field>
          )}
        </div>
      </Card>
    </>
  );

  const result = (
    <>
      <Card title="판정 결과">
        <span className={`text-[34px] font-bold leading-none tracking-tight sm:text-[40px] ${r.ok ? "text-teal-700" : "text-brand-700"}`}>{verdict}</span>
        <p className="mt-2 text-sm text-gray-600">
          적용 기간 <b className="text-gray-900">{r.period}</b>
        </p>
        {s.corp === "no" && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-gray-500">
              <span>판정 공급대가 {won(r.base + (s.otherSupply ?? 0))}원</span>
              <span>기준 {won(SIMPLE_LIMIT)}원</span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
              <div className={`h-full rounded-full ${r.base + (s.otherSupply ?? 0) < SIMPLE_LIMIT ? "bg-teal-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, ((r.base + (s.otherSupply ?? 0)) / SIMPLE_LIMIT) * 100)}%` }} />
            </div>
          </div>
        )}
        {r.reasons.length > 0 && (
          <ul className="mt-4 space-y-1.5">
            {r.reasons.map((x, i) => (
              <li key={i} className="flex gap-2 rounded-lg bg-brand-50 px-3 py-2 text-[13px] text-brand-900">
                <span aria-hidden="true">✕</span>
                {x}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 space-y-2">
          {r.exemptHint && <Notice>그 과세기간 공급대가가 {won(RENT_LIMIT)}원 미만이면 간이과세자 납부의무가 면제돼요(제69조①). 그해에 개업·휴업·폐업했거나 과세유형이 바뀌었으면 12개월로 환산한 금액으로 봐요(제69조③).</Notice>}
          {s.mode === "starting" && r.ok && <Notice>사업자등록을 신청할 때 간이과세 적용 여부를 함께 신고해야 최초 과세기간에 간이과세자가 돼요(제61조③④).</Notice>}
          {r.ok && noticeApplies(s.biz) && <Notice>고시 배제 종목·지역에 해당하지 않는 것으로 판정했어요. 해당하면 3번 칸에서 고르세요.</Notice>}
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>

      <Card title="판정 과정">
        <Steps items={r.steps} />
      </Card>

      <Basis
        items={[
          { text: "간이과세 적용 범위·배제 사업자 — 부가가치세법 제61조", href: lawUrl("부가가치세법", "제61조") },
          { text: "기준금액 1억400만원·배제 업종 — 같은 법 시행령 제109조", href: lawUrl("부가가치세법시행령", "제109조") },
          { text: "배제에서 빠지는 최종소비자 대상 업종·지역 — 같은 법 시행규칙 제71조", href: lawUrl("부가가치세법시행규칙", "제71조") },
          { text: "배제 종목·지역·임대 규모 — 간이과세 배제기준(국세청고시 제2026-19호, 2026.7.1. 시행)", href: "https://www.law.go.kr/admRulInfoP.do?admRulSeq=2100000281834" },
          { text: "적용 기간(다음 해 7월 1일 ~ 그다음 해 6월 30일) — 같은 법 제62조", href: lawUrl("부가가치세법", "제62조") },
          { text: "납부의무 면제 4천800만원 — 같은 법 제69조", href: lawUrl("부가가치세법", "제69조") },
        ]}
        notes={[
          "2026년 12월 25일 국가법령정보센터 현행 조문과 2027년 시행 개정법(2026.12.22. 공포)으로 확인했습니다.",
          "직전 연도 중 휴업 기간이 있으면 그 기간을 빼고 12개월로 환산합니다(영 제109조③). 이 계산기는 개업 연도 환산만 합니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="간이과세 판정"
      lead="공급대가와 업종을 넣으면 간이과세자가 될 수 있는지, 언제부터 적용되는지 바로 보여 줍니다."
      asOf="2026년 12월 25일 현행 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          <b className={`text-lg ${r.ok ? "text-teal-700" : "text-brand-700"}`}>{verdict}</b>
          <span className="ml-1.5 text-xs text-gray-400">{r.period}</span>
        </p>
      }
    />
  );
}
