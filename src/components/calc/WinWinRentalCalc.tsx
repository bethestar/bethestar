"use client";

import Link from "next/link";
import { useMemo } from "react";
import { fmtDate, judgeWinWin, type Lease, type Status } from "@/lib/calc/winWinRental";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, ResultTools, Steps, useSavedState } from "./CalcKit";

const EMPTY: Lease = { signed: "", start: "", end: "", deposit: null, rent: null };
const INITIAL = { acquired: "", inherited: false, prev: EMPTY, next: EMPTY, raised: false, sold: "" };

const DECREE = "/tax/income-tax/enforcement-decree";
const ART = `${DECREE}#a155-3`;

const MARK: Record<Status, { mark: string; word: string; cls: string }> = {
  ok: { mark: "✓", word: "통과", cls: "bg-teal-50 text-teal-700" },
  fail: { mark: "✕", word: "미달", cls: "bg-brand-50 text-brand-700" },
  wait: { mark: "·", word: "입력 전", cls: "bg-gray-100 text-gray-400" },
};

/** 계약 한 건: 체결일 / 시작·끝 / 보증금·월세 */
function LeaseFields({ name, endLabel, signedHint, value, onChange }: { name: string; endLabel: string; signedHint?: string; value: Lease; onChange: (p: Partial<Lease>) => void }) {
  return (
    <div className="space-y-3">
      <Field label="계약 체결일" hint={signedHint}>
        <DateInput ariaLabel={`${name} 체결일`} value={value.signed} onChange={(v) => onChange({ signed: v })} />
      </Field>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3">
        <Field label="임대 시작일">
          <DateInput ariaLabel={`${name} 임대 시작일`} value={value.start} onChange={(v) => onChange({ start: v })} />
        </Field>
        <Field label={endLabel}>
          <DateInput ariaLabel={`${name} ${endLabel}`} value={value.end} onChange={(v) => onChange({ end: v })} />
        </Field>
      </div>
      {/* 10억 이상 보증금이 잘리지 않게 보증금 칸을 조금 넓게. 좁은 폰·큰 글자에서는 위아래로 놓는다 */}
      <div className="flex flex-wrap gap-2 *:grow *:basis-[7.25rem] *:first:basis-[9.25rem] sm:gap-3 sm:*:basis-0 sm:*:first:basis-0">
        <Field label="보증금">
          <MoneyInput ariaLabel={`${name} 보증금`} value={value.deposit} onChange={(v) => onChange({ deposit: v })} />
        </Field>
        <Field label="월세">
          <MoneyInput ariaLabel={`${name} 월세`} value={value.rent} onChange={(v) => onChange({ rent: v })} />
        </Field>
      </div>
    </div>
  );
}

