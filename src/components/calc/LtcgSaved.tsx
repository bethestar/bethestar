"use client";

/**
 * 저장한 양도소득세 계산과 같은 해 합산(회원만). 계산은 src/lib/calc/ltcgCombine.ts.
 * 저장된 입력값으로 열 때마다 다시 계산한다. 같은 의뢰인·같은 해끼리만 고를 수 있다.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calcLtcg, validateLtcg, type LtcgInput, type LtcgResult } from "@/lib/calc/ltcg";
import { calcCombined, COMBINE_MAX, type CombineResult } from "@/lib/calc/ltcgCombine";
import { addSave, deleteAllSaves, deleteSave, listSaves, SaveError, updateSave, type LtcgSave } from "@/lib/ltcgSaves";
import { Basis, CalcPage, Card, Field, MoneyInput, Notice, ResultTools, signed, Steps, won } from "./CalcKit";
import { Pick } from "./LtcgExtraFields";
import { SAVED_PATH } from "./LtcgSaveBox";
import { openState, read, saveTitle, STATE_KEY, type State } from "./ltcgState";
import { useMember } from "./useMember";

const CALC = "/calculator/capital-gains";
const LAW = "/tax/income-tax/law";
const DECREE = "/tax/income-tax/enforcement-decree";
const TAXLAW = "https://taxlaw.nts.go.kr/qt/USEQTA002P.do?ntstDcmId=";

interface Entry {
  row: LtcgSave;
  s: State;
  title: string;
  input: LtcgInput;
  /** 지금 규칙으로 다시 계산한 결과. 넣은 값으로 계산할 수 없으면 null */
  r: LtcgResult | null;
}
function entryOf(row: LtcgSave): Entry {
  const s = openState(row.input);
  const { missing, input } = read(s);
  const ok = !missing.length && !validateLtcg(input).length;
  return { row, s, title: saveTitle(s), input, r: ok ? calcLtcg(input) : null };
}
const minus = (n: number) => (n ? -n : 0);
const text = "text-[13px] leading-relaxed text-gray-600";
const small = "min-h-9 rounded-lg px-2 text-[13px] text-gray-500 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50";

function rowsOf(c: CombineResult) {
  return [
    { label: "양도소득금액 합계", sub: c.offset ? `손실 ${won(c.offset)}원을 뺀 금액` : "", value: c.income },
    { label: "기본공제", sub: "한 해 한 번", value: minus(c.basic) },
    { label: "과세표준", sub: "", value: c.taxBase, strong: true },
    { label: "양도소득세", sub: !c.tax ? "" : c.picked === "whole" ? `모두 더해 ${c.wholeLabel}` : c.groups.length > 1 ? "세율별로 나눈 합계" : (c.groups[0]?.label ?? ""), value: c.tax },
    ...(c.reduced ? [{ label: "임대주택 감면", sub: "조특법 제97조의5", value: minus(c.reduced) }, { label: "농어촌특별세", sub: "감면세액의 20%", value: c.ruralTax }] : []),
    ...(c.penalty ? [{ label: "신축·증축 가산세", sub: "건물분 5%", value: c.penalty }] : []),
    { label: "지방소득세", sub: c.localPenalty ? "가산세 0.5% 포함" : c.localReduced ? "감면 뒤" : "", value: c.local },
  ] as { label: string; sub: string; value: number; strong?: boolean }[];
}

