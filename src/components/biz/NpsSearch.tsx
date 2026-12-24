"use client";

import { useState } from "react";
import { SIDO, dot, type NpsSearchResult, type NpsWorkplace } from "@/lib/npsWorkplace";

const won = (n: number) => `${n.toLocaleString()}원`;
const ymText = (ym: string) => (/^\d{6}$/.test(ym) ? `${ym.slice(0, 4)}.${ym.slice(4)}` : "");

/** 국민연금 가입 사업장 찾기: 사업장명(필수)·사업자번호(선택, 앞 6자리)·시도 */
export default function NpsSearch() {
  const [name, setName] = useState("");
  const [bno, setBno] = useState("");
  const [sido, setSido] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [res, setRes] = useState<NpsSearchResult | null>(null);

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    const n = name.trim();
    const b = bno.replace(/\D/g, "");
    if (n.length < 2) return setError("사업장명을 두 글자 이상 넣어 주세요.");
    if (b && b.length < 6) return setError("사업자등록번호는 앞 6자리 이상 넣어 주세요.");
    setLoading(true);
    try {
      const sp = new URLSearchParams({ name: n });
      if (b) sp.set("bno", b);
      if (sido) sp.set("sido", sido);
      const r = await fetch(`/api/nps?${sp}`);
      const j = (await r.json().catch(() => ({}))) as Partial<NpsSearchResult> & { error?: string };
      if (r.status === 401) setError("로그인한 회원만 찾을 수 있어요.");
      else if (!r.ok || !j.data) setError(j.error ?? "조회 중 오류가 났어요.");
      else setRes(j as NpsSearchResult);
    } catch {
      setError("조회 중 오류가 났어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  const ym = res?.data.find((d) => d.ym)?.ym ?? "";

  return (
    <div>
      <form onSubmit={run} className="grid gap-2 sm:grid-cols-[1fr_10rem_8rem_auto]">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="사업장명 (예: 세무인상사)"
          aria-label="사업장명"
          className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        <input
          value={bno}
          onChange={(e) => setBno(e.target.value)}
          inputMode="numeric"
          placeholder="사업자번호 (선택)"
          aria-label="사업자등록번호(선택, 앞 6자리만 씀)"
          className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        <select
          value={sido}
          onChange={(e) => setSido(e.target.value)}
          aria-label="시도"
          className="w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
        >
          <option value="">전국</option>
          {SIDO.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          {loading ? "찾는 중…" : "찾기"}
        </button>
      </form>
      <p className="mt-2 text-xs text-gray-400">사업자번호는 앞 6자리로 찾아요. 같은 앞자리를 쓰는 다른 사업장이 함께 나올 수 있어요.</p>
      {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      {res && (
        <section className="mt-5">
          <p className="text-sm text-gray-600">
            <b className="text-gray-900">{res.total.toLocaleString()}곳</b>
            {ymText(ym) && <> · {ymText(ym)} 기준</>}
            {res.scanned ? (
              <span className="text-gray-400"> · 이름이 같은 곳이 많아 앞 {res.scanned.toLocaleString()}곳 중에서 지역에 맞는 곳을 골랐어요. 사업자번호를 넣으면 더 좁혀져요.</span>
            ) : (
              res.total > res.data.length && <span className="text-gray-400"> · 앞 {res.data.length}곳만 보여요. 지역이나 사업자번호로 좁혀 보세요.</span>
            )}
          </p>
          {res.message && <p className="mt-2 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">{res.message}</p>}
          {res.data.length === 0 ? (
            <p className="mt-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-6 text-center text-sm text-gray-600">
              이 이름으로 가입된 사업장이 없어요. 법인은 가입자 3명 이상, 개인사업장은 10명 이상만 공단 자료에 나와요.
            </p>
          ) : (
            <ul className="mt-3 grid gap-3 lg:grid-cols-2">
              {res.data.map((w) => (
                <Card key={w.seq || `${w.name}-${w.address}`} w={w} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function Card({ w }: { w: NpsWorkplace }) {
  const facts: string[] = [];
  if (w.billed !== null) facts.push(`당월 고지 ${won(w.billed)}`);
  if (w.joined && w.since) facts.push(`${dot(w.since)} 가입`);
  if (!w.joined && w.leftOn) facts.push(`${dot(w.leftOn)} 탈퇴`);
  return (
    <li className="h-full rounded-xl border border-gray-200 bg-white px-4 py-3">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 break-words font-semibold text-gray-900">{w.name}</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${w.joined ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
          {w.joined ? "가입" : "탈퇴"}
        </span>
      </div>
      <p className="mt-1 break-words text-sm text-gray-500">
        {[w.kind, w.industry, w.address].filter(Boolean).join(" · ")}
        {w.bNo6 && <span className="whitespace-nowrap font-mono"> · {w.bNo6.slice(0, 3)}-{w.bNo6.slice(3)}…</span>}
      </p>
      <p className="mt-1 text-sm text-gray-700">
        {w.members !== null ? (
          <>
            가입자 <b className="text-gray-900">{w.members.toLocaleString()}명</b>
          </>
        ) : (
          <span className="text-gray-400">가입자 수 못 불러옴</span>
        )}
        {facts.map((f) => (
          <span key={f}> · {f}</span>
        ))}
      </p>
    </li>
  );
}
