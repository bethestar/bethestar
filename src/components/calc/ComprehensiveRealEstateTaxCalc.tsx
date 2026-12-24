"use client";

import { Fragment, useMemo, useState } from "react";
import {
  ageAt,
  ageRateOf,
  calcHouseTax,
  calcHouseTax2027,
  calcLandTax,
  holdRate2027Of,
  holdRateOf,
  resRateOf,
  yearsHeld,
  type Detail,
  type HouseIn,
  type Special,
  type Status,
  type Who,
} from "@/lib/calc/comprehensiveRealEstateTax";
import PriceFinder from "./PriceFinder";
import { Basis, CalcPage, Card, Chip, DateInput, Field, MoneyInput, Notice, NumberInput, ResultTools, Segmented, Select, Steps, lawUrl, useSavedState, won } from "./CalcKit";

/** 종합부동산세법 법률 제22153호(2026.12.22. 공포, 2027.1.1. 시행) 판 — 국가법령정보센터 (시행일,공포번호,공포일) 주소 */
const LAW_22153 = "https://www.law.go.kr/법령/종합부동산세법/(20270101,22153,20261222)";

type HouseState = {
  price: number | null;
  sharePct: number | null;
  prevPrice: number | null;
  propTax: number | null;
  propOne: boolean;
  excluded: boolean;
  special: Special;
  /** 2027년 비교: 이 주택에 거주(없으면 첫 주택만 거주로 봄) */
  res?: boolean;
};

const newHouse = (p: Partial<HouseState> = {}): HouseState => ({ price: null, sharePct: 100, prevPrice: null, propTax: null, propOne: false, excluded: false, special: "none", ...p });

const INITIAL = {
  tab: "house" as "house" | "land",
  who: "person" as Who,
  status: "one" as Status,
  houses: [newHouse({ price: 1_800_000_000, propOne: true })] as HouseState[],
  birth: "",
  acquired: "",
  prevTotal: null as number | null,
  aggPrice: null as number | null,
  aggProp: null as number | null,
  aggPrev: null as number | null,
  aggPrevTotal: null as number | null,
  sepPrice: null as number | null,
  sepProp: null as number | null,
  sepPrev: null as number | null,
  sepPrevTotal: null as number | null,
  /** 2027년 개정법 비교 */
  cmp: false,
  growth: 0 as number | null,
  resYears: null as number | null,
  ratio27: 70 as number | null,
  /** 2027년 재산세 1세대 1주택 비율 43~45% 유지로 볼지 */
  prop27: false,
};

const STATUS: { value: Status; label: string; sub: string }[] = [
  { value: "one", label: "1주택 (단독명의)", sub: "세대원 중 나만 1채" },
  { value: "couple", label: "부부 공동명의 1주택", sub: "각자 vs 특례 비교" },
  { value: "onePlus", label: "1주택 + 특례주택", sub: "일시적 2주택·상속·지방 저가 등" },
  { value: "other", label: "그 밖 (다주택 등)", sub: "공제 9억원" },
];

const SPECIALS: { value: Special; label: string }[] = [
  { value: "none", label: "주된 주택(특례 아님)" },
  { value: "temp", label: "일시적 2주택 신규주택" },
  { value: "inherit", label: "상속주택" },
  { value: "local", label: "지방 저가주택(4억원 이하)" },
  { value: "land", label: "다른 주택의 부속토지" },
  { value: "pop", label: "인구감소지역 주택(조특법 §71의2)" },
  { value: "unsold", label: "지방 준공후미분양주택(조특법 §98의9)" },
];

const toIn = (h: HouseState): HouseIn => ({
  price: h.price ?? 0,
  sharePct: h.sharePct ?? 0,
  prevPrice: h.prevPrice,
  propTax: h.propTax,
  propOne: h.propOne,
  excluded: h.excluded,
  special: h.special,
});