export default function LtcgSaved() {
  const uid = useMember();
  const router = useRouter();
  const [rows, setRows] = useState<LtcgSave[] | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [client, setClient] = useState<number | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [wipe, setWipe] = useState(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const say = (e: unknown) => setError(e instanceof SaveError ? e.message : "처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
  const load = useCallback(async () => {
    try {
      const list = await listSaves();
      setRows(list);
      setError("");
    } catch (e) {
      say(e);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 로그인한 뒤에만 계정에서 읽을 수 있다
    if (uid) void load();
  }, [uid, load]);

  const entries = useMemo(() => (uid && rows ? rows.map(entryOf) : []), [uid, rows]);
  const clients = [...new Set(entries.map((e) => e.row.client_no))].sort((a, b) => a - b);
  const who = client !== null && clients.includes(client) ? client : (clients[0] ?? 1);
  const mine = entries.filter((e) => e.row.client_no === who);
  const years = [...new Set(mine.map((e) => e.row.sale_year))].sort((a, b) => b - a);
  const chosen = mine.filter((e) => picked.includes(e.row.id) && e.r);
  const year = chosen[0]?.row.sale_year ?? null;
  const nameOf = (id: string) => chosen.find((e) => e.row.id === id)?.title ?? "";
  const combined = chosen.length >= 2 ? calcCombined(chosen.map((e) => ({ id: e.row.id, input: e.input, paid: e.row.prelim_tax }))) : null;

  const act = async (f: () => Promise<void>, done = "") => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await f();
      setNote(done);
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const open = (e: Entry) => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ ...e.s, saved: { id: e.row.id, client: e.row.client_no, acq: e.s.acq, sale: e.s.sale } }));
      router.push(CALC);
    } catch {
      setError("브라우저 저장이 막혀 있어 열지 못했어요.");
    }
  };
  const setPaid = (id: string, v: number | null) => {
    const prelim_tax = v ?? 0;
    setRows((list) => list && list.map((r) => (r.id === id ? { ...r, prelim_tax } : r)));
    clearTimeout(timers.current.get(id));
    timers.current.set(id, setTimeout(() => void updateSave(id, { prelim_tax }).then((ok) => !ok && setError("저장한 계산이 지워져 있어요. 새로 고쳐 주세요."), say), 600));
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.filter((x) => chosen.some((e) => e.row.id === x)), id]));

  const list = (
    <>
      <Card title="1. 합산할 계산을 고르세요">
        {uid === undefined || (uid && !rows && !error) ? (
          <p className={text}>불러오는 중이에요.</p>
        ) : !uid ? (
          <div data-gate className="space-y-3">
            <p className="text-sm font-semibold text-gray-900">저장과 합산은 회원만 쓸 수 있어요.</p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/login?next=${encodeURIComponent(SAVED_PATH)}`} className="inline-flex min-h-11 items-center rounded-xl bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800">로그인</Link>
              <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50">회원가입</Link>
            </div>
          </div>
        ) : !rows ? (
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50">다시 불러오기</button>
        ) : !entries.length ? (
          <p className={text}>저장한 계산이 없어요. 계산한 뒤 &lsquo;이 계산 저장하기&rsquo;를 누르세요.</p>
        ) : (
          <div className="space-y-4">
            {clients.length > 1 && (
              <Pick label="의뢰인" value={String(who)} onChange={(v) => { setClient(Number(v)); setPicked([]); }} options={clients.map((n) => ({ value: String(n), label: `의뢰인 ${n}` }))} />
            )}
            {years.map((y) => {
              const group = mine.filter((e) => e.row.sale_year === y);
              const ids = group.filter((e) => e.r).slice(0, COMBINE_MAX).map((e) => e.row.id);
              const all = ids.length > 1 && ids.every((id) => picked.includes(id));
              return (
                <section key={y} aria-label={`${y}년 양도`} data-year={y} className={year !== null && year !== y ? "print:hidden" : ""}>
                  <div className="mb-1 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900">{clients.length > 1 ? "" : `의뢰인 ${who} · `}{y}년 양도</h3>
                    {ids.length > 1 && <button type="button" onClick={() => setPicked(all ? [] : ids)} className={`${small} print:hidden`}>{all ? "모두 해제" : "모두 고르기"}</button>}
                  </div>
                  <ul className="divide-y divide-gray-100 border-y border-gray-100">
                    {group.map((e) => {
                      const on = chosen.includes(e);
                      const off = !e.r || (year !== null && year !== y) || (!on && chosen.length >= COMBINE_MAX);
                      const now = e.r?.total ?? 0;
                      return (
                        <li key={e.row.id} data-saved className={`py-2 ${!on && picked.length ? "print:hidden" : ""}`}>
                          <label className={`flex min-h-11 items-center gap-3 ${off ? "opacity-50" : "cursor-pointer"}`}>
                            <input type="checkbox" checked={on} disabled={off} onChange={() => toggle(e.row.id)} className="h-5 w-5 shrink-0 accent-gray-900" />
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-gray-900">{e.title}</span>
                              <span className="block text-[13px] text-gray-500 tabular-nums">{!e.r ? "다시 열어 빈칸을 채워 주세요" : e.r.exempt ? "비과세, 합산에서 빠짐" : `한 건 세액 ${won(now)}원`}</span>
                            </span>
                          </label>
                          {e.r && now !== e.row.saved_total && (
                            <p data-changed className="pl-8 text-xs leading-relaxed text-amber-700">저장할 때는 {won(e.row.saved_total)}원이었어요. 법이나 계산기가 바뀌어 다시 계산한 금액이에요.</p>
                          )}
                          {on && e.r && !e.r.exempt && (
                            <div className="mt-2 pl-8">
                              <Field label="예정신고한 양도소득세" hint={e === chosen[0] ? "지방소득세는 빼고. 신고 전이면 비워 두세요" : undefined}>
                                <MoneyInput ariaLabel={`${e.title} 예정신고한 양도소득세`} value={e.row.prelim_tax || null} onChange={(v) => setPaid(e.row.id, v)} />
                              </Field>
                            </div>
                          )}
                          <div className="flex gap-1 pl-6 print:hidden">
                            <button type="button" onClick={() => open(e)} className={small}>열기</button>
                            <button type="button" disabled={busy} onClick={() => act(async () => { await addSave({ client_no: e.row.client_no, sale_year: e.row.sale_year, input: e.row.input, saved_total: e.row.saved_total }); await load(); }, "복사했어요.")} className={small}>복사</button>
                            <button type="button" disabled={busy} aria-label={`${e.title} 지우기`} onClick={() => act(async () => { await deleteSave(e.row.id); setPicked((p) => p.filter((x) => x !== e.row.id)); setRows((l) => l && l.filter((r) => r.id !== e.row.id)); }, "지웠어요.")} className={small}>지우기</button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            <p className="text-xs leading-relaxed text-gray-400">같은 사람이 같은 해에 판 것만 합산해요.</p>
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-brand-700">{error}</p>}
        {note && <p role="status" className="mt-3 text-[13px] text-gray-600">{note}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 print:hidden">
          <Link href={CALC} className="inline-flex min-h-11 items-center rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50">한 건 더 계산하기</Link>
          {entries.length > 0 && !wipe && <button type="button" onClick={() => setWipe(true)} className={small}>모두 지우기</button>}
          {entries.length > 0 && wipe && uid && (
            <span className="flex flex-wrap items-center gap-1 text-[13px] text-gray-700">
              모든 의뢰인의 계산 {entries.length}건을 지울까요? 되돌릴 수 없어요.
              <button type="button" disabled={busy} onClick={() => act(async () => { await deleteAllSaves(uid); setRows([]); setPicked([]); setWipe(false); }, "모두 지웠어요.")} className={`${small} font-semibold text-brand-700`}>지우기</button>
              <button type="button" onClick={() => setWipe(false)} className={small}>취소</button>
            </span>
          )}
        </div>
      </Card>
    </>
  );

  const c = combined;
  const money = (n: number) => (n < 0 ? signed(n) : won(n));
  const copyText = () =>
    c
      ? [
          `${year}년 양도소득세 합산`,
          ["자산", "양도소득금액", "손실 통산 뒤", "기본공제", "과세표준"].join("\t"),
          ...c.rows.map((x) => [nameOf(x.id), x.income, x.after, minus(x.basic), x.taxBase].join("\t")),
          ...rowsOf(c).map((x) => [x.label, x.value, x.sub].join("\t")),
          ["합계", c.total].join("\t"),
          ...(c.paid ? [["예정신고한 양도소득세", minus(c.paid)].join("\t"), [c.due < 0 ? "돌려받을 양도소득세" : "더 낼 양도소득세", Math.abs(c.due)].join("\t")] : []),
          ...(c.apart !== null ? [["같은 호의 다른 세율을 따로 계산하면 합계", c.apart].join("\t")] : []),
          ...(c.filed2027 !== null ? [["2027.1.1. 이후 확정신고하면 합계", c.filed2027].join("\t")] : []),
          ...c.cautions,
        ].join("\n")
      : "";
  const each = c ? c.rows.filter((x) => x.r.cautions.length || x.r.multi?.verdict === "check") : [];

  const result = (
    <>
      <Card title={c ? `${year}년 합산 세금` : "합산 세금"}>
        {c ? (
          <>
            <p data-total className="text-[34px] font-bold leading-none tracking-tight text-gray-900 tabular-nums sm:text-[40px]">
              {won(c.total)}
              <span className="ml-1 text-xl font-semibold">원</span>
            </p>
            <p className="mt-2 text-sm text-gray-500">의뢰인 {who}, {c.rows.length}건의 양도소득세와 지방소득세{c.ruralTax ? "·농어촌특별세" : ""}를 더한 금액이에요.</p>
            {c.paid > 0 && (
              <p data-due className="mt-3 rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700">
                예정신고한 {won(c.paid)}원을 빼면 {c.due < 0 ? "돌려받을" : "더 낼"} 양도소득세 <b className="text-gray-900 tabular-nums">{won(Math.abs(c.due))}원</b>
                <span className="mt-0.5 block text-xs text-gray-400">지방소득세 {won(c.local)}원에서는 이미 낸 금액을 빼지 않았어요.</span>
              </p>
            )}
            <dl className="mt-4 divide-y divide-gray-100 border-y border-gray-100">
              {rowsOf(c).map((x) => (
                <div key={x.label} data-row={x.label} className={`flex items-baseline justify-between gap-3 py-2 print:py-1 ${x.strong ? "font-semibold text-gray-900" : "text-gray-600"}`}>
                  <dt className="min-w-0 text-sm">
                    {x.label}
                    {x.sub && <span className="ml-1.5 inline-block text-xs font-normal text-gray-400">{x.sub}</span>}
                  </dt>
                  <dd className="shrink-0 text-[15px] tabular-nums">{money(x.value)}</dd>
                </div>
              ))}
            </dl>

            <h3 className="mb-2 mt-5 text-sm font-semibold text-gray-900">자산별</h3>
            <div className="hidden sm:block print:block">
              <table data-assets className="w-full text-right text-[13px] tabular-nums text-gray-600">
                <thead>
                  <tr className="border-b border-gray-200 text-xs text-gray-400">
                    <th className="py-1.5 text-left font-medium">자산</th>
                    <th className="py-1.5 pl-2 font-medium">양도소득금액</th>
                    <th className="py-1.5 pl-2 font-medium">손실 뺀 뒤</th>
                    <th className="py-1.5 pl-2 font-medium">기본공제</th>
                    <th className="py-1.5 pl-2 font-medium">과세표준</th>
                  </tr>
                </thead>
                <tbody>
                  {c.rows.map((x) => (
                    <tr key={x.id} className="border-b border-gray-100 align-top">
                      <td className="py-1.5 pr-1 text-left text-gray-900">{nameOf(x.id)}</td>
                      {x.r.exempt ? <td colSpan={4} className="py-1.5">비과세</td> : [x.income, x.after, minus(x.basic), x.taxBase].map((n, k) => <td key={k} className="whitespace-nowrap py-1.5 pl-2">{money(n)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-2 sm:hidden print:hidden">
              {c.rows.map((x) => (
                <div key={x.id} data-asset-card className="rounded-xl bg-gray-50 px-3 py-2 text-[13px] leading-relaxed text-gray-600">
                  <p className="font-medium text-gray-900">{nameOf(x.id)}</p>
                  {x.r.exempt ? <p>비과세</p> : (
                    <dl className="tabular-nums">
                      {([["양도소득금액", x.income], ...(x.after !== x.income ? [["손실 뺀 뒤", x.after]] : []), ...(x.basic ? [["기본공제", -x.basic]] : []), ["과세표준", x.taxBase]] as [string, number][]).map(([k, n]) => (
                        <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd>{money(n)}</dd></div>
                      ))}
                    </dl>
                  )}
                </div>
              ))}
            </div>

            {c.taxBase > 0 && (c.groups.length > 1 || c.byRate !== c.whole) && (
              <>
                <h3 className="mb-2 mt-5 text-sm font-semibold text-gray-900">큰 세액을 적용</h3>
                <dl data-compare className="space-y-1 text-[13px] leading-relaxed text-gray-600">
                  <div className={`flex justify-between gap-3 ${c.picked === "whole" ? "font-semibold text-gray-900" : ""}`}><dt>모두 더해 {c.wholeLabel}</dt><dd className="shrink-0 tabular-nums">{won(c.whole)}</dd></div>
                  <div className={`flex justify-between gap-3 ${c.picked === "byRate" ? "font-semibold text-gray-900" : ""}`}><dt>세율별로 나눈 합계</dt><dd className="shrink-0 tabular-nums">{won(c.byRate)}</dd></div>
                  {c.groups.map((g) => (
                    <div key={g.label + g.ids} className="flex justify-between gap-3 pl-3 text-gray-500"><dt>{g.label}, 과세표준 {won(g.taxBase)}</dt><dd className="shrink-0 tabular-nums">{won(g.tax)}</dd></div>
                  ))}
                </dl>
              </>
            )}
          </>
        ) : (
          <>
            <p className="text-[34px] font-bold leading-none tracking-tight text-gray-400 sm:text-[40px]">둘 이상 고르세요</p>
            <p className="mt-2.5 text-sm text-gray-500">손실을 서로 빼고, 기본공제를 한 번만 적용해 다시 계산해요.</p>
          </>
        )}
        {c && (
          <div className="mt-4 space-y-2 print:mt-2 print:space-y-1">
            {c.apart !== null && (
              <Notice tone="warn">
                같은 호인데 세율이 다른 자산이 있어, 과세표준을 합쳐 큰 세액으로 계산했어요(소득세법 제104조 제5항 제2호 단서). 세율별로 따로 계산하면 합계 <b className="tabular-nums">{won(c.apart)}원</b>이에요. 신고서는 세율코드별로 나눠 적게 되어 있고 이 경우를 직접 다룬 회신은 찾지 못했으니, 신고 전에 관할 세무서에 확인해 주세요.
              </Notice>
            )}
            {c.filed2027 !== null && (
              <Notice tone="warn">
                2027.1.1. 이후 확정신고하면 다주택 중과가 낮아져 합계 <b className="tabular-nums">{won(c.filed2027)}원</b>이에요(법률 제22151호 부칙 제14조 제2항). 대상 주택은 시행령으로 정해져 바뀔 수 있어요.
              </Notice>
            )}
            {c.carry.map((x) => (
              <Notice key={x.id} tone="warn">
                {nameOf(x.id)}: 이월과세는 한 건 세액으로 비교했어요. 합산한 세액으로 비교해 이월과세를 {x.applied ? "적용하면" : "적용하지 않으면"} 합계 <b className="tabular-nums">{won(x.total)}원</b>이에요.
              </Notice>
            ))}
            {c.cautions.map((x) => <Notice key={x} tone="warn">{x}</Notice>)}
            <Notice>
              예정신고를 합산해 하지 않았거나 세액이 달라지면 {year! + 1}년 5월 31일까지 확정신고를 해야 해요(소득세법 제110조 제4항). 개인지방소득세는 {year! + 1}년 7월 31일까지예요. 기한이 공휴일이면 다음 날이에요.
            </Notice>
            {c.offset > 0 && <Notice>예정신고를 적게 했으면 나중에 손실을 합쳐 세금이 줄어도 그 가산세는 남아요(조심 2012서2857).</Notice>}
          </div>
        )}
        {c && (
          <div className="mt-4 border-t border-gray-100 pt-4">
            <ResultTools copyText={copyText} onReset={() => setPicked([])} />
          </div>
        )}
      </Card>

      {c && each.length > 0 && (
        <details data-each className="group rounded-2xl border border-gray-200 bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-gray-800 sm:px-5">
            자산별로 확인할 것
            <span className="text-gray-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <div className="space-y-4 border-t border-gray-100 px-4 py-4 sm:px-5">
            {each.map((x) => (
              <div key={x.id}>
                <p className="mb-1 text-[13px] font-semibold text-gray-900">{nameOf(x.id)}</p>
                <ul className={`list-disc space-y-1 pl-4 ${text}`}>{x.r.cautions.filter((t) => !/^양도차손이에요|^공제 한도/.test(t)).map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            ))}
          </div>
        </details>
      )}
      {c && (
        <details className="group rounded-2xl border border-gray-200 bg-white">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-gray-800 sm:px-5">
            계산 과정
            <span className="text-gray-400 transition group-open:rotate-180">⌄</span>
          </summary>
          <div className="border-t border-gray-100 px-4 py-4 sm:px-5">
            <Steps items={c.steps} />
          </div>
        </details>
      )}

      <Basis
        items={[
          { text: "손실을 다른 자산의 소득에서 빼기 — 소득세법 제102조", href: `${LAW}#a102` },
          { text: "손실을 빼는 순서 — 같은 법 시행령 제167조의2", href: `${DECREE}#a167-2` },
          { text: "기본공제 250만원과 빼는 순서 — 같은 법 제103조", href: `${LAW}#a103` },
          { text: "둘 이상 팔 때 세액 비교 — 같은 법 제104조 제5항", href: `${LAW}#a104` },
          { text: "자산별 세액은 각 호별로 합산 — 기준-2018-법령해석재산-0098", href: `${TAXLAW}010000000000364693` },
          { text: "감면이 있으면 산출·감면세액도 각 호별로 — 서면-2021-부동산-7697", href: `${TAXLAW}010000000000525373` },
          { text: "감면세액 계산 — 같은 법 제90조", href: `${LAW}#a90` },
          { text: "비과세 주택의 손실은 빼지 않음 — 재산세과-1640", href: `${TAXLAW}010000000000130872` },
          { text: "판 순서가 불분명하면 유리한 자산부터 기본공제 — 서일46014-11741", href: `${TAXLAW}010000000000053575` },
          { text: "예정신고 산출세액을 빼고 납부 — 같은 법 제111조 제3항", href: `${LAW}#a111` },
          { text: "뒤에 난 손실로 돌려받는 범위 — 서면4팀-741", href: `${TAXLAW}010000000000027670` },
          { text: "확정신고를 해야 하는 경우 — 같은 법 제110조 제4항", href: `${LAW}#a110` },
          { text: "신축·증축 가산세는 산출세액이 없어도 더함 — 같은 법 제114조의2 제2항", href: `${LAW}#a114-2` },
          { text: "지방소득세도 따로 비교 — 지방세법 제103조의3 제6항", href: "/tax/local-tax/law#a103-3" },
          { text: "2028년부터 주택 공제 한도는 한 사람 한 해 합계 — 소득세법 법률 제22151호 제95조 제5항 제1호", href: "https://www.law.go.kr/법령/소득세법/(20280101,22151,20261222)/제95조" },
        ]}
        notes={[
          "같은 호의 세율이 둘 이상일 때 합치는 규정은 소득세 2019년, 지방소득세 2020년 양도분부터 적용합니다. 그 전 양도는 세율별로 계산합니다.",
          "한 건 계산에서 '기본공제 이미 씀'에 넣은 금액은 합산에 쓰지 않습니다. 기본공제를 여기서 한 번만 뺍니다.",
          "고가 1세대 1주택에서 난 손실은 과세되는 비율만큼만 뺍니다.",
          "주식·파생상품·신탁수익권은 부동산과 합산하지 않습니다(소득세법 제102조 제1항).",
          "무신고·과소신고·납부지연 가산세는 계산하지 않습니다.",
          "한 건 계산기가 다루지 않는 자산(분양권·입주권 등)이 같은 해에 있으면 세액이 달라집니다.",
        ]}
      />
    </>
  );

  return (
    <CalcPage
      title="같은 해 양도소득세 합산"
      lead="저장한 계산을 둘 이상 골라, 같은 해에 판 부동산의 세금을 한 번에 계산합니다."
      asOf="2026년 12월 22일 공포된 개정법(법률 제22151호)까지 반영, 2017년 이후 양도"
      inputs={list}
      result={result}
      mobileBar={<p className="truncate text-sm text-gray-600">{c ? <b className="text-lg text-gray-900 tabular-nums">{won(c.total)}원</b> : <b className="text-lg text-gray-400">둘 이상 고르세요</b>}</p>}
    />
  );
}
