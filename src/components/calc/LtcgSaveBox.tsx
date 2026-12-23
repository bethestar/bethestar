"use client";

/** 양도소득세 계산기 결과 아래의 "이 계산 저장하기". 회원만 저장하고, 주소·이름은 저장하지 않는다 */
import Link from "next/link";
import { useState } from "react";
import { addSave, CLIENT_MAX, listClients, SaveError, updateSave } from "@/lib/ltcgSaves";
import { Select } from "./CalcKit";
import { keepState, type State } from "./ltcgState";
import { useMember } from "./useMember";

export const SAVED_PATH = "/calculator/capital-gains/saved";
const HERE = "/calculator/capital-gains";
const dark = "min-h-11 rounded-xl bg-gray-900 px-4 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50";
const light = "min-h-11 rounded-xl border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50";

export default function LtcgSaveBox({ s, total, onSaved }: { s: State; total: number; onSaved: (v: State["saved"]) => void }) {
  const uid = useMember();
  const [open, setOpen] = useState(false);
  const [clients, setClients] = useState<number[]>([]);
  const [client, setClient] = useState(1);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const start = async () => {
    setMsg(null);
    setOpen(true);
    if (!uid) return;
    try {
      const used = await listClients();
      setClients(used);
      setClient(s.saved?.client ?? used.at(-1) ?? 1);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof SaveError ? e.message : "의뢰인 번호를 불러오지 못했어요." });
    }
  };
  const save = async (again: boolean) => {
    setBusy(true);
    setMsg(null);
    const row = { client_no: client, sale_year: Number(s.sale.slice(0, 4)), input: keepState(s), saved_total: total };
    try {
      let id = again ? s.saved!.id : "";
      if (again && !(await updateSave(id, row))) {
        setMsg({ ok: false, text: "저장한 계산이 지워져 있어요. '새로 저장'을 눌러 주세요." });
        return;
      }
      if (!again) id = await addSave(row);
      onSaved({ id, client, acq: s.acq, sale: s.sale });
      setOpen(false);
      setMsg({ ok: true, text: `의뢰인 ${client}의 ${row.sale_year}년 목록에 저장했어요.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof SaveError ? e.message : "저장하지 못했어요. 잠시 뒤 다시 해 주세요." });
    } finally {
      setBusy(false);
    }
  };
  const next = Math.min(CLIENT_MAX, Math.max(0, ...clients) + 1);
  const options = [...new Set([...clients, next, client])].sort((a, b) => a - b);

  return (
    <div data-save className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 print:hidden">
      {!open && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={start} disabled={uid === undefined} className={dark}>이 계산 저장하기</button>
          <Link href={SAVED_PATH} className={`${light} inline-flex items-center`}>저장 목록·합산</Link>
          <p className="basis-full text-xs leading-relaxed text-gray-400">같은 해에 판 부동산이 더 있으면 저장한 뒤 합산하세요.</p>
        </div>
      )}
      {open && !uid && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-gray-900">저장과 합산은 회원만 쓸 수 있어요.</p>
          <p className="text-[13px] leading-relaxed text-gray-500">로그인하고 돌아와도 넣은 값은 그대로 남아 있어요.</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/login?next=${encodeURIComponent(HERE)}`} className={`${dark} inline-flex items-center`}>로그인</Link>
            <Link href="/signup" className={`${light} inline-flex items-center`}>회원가입</Link>
          </div>
        </div>
      )}
      {open && uid && (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium text-gray-600">누구의 계산인가요</span>
            <Select ariaLabel="의뢰인 번호" value={String(client)} onChange={(v) => setClient(Number(v))} options={options.map((n) => ({ value: String(n), label: `의뢰인 ${n}${clients.includes(n) ? "" : " (새 번호)"}` }))} />
          </label>
          <p className="text-xs leading-relaxed text-gray-400">같은 사람이 판 것은 같은 번호로 저장하세요. 이름과 주소는 저장하지 않아요.</p>
          <div className="flex flex-wrap gap-2">
            {s.saved && <button type="button" disabled={busy} onClick={() => save(true)} className={dark}>고쳐서 저장</button>}
            <button type="button" disabled={busy} onClick={() => save(false)} className={s.saved ? light : dark}>{s.saved ? "새로 저장" : "저장"}</button>
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className={light}>취소</button>
          </div>
        </div>
      )}
      {msg && <p role="status" className={`text-[13px] leading-relaxed ${msg.ok ? "text-gray-700" : "text-brand-700"}`}>{msg.text}</p>}
    </div>
  );
}