export default function ComprehensiveRealEstateTaxCalc() {
  const [s, set, reset] = useSavedState("semuin-calc-crt-v1", INITIAL);
  const [pick, setPick] = useState<number | null>(null);

  const status: Status = s.who === "corp" ? "other" : s.status;
  const oneLike = s.who === "person" && status !== "other";
  const single = status === "one" || status === "couple";
  const houses = single ? s.houses.slice(0, 1) : s.houses;

  const hr = useMemo(
    () => calcHouseTax({ who: s.who, status, houses: houses.map(toIn), birth: s.birth, acquired: s.acquired, prevTotal: s.prevTotal }),
    [s.who, status, houses, s.birth, s.acquired, s.prevTotal],
  );
  const lr = useMemo(
    () =>
      calcLandTax(
        { price: s.aggPrice ?? 0, propTax: s.aggProp, prevPrice: s.aggPrev, prevTotal: s.aggPrevTotal },
        { price: s.sepPrice ?? 0, propTax: s.sepProp, prevPrice: s.sepPrev, prevTotal: s.sepPrevTotal },
      ),
    [s.aggPrice, s.aggProp, s.aggPrev, s.aggPrevTotal, s.sepPrice, s.sepProp, s.sepPrev, s.sepPrevTotal],
  );

  const resOf = (h: HouseState, k: number) => h.res ?? k === 0;
  const mainK = status === "onePlus" ? Math.max(0, houses.findIndex((h) => h.special === "none")) : 0;
  const hr27 = useMemo(() => {
    if (!s.cmp) return null;
    const g = s.growth ?? 0;
    return calcHouseTax2027(
      { who: s.who, status, houses: houses.map(toIn), birth: s.birth, acquired: s.acquired, prevTotal: null },
      {
        prices: houses.map((h) => (h.price ? Math.floor((h.price * (100 + g)) / 100) : null)),
        resident: houses.map((h, k) => resOf(h, k)),
        resYears: s.resYears,
        ratio: s.ratio27 ?? 0,
        propSpecial: s.prop27,
      },
    );
  }, [s.cmp, s.growth, s.resYears, s.ratio27, s.prop27, s.who, status, houses, s.birth, s.acquired]);

  const shown = hr.ok ? (pick !== null && pick < hr.results.length ? pick : hr.best) : 0;
  const d: Detail | null = hr.ok ? hr.results[shown] : null;

  const setHouse = (k: number, p: Partial<HouseState>) => set({ houses: s.houses.map((h, i) => (i === k ? { ...h, ...p } : h)) });
  const changeStatus = (v: Status) => {
    const first = s.houses[0] ?? newHouse();
    if (v === "one") set({ status: v, houses: [{ ...first, sharePct: 100, propOne: true, special: "none", excluded: false }] });
    else if (v === "couple") set({ status: v, houses: [{ ...first, sharePct: 50, propOne: true, special: "none", excluded: false }] });
    else if (v === "onePlus")
      set({ status: v, houses: [{ ...first, special: "none", excluded: false, propOne: false }, s.houses[1] ? { ...s.houses[1], special: s.houses[1].special === "none" ? "temp" : s.houses[1].special } : newHouse({ special: "temp" })] });
    else set({ status: v, houses: s.houses.map((h) => ({ ...h, special: "none" as Special })) });
    setPick(null);
  };

  const age = ageAt(s.birth, "2026-06-01");
  const held27 = yearsHeld(s.acquired, "2027-06-01");
  const held = yearsHeld(s.acquired, "2026-06-01");
  const allPrev = houses.length > 0 && houses.every((h) => (h.prevPrice ?? 0) > 0);

  /* ── 복사 ── */
  const copyText = () => {
    if (s.tab === "land") {
      if (!lr.ok) return "";
      return [
        "종합부동산세(토지분) 2026년",
        ["구분", "과세표준", "산출세액", "재산세 공제", "상한 초과", "종부세"].join("\t"),
        ...lr.parts.map((p) => [p.label, p.base, p.gross, p.propCredit, p.capExcess, p.crt].join("\t")),
        ["농어촌특별세", "", "", "", "", lr.farm].join("\t"),
        ["합계", "", "", "", "", lr.total].join("\t"),
      ].join("\n");
    }
    if (!d) return "";
    return [
      `종합부동산세(주택분) 2026년 · ${d.label}`,
      ["항목", "금액"].join("\t"),
      ["공시가격 합계", d.sum],
      ["공제", d.deduct],
      ["과세표준", d.base],
      ["산출세액", d.gross],
      ["재산세 공제", -d.propCredit],
      ["1세대 1주택자 세액공제", -d.credit],
      ["세부담 상한 초과", -d.capExcess],
      ["종합부동산세", d.crt],
      ["농어촌특별세", d.farm],
      ["합계", d.total],
    ]
      .map((r) => (Array.isArray(r) ? r.join("\t") : r))
      .join("\n");
  };

  /* ── 입력 ── */
  const houseInputs = (
    <>
      <Card title="1. 납세자">
        <div className="space-y-4">
          <Segmented
            ariaLabel="납세자"
            value={s.who}
            onChange={(v) => {
              set({ who: v });
              setPick(null);
            }}
            options={[
              { value: "person", label: "개인" },
              { value: "corp", label: "법인" },
            ]}
          />
          {s.who === "person" && (
            <div role="radiogroup" aria-label="보유 상황" className="grid grid-cols-2 gap-2">
              {STATUS.map((o) => {
                const on = o.value === status;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => changeStatus(o.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-800 hover:border-gray-400"}`}
                  >
                    <span className="block text-[13.5px] font-semibold leading-snug">{o.label}</span>
                    <span className={`mt-0.5 block text-[11.5px] leading-snug ${on ? "text-gray-300" : "text-gray-400"}`}>{o.sub}</span>
                  </button>
                );
              })}
            </div>
          )}
          {s.who === "corp" && <p className="text-xs leading-relaxed text-gray-400">법인은 공제 없이 2주택 이하 2.7%, 3주택 이상 5%를 적용합니다(법 제8조①2호, 제9조②3호).</p>}
        </div>
      </Card>

      <Card
        title="2. 주택 공시가격 (2026.6.1.)"
        aside={<span className="text-xs text-gray-400">공동주택·개별주택 가격</span>}
      >
        <div className="space-y-3">
          {houses.map((h, k) => (
            <HouseRow
              key={k}
              k={k}
              h={h}
              status={status}
              who={s.who}
              canDelete={!single && houses.length > 1}
              res={s.cmp && s.who === "person" && status === "other" ? resOf(h, k) : null}
              onChange={(p) => setHouse(k, p)}
              onDelete={() => set({ houses: s.houses.filter((_, i) => i !== k) })}
            />
          ))}
          {!single && (
            <button
              type="button"
              onClick={() => set({ houses: [...s.houses, newHouse({ special: status === "onePlus" ? "temp" : "none" })] })}
              className="flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border border-dashed print:hidden border-gray-300 text-sm font-medium text-gray-600 hover:border-gray-400 hover:bg-gray-50"
            >
              + 주택 추가
            </button>
          )}
          <p className="text-xs leading-relaxed text-gray-400">합산배제 신고한 임대주택·사원용 주택 등은 빼고 넣으세요(법 제8조②).</p>
        </div>
      </Card>

      {oneLike && (
        <Card title={status === "couple" ? "3. 공동명의 1주택자 공제 (신청자)" : "3. 1세대 1주택자 세액공제"}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="생년월일" hint={age !== null ? `2026.6.1. 만 ${age}세 → 연령 공제 ${ageRateOf(age)}%` : "만 60세 이상이면 20~40%"}>
              <DateInput ariaLabel="생년월일" value={s.birth} onChange={(v) => set({ birth: v })} />
            </Field>
            <Field label="주택 취득일" hint={held !== null ? `보유 ${held}년 → 보유 공제 ${holdRateOf(held)}%` : "5년 이상 보유면 20~50%"}>
              <DateInput ariaLabel="주택 취득일" value={s.acquired} onChange={(v) => set({ acquired: v })} />
            </Field>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-gray-400">두 공제 합계 80% 한도. 배우자에게 상속받은 주택은 피상속인 취득일, 재건축 주택은 멸실 전 주택 취득일부터 셉니다(시행령 제4조의5).</p>
        </Card>
      )}

      {s.who === "person" && (
        <Card title={`${oneLike ? "4" : "3"}. 세부담 상한 (직전 연도 150%)`}>
          {allPrev ? (
            <Notice>각 주택의 작년 공시가격으로 직전 연도 세액상당액을 자동 계산합니다(시행령 제5조②).</Notice>
          ) : (
            <div className="space-y-2">
              <Field label="직전 연도 총세액상당액 (선택)" hint="주택분 재산세 + 종부세. 각 주택의 '작년 공시가격'을 모두 넣으면 자동으로 계산해 이 칸은 안 씁니다.">
                <MoneyInput ariaLabel="직전 연도 총세액상당액" value={s.prevTotal} onChange={(v) => set({ prevTotal: v })} placeholder="비우면 상한 미적용" />
              </Field>
            </div>
          )}
        </Card>
      )}

      <Card
        title="2027년과 비교"
        aside={
          <button
            type="button"
            role="switch"
            aria-checked={s.cmp}
            aria-label="2027년 개정법과 비교"
            onClick={() => set({ cmp: !s.cmp })}
            className={`relative h-7 w-12 rounded-full transition ${s.cmp ? "bg-brand-600" : "bg-gray-300"}`}
          >
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${s.cmp ? "left-[22px]" : "left-0.5"}`} />
          </button>
        }
      >
        {!s.cmp ? (
          <p className="text-xs leading-relaxed text-gray-400">2026.12.22. 공포된 개정법(2027년 시행)으로 내년 세금을 나란히 계산합니다.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="2027년 공시가격 변동" hint="모든 주택에 같은 비율">
                <NumberInput ariaLabel="2027년 공시가격 변동률" value={s.growth} onChange={(v) => set({ growth: v })} unit="%" min={-50} max={100} step={0.1} />
              </Field>
              <Field label="공정시장가액비율" hint="정부 발표 70% · 시행령 미정">
                <NumberInput ariaLabel="2027년 공정시장가액비율" value={s.ratio27} onChange={(v) => set({ ratio27: v })} unit="%" min={70} max={100} step={1} />
              </Field>
            </div>
            {s.who === "person" && houses.some((h) => h.propOne) && (
              <Field label="재산세 1주택 공정시장가액비율 (2027년)" hint={s.prop27 ? "2026년처럼 43~45%가 이어진다고 보고 계산" : "아직 안 정해져 현행 시행령 본문 60%로 계산"}>
                <Segmented
                  ariaLabel="2027년 재산세 1주택 공정시장가액비율"
                  value={s.prop27 ? "keep" : "base"}
                  onChange={(v) => set({ prop27: v === "keep" })}
                  options={[
                    { value: "base", label: "60% (현행 본문)" },
                    { value: "keep", label: "43~45% 유지" },
                  ]}
                />
              </Field>
            )}
            {s.who === "person" && status !== "other" && (
              <div className="grid grid-cols-2 items-end gap-3">
                <Field label={status === "couple" ? "공동명의 주택에" : "주된 주택에"}>
                  <Segmented
                    ariaLabel="거주 여부"
                    value={houses[mainK] && resOf(houses[mainK], mainK) ? "y" : "n"}
                    onChange={(v) => setHouse(mainK, { res: v === "y" })}
                    options={[
                      { value: "y", label: "거주" },
                      { value: "n", label: "비거주" },
                    ]}
                  />
                </Field>
                <Field label="거주기간" hint={s.resYears !== null ? `거주 공제 ${resRateOf(s.resYears)}%${held27 !== null ? ` · 보유 ${holdRate2027Of(held27)}%` : ""}` : "5년 이상이면 20~50%"}>
                  <NumberInput ariaLabel="거주기간" value={s.resYears} onChange={(v) => set({ resYears: v })} unit="년" min={0} max={80} step={1} />
                </Field>
              </div>
            )}
            {s.who === "person" && status === "other" && <p className="text-xs leading-relaxed text-gray-400">거주하는 주택에 &lsquo;거주&rsquo;를 켜세요. 공제 = 4억원 + 5억원 × 거주주택 가액 ÷ 주택 가액 합계.</p>}
            <p className="text-xs leading-relaxed text-gray-400">
              {status === "other" || s.who === "corp"
                ? "취학·질병·근무 등 부득이한 사유로 1년 이상 살다 떠난 주택도 거주로 봅니다(개정법 제8조②, 4회 한도)."
                : "거주기간은 보유 중 실제 산 기간 합계. 부득이한 사유로 못 산 기간은 4년까지 넣습니다(개정법 제9조⑩). 2027년만 보유기간 공제(10~25%)와 큰 쪽을 씁니다."}
            </p>
          </div>
        )}
      </Card>
    </>
  );

  const landInputs = (
    <>
      <LandCard
        title="종합합산 토지"
        hint="공제 5억원 · 1~3%"
        price={s.aggPrice}
        prop={s.aggProp}
        prev={s.aggPrev}
        prevTotal={s.aggPrevTotal}
        onChange={(p) => set({ aggPrice: p.price, aggProp: p.prop, aggPrev: p.prev, aggPrevTotal: p.prevTotal })}
      />
      <LandCard
        title="별도합산 토지"
        hint="공제 80억원 · 0.5~0.7%"
        price={s.sepPrice}
        prop={s.sepProp}
        prev={s.sepPrev}
        prevTotal={s.sepPrevTotal}
        onChange={(p) => set({ sepPrice: p.price, sepProp: p.prop, sepPrev: p.prev, sepPrevTotal: p.prevTotal })}
      />
    </>
  );

  const inputs = (
    <>
      <Segmented
        ariaLabel="과세 대상"
        value={s.tab}
        onChange={(v) => set({ tab: v })}
        options={[
          { value: "house", label: "주택분" },
          { value: "land", label: "토지분" },
        ]}
      />
      {s.tab === "house" ? houseInputs : landInputs}
    </>
  );

  /* ── 결과 ── */
  const big = (total: number, sub: string) => (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-[38px] font-bold leading-none tracking-tight tabular-nums text-gray-900 sm:text-[44px]">
        {won(total)}
        <span className="ml-1 text-base font-medium text-gray-400">원</span>
      </span>
      <span className="text-sm text-gray-500">{sub}</span>
    </div>
  );

  const houseResult = !hr.ok ? (
    <Card title="내야 할 세금">
      <p className="py-6 text-center text-sm text-gray-400">{hr.message}</p>
    </Card>
  ) : (
    d && (
      <>
        <Card title="내야 할 세금" aside={<span className="text-xs text-gray-400">12월 1~15일 납부</span>}>
          {hr.results.length > 1 && (
            <div className="mb-4 grid grid-cols-2 gap-2">
              {hr.results.map((x, k) => {
                const on = k === shown;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPick(k)}
                    aria-pressed={on}
                    className={`relative rounded-xl border px-3 py-2.5 text-left transition ${on ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-gray-200 hover:border-gray-400"}`}
                  >
                    {k === hr.best && <span className="absolute right-2 top-2 rounded-full bg-brand-600 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">유리</span>}
                    <span className="block pr-9 text-[12.5px] leading-snug text-gray-600">{k === 0 ? "부부 각자 과세" : "공동명의 특례"}</span>
                    <span className="mt-0.5 block text-lg font-bold tabular-nums text-gray-900">{won(x.total)}원</span>
                  </button>
                );
              })}
            </div>
          )}
          {big(d.total, d.total > 0 ? "종부세 + 농어촌특별세" : "종합부동산세 없음")}
          {hr.results.length > 1 && (
            <p className="mt-2 text-[13px] text-gray-600">
              {hr.results[0].total === hr.results[1].total
                ? "두 방식의 세액이 같습니다."
                : `${hr.best === 1 ? "공동명의 1주택자 특례" : "부부 각자 과세"}가 ${won(Math.abs(hr.results[0].total - hr.results[1].total))}원 적습니다.`}
            </p>
          )}
          <div className="mt-4 -mx-1 overflow-x-auto">
            <table className="w-full text-[13.5px] tabular-nums">
              <tbody className="text-gray-800">
                <Row label="공시가격 합계(지분 반영)" v={d.sum} />
                <Row label={`공제${d.deduct === 1_200_000_000 ? "(1세대 1주택자)" : ""}`} v={-d.deduct} muted />
                <Row label="과세표준(× 60%)" v={d.base} strong />
                <Row label={`산출세액 · ${d.rateName}`} v={d.gross} />
                <Row label={`재산세 공제${d.propAuto ? " (재산세 자동 계산)" : ""}`} v={-d.propCredit} muted />
                {d.creditRate > 0 && <Row label={`1세대 1주택자 세액공제 ${d.creditRate}%`} v={-d.credit} muted />}
                {d.capExcess > 0 && <Row label="세부담 상한 초과분" v={-d.capExcess} muted />}
                <Row label="종합부동산세" v={d.crt} strong top />
                <Row label="농어촌특별세(20%)" v={d.farm} />
                <tr className="border-t-2 border-gray-900 font-bold">
                  <td className="px-1 py-2 text-left">합계</td>
                  <td className="px-1 py-2 text-right">{won(d.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {d.installment > 0 && (
            <div className="mt-3">
              <Notice>
                분납 가능: 종부세 중 <b className="tabular-nums">{won(d.installment)}원</b>까지 납부기한 뒤 6개월 안에 나눠 낼 수 있습니다(법 제20조, 시행령 제16조). 주택분·토지분이 둘 다 있으면 두 종부세를 합친 금액으로 다시 판단합니다.
              </Notice>
            </div>
          )}
          {d.warnings.map((w, i) => (
            <div key={i} className="mt-3">
              <Notice tone="warn">{w}</Notice>
            </div>
          ))}
          <div className="mt-4 border-t border-gray-100 pt-4">
            <ResultTools copyText={copyText} onReset={reset} />
          </div>
        </Card>
        <Card title="계산 과정">
          <Steps items={d.steps} />
        </Card>
        {hr27 && <Compare27 d26={d} r27={hr27} />}
      </>
    )
  );

  const landResult = !lr.ok ? (
    <Card title="내야 할 세금">
      <p className="py-6 text-center text-sm text-gray-400">{lr.message}</p>
    </Card>
  ) : (
    <>
      <Card title="내야 할 세금" aside={<span className="text-xs text-gray-400">12월 1~15일 납부</span>}>
        {big(lr.total, lr.total > 0 ? "종부세 + 농어촌특별세" : "종합부동산세 없음")}
        <div className="mt-4 -mx-1">
          <table className="w-full text-[13.5px] tabular-nums">
            <tbody className="text-gray-800">
              {lr.parts.map((p) => (
                <Fragment key={p.kind}>
                  <tr>
                    <td colSpan={2} className="px-1 pb-1 pt-3 text-left text-xs font-semibold text-gray-500">
                      {p.label}
                    </td>
                  </tr>
                  <Row label="과세표준" v={p.base} />
                  <Row label="산출세액" v={p.gross} />
                  <Row label={`재산세 공제${p.propAuto ? " (재산세 자동 계산)" : ""}`} v={-p.propCredit} muted />
                  {p.capExcess > 0 && <Row label="세부담 상한 초과분" v={-p.capExcess} muted />}
                  <Row label="종합부동산세" v={p.crt} strong />
                </Fragment>
              ))}
              <Row label="농어촌특별세(20%)" v={lr.farm} top />
              <tr className="border-t-2 border-gray-900 font-bold">
                <td className="px-1 py-2 text-left">합계</td>
                <td className="px-1 py-2 text-right">{won(lr.total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {lr.installment > 0 && (
          <div className="mt-3">
            <Notice>
              분납 가능: 종부세 중 <b className="tabular-nums">{won(lr.installment)}원</b>까지 납부기한 뒤 6개월 안에 나눠 낼 수 있습니다(법 제20조, 시행령 제16조). 주택분·토지분이 둘 다 있으면 두 종부세를 합친 금액으로 다시 판단합니다.
            </Notice>
          </div>
        )}
        {lr.warnings.map((w, i) => (
          <div key={i} className="mt-3">
            <Notice tone="warn">{w}</Notice>
          </div>
        ))}
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ResultTools copyText={copyText} onReset={reset} />
        </div>
      </Card>
      <Card title="계산 과정">
        <Steps items={lr.parts.flatMap((p) => p.steps.map((x) => `[${p.label}] ${x}`)).concat(lr.crt > 0 ? [`종부세 ${won(lr.crt)}원 × 20% = 농어촌특별세 ${won(lr.farm)}원`] : [])} />
      </Card>
    </>
  );

  const result = (
    <>
      {s.tab === "house" ? houseResult : landResult}
      <Basis
        items={[
          { text: "주택 과세표준(공제 12억·9억·법인 0원, 공정시장가액비율) — 종합부동산세법 제8조①, 시행령 제2조의4①(60%)", href: lawUrl("종합부동산세법", "제8조") },
          { text: "1주택 + 부속토지·일시적 2주택·상속주택·지방 저가주택 = 1세대 1주택자 — 같은 법 제8조④, 시행령 제4조의2", href: lawUrl("종합부동산세법시행령", "제4조의2") },
          { text: "1주택 + 인구감소지역 주택 = 1세대 1주택자 — 조세특례제한법 제71조의2②", href: lawUrl("조세특례제한법", "제71조의2") },
          { text: "1주택 + 수도권 밖 준공후미분양주택 = 1세대 1주택자 — 조세특례제한법 제98조의9②", href: lawUrl("조세특례제한법", "제98조의9") },
          { text: "주택 세율(2주택 이하·3주택 이상·법인), 재산세 공제, 1세대 1주택자 세액공제(80% 한도) — 같은 법 제9조", href: lawUrl("종합부동산세법", "제9조") },
          { text: "재산세 공제 계산식·주택 수 계산 — 시행령 제4조의3, 분자 세율 0.4%·분모 누진세율은 시행규칙 별지 제35호서식 작성요령", href: lawUrl("종합부동산세법시행령", "제4조의3") },
          { text: "세부담 상한 150% — 같은 법 제10조, 시행령 제5조(직전 연도 법령으로 다시 계산)", href: lawUrl("종합부동산세법", "제10조") },
          { text: "부부 공동명의 1주택자 특례 — 같은 법 제10조의2, 시행령 제5조의2", href: lawUrl("종합부동산세법", "제10조의2") },
          { text: "토지 과세표준·세율·상한 — 같은 법 제13조·제14조·제15조, 시행령 제5조의3·제6조·제7조", href: lawUrl("종합부동산세법", "제14조") },
          { text: "재산세 공정시장가액비율(주택 60%, 2026년 1세대 1주택 43~45%, 토지 70%) — 지방세법 시행령 제109조①", href: lawUrl("지방세법시행령", "제109조") },
          { text: "재산세 세율·1세대 1주택 특례세율(9억원 이하) — 지방세법 제111조①, 제111조의2", href: lawUrl("지방세법", "제111조의2") },
          { text: "농어촌특별세 20% — 농어촌특별세법 제5조①8호", href: lawUrl("농어촌특별세법", "제5조") },
          ...(s.cmp
            ? [
                {
                  text: "2027년 비교: 종합부동산세법 법률 제22153호(2026.12.22. 공포, 2027.1.1. 시행) — 납세의무 기준(1세대 1주택 14억·그 밖 9억 초과, 제7조①), 공제 14억·12억·9억·6억·4억+5억×거주비율, 2027년 세율표, 거주·보유 세액공제, 공제 한도 800만원. 공정시장가액비율 기본 70%는 2026.8.3. 정부 세제개편안 발표(시행령 미개정)",
                  href: LAW_22153,
                },
              ]
            : []),
          { text: "분납(250만원 초과) — 종합부동산세법 제20조, 시행령 제16조", href: lawUrl("종합부동산세법시행령", "제16조") },
          { text: "10원 미만 끝수 버림 — 국고금 관리법 제47조①", href: lawUrl("국고금관리법", "제47조") },
        ]}
        notes={[
          "결과는 참고용 예상세액입니다. 재산세 감면·조례에 따른 세율 가감·공시가격 정정 등이 있으면 실제 고지세액과 다를 수 있고, 홈택스 간이세액계산과는 끝수 처리 때문에 10원 안팎 차이가 날 수 있습니다.",
          "2026년 귀속(과세기준일 2026.6.1.) 현행 법령 기준입니다. '2027년과 비교'는 2026.12.22. 공포된 개정법(법률 제22153호)으로 계산하며, 시행령으로 정할 값(공정시장가액비율, 거주 판정, 재산세 1세대 1주택 비율)은 확정되지 않았습니다.",
          "재산세를 비워 두면 공시가격으로 자동 계산합니다. 재산세 과세표준상한(지방세법 제110조③)·조례 세율 가감이 있으면 고지서 재산세(도시지역분·지방교육세 제외)를 넣어야 정확합니다.",
          "반영하지 않은 것: 합산배제 판정(해당 주택은 빼고 입력), 공익법인 등 일반 누진세율 법인, 감면, 신탁주택, 토지 재산세 세부담 상한(지방세법 제122조, 고지서 재산세를 넣으면 반영).",
          "재산세 공제 분자는 개인은 0.4%(시행규칙 별지 제35호서식 작성방법 6), 법인은 재산세 누진세율(시행령 제4조의3① 표준세율, 홈택스 간이세액계산 방식)로 계산합니다. 주택마다 재산세 공정시장가액비율이 다르면 공시가격(지분 반영)으로 가중 평균합니다(국세청 서면-2023-부동산-2107).",
          "나이는 생일 당일에 한 살, 보유기간은 취득일과 같은 날이 돌아오면 1년으로 셉니다.",
        ]}
      />
    </>
  );

  const barTotal = s.tab === "house" ? (hr.ok && d ? d.total : null) : lr.ok ? lr.total : null;
  return (
    <CalcPage
      title="종합부동산세 계산기"
      lead="주택·토지 공시가격만 넣으면 재산세 공제, 1세대 1주택자 세액공제, 세부담 상한, 농어촌특별세까지 한 번에 계산합니다."
      asOf="2026년 귀속 · 2026년 12월 15일 현행 법령 기준"
      inputs={inputs}
      result={result}
      mobileBar={
        barTotal !== null ? (
          <p className="truncate text-sm text-gray-600">
            합계 <b className="text-lg tabular-nums text-gray-900">{won(barTotal)}</b>원<span className="ml-1 text-xs text-gray-400">종부세+농특세</span>
          </p>
        ) : (
          <p className="truncate text-sm text-gray-500">{s.tab === "house" ? (hr.ok ? "" : hr.message) : lr.ok ? "" : lr.message}</p>
        )
      }
    />
  );
}

function Row({ label, v, muted, strong, top }: { label: string; v: number; muted?: boolean; strong?: boolean; top?: boolean }) {
  return (
    <tr className={`${top ? "border-t border-gray-300" : ""} border-b border-gray-100 ${strong ? "font-semibold" : ""}`}>
      <td className={`px-1 py-2 text-left ${muted ? "text-gray-500" : ""}`}>{label}</td>
      <td className={`px-1 py-2 text-right ${muted ? "text-gray-500" : ""}`}>{v < 0 ? `−${won(-v)}` : won(v)}</td>
    </tr>
  );
}

function HouseRow({
  k,
  h,
  status,
  who,
  canDelete,
  res,
  onChange,
  onDelete,
}: {
  k: number;
  h: HouseState;
  status: Status;
  who: Who;
  canDelete: boolean;
  /** 2027년 비교(그 밖): 거주 여부. null이면 숨김 */
  res: boolean | null;
  onChange: (p: Partial<HouseState>) => void;
  onDelete: () => void;
}) {
  const [more, setMore] = useState(false);
  const [find, setFind] = useState(false);
  const [filled, setFilled] = useState("");
  const couple = status === "couple";
  const spouse = couple && h.sharePct !== null && h.sharePct < 100 ? Math.round((100 - h.sharePct) * 100) / 100 : null;
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-gray-700">주택 {k + 1}</span>
        <span className="ml-auto" />
        <button
          type="button"
          onClick={() => setFind(!find)}
          aria-expanded={find}
          className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold print:hidden ${find ? "bg-gray-900 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100"}`}
        >
          {find ? "닫기" : "주소로 찾기"}
        </button>
        {canDelete && (
          <button type="button" onClick={onDelete} className="rounded-lg px-2 py-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700 print:hidden" aria-label={`주택 ${k + 1} 삭제`}>
            삭제
          </button>
        )}
      </div>
      {find && (
        <div className="mb-2">
          <PriceFinder
            mode="house"
            year={2026}
            onApply={(f) => {
              onChange({ ...(f.now !== null ? { price: f.now } : {}), prevPrice: f.prev });
              setFilled(f.label);
              setFind(false);
              setMore(true);
            }}
          />
        </div>
      )}
      {filled && !find && <p className="mb-1.5 truncate text-xs text-gray-500">📍 {filled}</p>}
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
        <Field label="공시가격(주택 전체)">
          <MoneyInput ariaLabel={`주택 ${k + 1} 공시가격`} value={h.price} onChange={(v) => onChange({ price: v })} />
        </Field>
        <Field label={couple ? "신청자 지분" : "내 지분"}>
          <NumberInput ariaLabel={`주택 ${k + 1} 지분`} value={h.sharePct} onChange={(v) => onChange({ sharePct: v })} unit="%" min={0.01} max={100} step={0.01} />
        </Field>
      </div>
      {couple && <p className="mt-1 text-xs text-gray-400">배우자 지분 {spouse ?? "-"}%</p>}
      {status === "onePlus" && (
        <div className="mt-2">
          <Field label="특례 종류">
            <Select ariaLabel={`주택 ${k + 1} 특례 종류`} value={h.special} onChange={(v) => onChange({ special: v })} options={SPECIALS} />
          </Field>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {who === "person" && (
          <Chip on={h.propOne} onClick={() => onChange({ propOne: !h.propOne })}>
            재산세 1세대 1주택
          </Chip>
        )}
        {status === "other" && (
          <Chip on={h.excluded} onClick={() => onChange({ excluded: !h.excluded })}>
            주택 수 제외
          </Chip>
        )}
        {res !== null && (
          <Chip on={res} onClick={() => onChange({ res: !res })}>
            거주 (2027)
          </Chip>
        )}
        <button type="button" onClick={() => setMore(!more)} className="min-h-9 rounded-full px-3 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-800 print:hidden" aria-expanded={more}>
          {more ? "접기 ⌃" : "작년 공시가격·재산세 ⌄"}
        </button>
      </div>
      {h.excluded && status === "other" && <p className="mt-1 text-xs leading-relaxed text-gray-400">상속주택(5년 이내·지분 40% 이하·지분 공시가 6억(수도권 밖 3억) 이하), 무허가 주택 부속토지, 소형 신축·지방 미분양·인구감소지역 주택 등(시행령 제4조의3③3호). 과세표준에는 들어갑니다.</p>}
      {more && (
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="작년 공시가격(2025.6.1.)" hint="세부담 상한 자동 계산">
            <MoneyInput ariaLabel={`주택 ${k + 1} 작년 공시가격`} value={h.prevPrice} onChange={(v) => onChange({ prevPrice: v })} placeholder="선택" />
          </Field>
          <Field label={couple ? "올해 재산세(주택 전체)" : "올해 재산세(내 지분)"} hint="고지서 재산세. 도시지역분·지방교육세 제외">
            <MoneyInput ariaLabel={`주택 ${k + 1} 올해 재산세`} value={h.propTax} onChange={(v) => onChange({ propTax: v })} placeholder="비우면 자동" />
          </Field>
        </div>
      )}
    </div>
  );
}

function LandCard({
  title,
  hint,
  price,
  prop,
  prev,
  prevTotal,
  onChange,
}: {
  title: string;
  hint: string;
  price: number | null;
  prop: number | null;
  prev: number | null;
  prevTotal: number | null;
  onChange: (p: { price: number | null; prop: number | null; prev: number | null; prevTotal: number | null }) => void;
}) {
  const [more, setMore] = useState(false);
  const [find, setFind] = useState(false);
  const [lots, setLots] = useState<string[]>([]);
  const v = { price, prop, prev, prevTotal };
  return (
    <Card title={title} aside={<span className="text-xs text-gray-400">{hint}</span>}>
      <Field label="개별공시지가 × 면적 합계(2026.1.1.)" hint={title.startsWith("종합") ? "나대지·잡종지 등" : "상가·사무실 등 건물의 부속토지"}>
        <MoneyInput ariaLabel={`${title} 공시가격 합계`} value={price} onChange={(x) => onChange({ ...v, price: x })} />
      </Field>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFind(!find)}
          aria-expanded={find}
          className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold print:hidden ${find ? "bg-gray-900 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100"}`}
        >
          {find ? "닫기" : "필지 주소로 더하기"}
        </button>
        {lots.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setLots([]);
              onChange({ ...v, price: null, prev: null });
            }}
            className="min-h-8 rounded-lg px-2 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700 print:hidden"
          >
            더한 필지 {lots.length}개 비우기
          </button>
        )}
      </div>
      {find && (
        <div className="mt-2">
          <PriceFinder
            mode="land"
            year={2026}
            applyLabel="합계에 더하기"
            onApply={(f) => {
              onChange({ ...v, price: (price ?? 0) + (f.now ?? 0), prev: f.prev === null || (lots.length > 0 && prev === null) ? null : (prev ?? 0) + f.prev });
              setLots([...lots, f.label]);
              setMore(true);
            }}
          />
        </div>
      )}
      {lots.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-gray-500">
          {lots.map((l, i) => (
            <li key={i} className="truncate">
              📍 {l}
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setMore(!more)} className="mt-2 min-h-9 rounded-full px-3 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-800 print:hidden" aria-expanded={more}>
        {more ? "접기 ⌃" : "재산세·세부담 상한 ⌄"}
      </button>
      {more && (
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="올해 재산세" hint="고지서 토지분 재산세(도시지역분 제외)">
            <MoneyInput ariaLabel={`${title} 올해 재산세`} value={prop} onChange={(x) => onChange({ ...v, prop: x })} placeholder="비우면 자동" />
          </Field>
          <Field label="작년 공시가격 합계" hint="세부담 상한 자동 계산">
            <MoneyInput ariaLabel={`${title} 작년 공시가격`} value={prev} onChange={(x) => onChange({ ...v, prev: x })} placeholder="선택" />
          </Field>
          {!(prev && prev > 0) && (
            <Field label="또는 직전 연도 총세액상당액" hint="재산세 + 종부세">
              <MoneyInput ariaLabel={`${title} 직전 연도 총세액`} value={prevTotal} onChange={(x) => onChange({ ...v, prevTotal: x })} placeholder="선택" />
            </Field>
          )}
        </div>
      )}
    </Card>
  );
}

/** 2026년(현행) vs 2027년(법률 제22153호) 나란히 보기 */
function Compare27({ d26, r27 }: { d26: Detail; r27: ReturnType<typeof calcHouseTax2027> }) {
  const [open, setOpen] = useState(false);
  if (!r27.ok)
    return (
      <Card title="2026년 vs 2027년">
        <p className="py-4 text-center text-sm text-gray-400">{r27.message}</p>
      </Card>
    );
  const d = r27.results[r27.best];
  const diff = d.total - d26.total;
  const rows: [string, number, number][] = [
    ["공시가격 합계(지분 반영)", d26.sum, d.sum],
    ["공제", -d26.deduct, d.exempt !== null ? 0 : -d.deduct],
    ["과세표준", d26.base, d.base],
    ["산출세액", d26.gross, d.gross],
    ["재산세 공제", -d26.propCredit, -d.propCredit],
    ["1세대 1주택자 세액공제", -d26.credit, -d.credit],
    ["세부담 상한 초과분", -d26.capExcess, -d.capExcess],
    ["종합부동산세", d26.crt, d.crt],
    ["농어촌특별세", d26.farm, d.farm],
  ];
  const fmt = (v: number) => (v < 0 ? `−${won(-v)}` : won(v));
  return (
    <Card title="2026년 vs 2027년" aside={<span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">2027년 시행 · 공포됨</span>}>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-gray-200 px-3 py-2.5">
          <span className="block text-[12.5px] text-gray-500">2026년 (현행)</span>
          <span className="mt-0.5 block text-xl font-bold tabular-nums text-gray-900">{won(d26.total)}원</span>
        </div>
        <div className="rounded-xl border border-brand-500 bg-brand-50 px-3 py-2.5 ring-1 ring-brand-500">
          <span className="block text-[12.5px] text-gray-600">2027년 (개정법)</span>
          <span className="mt-0.5 block text-xl font-bold tabular-nums text-gray-900">{won(d.total)}원</span>
        </div>
      </div>
      <p className="mt-2 text-[13px] text-gray-700">
        {diff === 0 ? "두 해 세액이 같습니다." : <>2027년이 <b className="tabular-nums">{won(Math.abs(diff))}원</b> {diff > 0 ? "많습니다" : "적습니다"}.</>}
        {r27.results.length > 1 && <span className="text-gray-500"> (2027년은 {r27.best === 1 ? "공동명의 특례" : "부부 각자 과세"} 기준)</span>}
      </p>
      {d.exempt !== null && (
        <div className="mt-3">
          <Notice tone="info">
            공시가격 합계가 {d.exempt === 1_400_000_000 ? "1세대 1주택자 기준 14억원" : r27.results.length > 1 ? "부부 각자 기준 9억원" : "납세의무 기준 9억원"}을 넘지 않아 2027년에는 종합부동산세가 없습니다(개정법 제7조①{d.exempt === 1_400_000_000 ? "1호" : "3호"}).
          </Notice>
        </div>
      )}
      <div className="mt-3 -mx-1 overflow-x-auto">
        <table className="w-full text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-gray-200 text-xs text-gray-500">
              <th className="px-1 py-1.5 text-left font-medium">항목</th>
              <th className="px-1 py-1.5 text-right font-medium">2026년</th>
              <th className="px-1 py-1.5 text-right font-medium">2027년</th>
            </tr>
          </thead>
          <tbody className="text-gray-800">
            {rows.map(([l, a, b]) =>
              a === 0 && b === 0 ? null : (
                <tr key={l} className={`border-b border-gray-100 ${l === "종합부동산세" || l === "과세표준" ? "font-semibold" : ""}`}>
                  <td className="px-1 py-2 text-left">{l}</td>
                  <td className="px-1 py-2 text-right">{fmt(a)}</td>
                  <td className="px-1 py-2 text-right">{fmt(b)}</td>
                </tr>
              ),
            )}
            <tr className="border-t-2 border-gray-900 font-bold">
              <td className="px-1 py-2 text-left">합계</td>
              <td className="px-1 py-2 text-right">{won(d26.total)}</td>
              <td className="px-1 py-2 text-right">{won(d.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-gray-400">
        참고: 재산세(자동 계산) 2026년 {won(d26.propTotal)}원 → 2027년 {won(d.propTotal)}원. 2027년 재산세 1세대 1주택 공정시장가액비율은 매년 시행령으로 정하며(2023~2026년 43~45%) 2027년분은 아직 정해지지 않았습니다.
      </p>
      <div className="mt-3 space-y-2">
        <Notice tone="warn">개정법은 2026.12.22. 공포됐습니다(법률 제22153호, 2027.1.1. 시행). 공정시장가액비율·거주 판정 기준 등은 아직 시행령이 개정되지 않아 결과가 바뀔 수 있습니다.</Notice>
        {d.warnings.map((w, i) => (
          <Notice key={i} tone="warn">
            {w}
          </Notice>
        ))}
      </div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-3 min-h-9 rounded-full px-3 text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-800">
        {open ? "2027년 계산 과정 접기 ⌃" : "2027년 계산 과정 ⌄"}
      </button>
      {open && (
        <div className="mt-2">
          <Steps items={d.steps} />
        </div>
      )}
    </Card>
  );
}