export default function WinWinRentalCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-win-win-rental-v1", INITIAL);
  const r = useMemo(() => judgeWinWin(s), [s]);
  const word = { ok: "요건 충족", fail: "요건 미달", wait: "입력해 주세요", invalid: "날짜 확인", old: "판정 안 함" }[r.verdict];
  const tone = r.verdict === "ok" ? "text-teal-700" : r.verdict === "wait" ? "text-gray-400" : "text-brand-700";
  const fails = r.reqs.filter((q) => q.status === "fail").length;
  const left = r.reqs.filter((q) => q.status === "wait").length;
  const early = !!s.sold && s.sold < "2026-10-01";

  const copyText = () =>
    [
      "상생임대주택 판정",
      ["결과", word].join("\t"),
      ...(r.deadline && r.verdict !== "fail" ? [["양도 기한", fmtDate(r.deadline)].join("\t")] : []),
      ...r.reqs.map((q) => [q.title, MARK[q.status].word, q.detail].join("\t")),
    ].join("\n");

  const inputs = (
    <>
      <Card title="1. 주택">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8.25rem,1fr))] gap-3">
          <Field label="취득일">
            <DateInput ariaLabel="주택 취득일" value={s.acquired} onChange={(v) => set({ acquired: v })} />
          </Field>
          <Field label="양도(예정)일" hint="몰라도 돼요">
            <DateInput ariaLabel="양도일" value={s.sold} onChange={(v) => set({ sold: v })} />
          </Field>
        </div>
      </Card>

      {/* 인쇄는 두 계약을 나란히 놓아 결과까지 한 쪽에 담는다 */}
      <div className="space-y-4 print:grid print:grid-cols-2 print:gap-2 print:space-y-0">
      <Card title="2. 직전 계약">
        <LeaseFields name="직전 계약" endLabel="실제 끝난 날" value={s.prev} onChange={(p) => set({ prev: { ...s.prev, ...p } })} />
        <div className="mt-3">
          <Chip on={s.inherited} onClick={() => set({ inherited: !s.inherited })}>
            전 주인에게서 넘겨받은 계약
          </Chip>
        </div>
      </Card>

      <Card title="3. 상생 계약 (5% 이하로 올린 계약)">
        <LeaseFields name="상생 계약" endLabel="끝나는 날" signedHint="계약금 받은 증빙이 있어야 해요" value={s.next} onChange={(p) => set({ next: { ...s.next, ...p } })} />
        <div className="mt-3">
          <Chip on={s.raised} onClick={() => set({ raised: !s.raised })}>
            임대기간 중에 또 올렸음
          </Chip>
        </div>
      </Card>
      </div>
    </>
  );

  const result = (
    <>
      <Card title="판정 결과">
        <span className={`text-[34px] font-bold leading-none tracking-tight sm:text-[40px] ${tone}`}>{word}</span>
        {r.verdict === "ok" && (
          <p className="mt-2.5 text-sm text-gray-600">
            {r.deadline ? (
              <>
                <b className="text-base text-gray-900">{fmtDate(r.deadline)}</b>까지 팔면 거주기간을 안 봐요.
              </>
            ) : (
              "거주기간을 안 봐요."
            )}
          </p>
        )}
        {r.verdict === "fail" && <p className="mt-2.5 text-sm text-gray-600">요건 {fails}개가 맞지 않아 거주기간 요건을 그대로 봐요.</p>}
        {r.verdict === "wait" && <p className="mt-2.5 text-sm text-gray-500">계약서 두 장의 날짜와 금액을 넣으면 바로 판정해요. 남은 요건 {left}개</p>}
        {r.verdict === "old" && <p className="mt-2.5 text-sm text-gray-600">2022.8.2. 전 양도는 요건이 다른 옛 규정이라 여기서 판정하지 않아요.</p>}
        {r.errors.map((e) => (
          <p key={e} className="mt-2.5 text-sm text-gray-600">
            {e}
          </p>
        ))}

        {r.reqs.length > 0 && (
          <ul className="mt-4 print:mt-2 divide-y divide-gray-100 border-y border-gray-100">
            {r.reqs.map((q) => (
              <li key={q.key} data-req={q.key} data-status={q.status} className="flex gap-3 py-2.5 print:py-1">
                <span className={`mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-xs font-bold ${MARK[q.status].cls}`}>
                  <span aria-hidden="true">{MARK[q.status].mark}</span>
                  <span className="sr-only">{MARK[q.status].word}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`text-sm font-medium ${q.status === "wait" ? "text-gray-500" : "text-gray-900"}`}>{q.title}</span>
                    <Link href={ART} aria-label={`소득세법 시행령 제155조의3 ${q.ref} 조문 보기`} className="shrink-0 text-xs text-gray-400 underline decoration-gray-300 underline-offset-2 hover:text-brand-700">
                      {q.ref}
                    </Link>
                  </div>
                  <p className={`mt-0.5 break-keep text-[13px] tabular-nums ${q.status === "fail" ? "text-brand-700" : "text-gray-500"}`}>{q.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 space-y-2 print:mt-2 print:space-y-1">
          {r.cautions.map((c) => (
            <Notice key={c} tone="warn">
              {c}
            </Notice>
          ))}
          {(r.verdict === "ok" || r.verdict === "wait") && <Notice>양도할 때 1세대 1주택(1주택으로 보는 경우 포함)이고 2년 이상 보유했어야 해요(취득 때 조정대상지역이어도 거주기간은 안 봐요). 신고기한까지 특례적용신고서와 두 계약서를 내야 해요.</Notice>}
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <p className="mb-3 break-keep text-[13px] text-gray-600 print:hidden">
            임대사업자로 등록한 집이라면{" "}
            <Link href="/calculator/rental-type" className="font-medium text-brand-700 underline decoration-brand-200 underline-offset-2 hover:text-brand-800">
              임대주택 유형 찾기
            </Link>
            에서 다른 혜택도 확인해 보세요.
          </p>
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>

      {r.steps.length > 0 && (
        <Card title="판정 과정">
          <Steps items={r.steps} />
        </Card>
      )}

      <Basis
        items={[
          { text: "상생임대주택 요건·양도 기한 — 소득세법 시행령 제155조의3", href: ART },
          { text: "거주기간을 보지 않는 규정: 1세대 1주택 비과세 — 같은 영 제154조", href: `${DECREE}#a154` },
          { text: "거주기간을 보지 않는 규정: 거주주택 특례 — 같은 영 제155조", href: `${DECREE}#a155` },
          { text: "거주기간을 보지 않는 규정: 장기보유특별공제 — 같은 영 제159조의4", href: `${DECREE}#a159-4` },
          { text: "임차인 사정으로 다시 계약한 경우의 기간 합산 — 소득세법 시행규칙 제74조의3", href: "/tax/income-tax/enforcement-rules#a74-3" },
          { text: "보증금·월세 전환 — 민간임대주택에 관한 특별법 제44조 제4항, 같은 법 시행규칙 제18조, 주택임대차보호법 제7조의2, 같은 법 시행령 제9조" },
          { text: "환산에 쓰는 기준금리는 임대차계약일 금리 — 렌트홈 공지(2023.1.13. 기준금리 인상 안내)", href: "https://www.renthome.go.kr/webportal/noticePop/noticePop26.jsp" },
          { text: "특례적용신고서 — 소득세법 시행규칙 별지 제83호의4서식" },
        ]}
        notes={[
          "2026년 12월 22일 국가법령정보센터 조문과 국세청 회신으로 확인했습니다. 기준금리는 한국은행 표(2026.11.26. 변경분까지)입니다.",
          "양도 기한은 2026.10.1. 이후 양도분부터입니다(대통령령 제36737호, 정부 2026년 세제개편안 적용시기). 가장 빠른 기한이 2027.12.31.이라 그 전에 판 집은 기한에 걸리지 않습니다.",
          "임차인 사정으로 중간에 나가고 보증금·월세를 올리지 않고 새로 계약했다면 두 기간을 합칩니다(영 제155조의3④). 이때는 새 계약이 끝나는 날을 넣으세요.",
          "취득하면서 넘겨받은 계약이라도 취득 뒤에 갱신한 계약은 직전 계약이 될 수 있습니다(사전-2026-법규재산-1279). 그때는 갱신한 계약을 넣으세요.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="상생임대주택 판정"
      lead="계약서 두 장의 날짜와 금액으로 거주요건 없이 팔 수 있는지, 언제까지 팔아야 하는지 확인합니다."
      asOf="2026년 12월 22일 현행 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        <p className="truncate text-sm text-gray-600">
          <b className={`text-lg ${tone}`}>{word}</b>
          {r.verdict === "ok" && <span className="ml-1.5 text-xs text-gray-400">{r.deadline ? `${fmtDate(r.deadline)}까지` : early ? "기한 없음" : ""}</span>}
        </p>
      }
    />
  );
}
