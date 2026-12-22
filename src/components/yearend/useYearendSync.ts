"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createClient } from "@/lib/supabase/client";
import { CHECKS, YEAREND_YEAR, type CheckKey, type Employee } from "@/lib/yearend";

/**
 * 연말정산 도우미 계정 저장. 표: supabase/migrations/0018_yearend_boards.sql
 *
 * 서버로 보내는 것: 직원마다 무작위 번호(id)·체크 4칸·순서, 2월 급여일. 직원 이름은 보내지 않는다(이 파일에서 name 을 읽지 않는다).
 * 이름은 브라우저(localStorage)에만 있어서, 다른 기기에서는 이름이 빈 직원으로 보인다(이름표 옮기기로 채운다).
 *
 * 합치기(로그인 직후 한 번):
 * - 계정에 있는 직원은 계정의 체크 상태를 쓴다(이름은 이 브라우저에 있으면 붙인다).
 * - 이 브라우저에만 있고 계정에 올린 적 없는 직원은 계정에 올린다.
 * - 계정에 올린 적 있는데 지금 계정에 없는 직원은 다른 기기에서 지운 것이라 여기서도 뺀다.
 */

/** 이 브라우저가 어느 계정에 어떤 직원을 올렸는지(이름 없음) */
const META_KEY = "semuin.yearend.2026.sync.v1";

export type SyncStatus = "off" | "guest" | "loading" | "saving" | "saved" | "error" | "loaderror";

interface Meta {
  uid: string;
  synced: string[];
}

function readMeta(): Meta | null {
  try {
    const v = JSON.parse(localStorage.getItem(META_KEY) ?? "null");
    if (v && typeof v.uid === "string" && Array.isArray(v.synced)) return { uid: v.uid, synced: v.synced.filter((x: unknown) => typeof x === "string") };
  } catch {
    /* 깨진 값은 버린다 */
  }
  return null;
}

interface StaffRow {
  emp_id: string;
  pos: number;
  list: boolean;
  consent: boolean;
  form: boolean;
  docs: boolean;
}

const ID_OK = /^[a-z0-9]{1,16}$/;

/** 직원 한 명의 서버 저장 모양(이름 없음) */
function toRow(e: Pick<Employee, "id" | "done">, pos: number): StaffRow {
  return { emp_id: e.id, pos, list: !!e.done.list, consent: !!e.done.consent, form: !!e.done.form, docs: !!e.done.docs };
}
const sig = (r: StaffRow) => `${r.pos}|${+r.list}${+r.consent}${+r.form}${+r.docs}`;

function doneOf(r: StaffRow): Partial<Record<CheckKey, true>> {
  const done: Partial<Record<CheckKey, true>> = {};
  for (const c of CHECKS) if (r[c.key]) done[c.key] = true;
  return done;
}

export function useYearendSync({
  loaded,
  employees,
  payday,
  setEmployees,
  setPayday,
}: {
  loaded: boolean;
  employees: Employee[];
  payday: string;
  setEmployees: Dispatch<SetStateAction<Employee[]>>;
  setPayday: Dispatch<SetStateAction<string>>;
}): { status: SyncStatus; retry: () => void } {
  const [uid, setUid] = useState<string | null>(null);
  const [status, setStatus] = useState<SyncStatus>("off");
  const [pullTry, setPullTry] = useState(0);
  const [pushTry, setPushTry] = useState(0);
  /** 계정에서 읽어 합치기를 끝낸 계정(이 값이 지금 계정과 같아야 올린다) */
  const [pulled, setPulled] = useState<string | null>(null);

  const latest = useRef({ employees, payday });
  useEffect(() => {
    latest.current = { employees, payday };
  }, [employees, payday]);

  /** 서버에 지금 있다고 아는 값 */
  const snap = useRef<{ rows: Map<string, string>; payday: string }>({ rows: new Map(), payday: "" });
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    const set = (id: string | undefined) => {
      if (!alive) return;
      setUid(id ?? null);
      if (!id) {
        setPulled(null);
        setStatus("guest");
      }
    };
    supabase.auth.getSession().then(({ data }) => set(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => set(session?.user.id));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // 로그인한 계정의 값을 읽어 이 브라우저 값과 합친다.
  useEffect(() => {
    if (!uid || !loaded) return;
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    void (async () => {
      setStatus("loading");
      const [staff, board] = await Promise.all([
        supabase.from("yearend_staff").select("emp_id, pos, list, consent, form, docs").eq("year", YEAREND_YEAR).order("pos").limit(5000),
        supabase.from("yearend_boards").select("payday").eq("year", YEAREND_YEAR).maybeSingle(),
      ]);
      if (!alive) return;
      if (staff.error || board.error) {
        // 읽지 못했으면 합치지도 올리지도 않는다(빈 목록으로 덮어쓰지 않게).
        console.error("yearend load failed", staff.error?.message ?? board.error?.message);
        setStatus("loaderror");
        return;
      }
      const rows = (staff.data ?? []) as StaffRow[];
      const serverPayday = typeof board.data?.payday === "string" ? board.data.payday : "";
      const meta = readMeta();
      const otherAccount = !!meta && meta.uid !== uid;
      const synced = new Set(meta && meta.uid === uid ? meta.synced : []);
      const local = latest.current;
      const names = new Map(local.employees.map((e) => [e.id, e.name]));
      const onServer = new Set(rows.map((r) => r.emp_id));

      const merged: Employee[] = rows.map((r) => ({ id: r.emp_id, name: names.get(r.emp_id) ?? "", done: doneOf(r) }));
      // 다른 계정이 쓰던 브라우저면 그 계정의 목록을 이 계정에 올리지 않는다.
      if (!otherAccount) {
        for (const e of local.employees) if (!onServer.has(e.id) && !synced.has(e.id) && ID_OK.test(e.id)) merged.push(e);
      }
      snap.current = { rows: new Map(rows.map((r) => [r.emp_id, sig(r)])), payday: serverPayday };
      setEmployees(merged);
      setPayday(serverPayday || (otherAccount ? "" : local.payday));
      setPulled(uid);
    })();
    return () => {
      alive = false;
    };
  }, [uid, loaded, pullTry, setEmployees, setPayday]);

  // 바뀐 것만 계정에 올린다(잠깐 모았다가).
  useEffect(() => {
    if (!uid || pulled !== uid) return;
    const supabase = createClient();
    if (!supabase) return;
    const t = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        const want = employees.filter((e) => ID_OK.test(e.id)).map((e, i) => toRow(e, i));
        const wantIds = new Set(want.map((r) => r.emp_id));
        const upserts = want.filter((r) => snap.current.rows.get(r.emp_id) !== sig(r));
        const deletes = [...snap.current.rows.keys()].filter((id) => !wantIds.has(id));
        const pay = /^\d{4}-\d{2}-\d{2}$/.test(payday) ? payday : "";
        const payChanged = pay !== snap.current.payday;
        if (upserts.length === 0 && deletes.length === 0 && !payChanged) {
          localStorage.setItem(META_KEY, JSON.stringify({ uid, synced: [...wantIds] } satisfies Meta));
          setStatus("saved");
          return;
        }
        setStatus("saving");
        const now = new Date().toISOString();
        const errors: string[] = [];
        if (upserts.length > 0) {
          const { error } = await supabase
            .from("yearend_staff")
            .upsert(upserts.map((r) => ({ ...r, user_id: uid, year: YEAREND_YEAR, updated_at: now })), { onConflict: "user_id,year,emp_id" });
          if (error) errors.push(error.message);
          else for (const r of upserts) snap.current.rows.set(r.emp_id, sig(r));
        }
        if (deletes.length > 0) {
          const { error } = await supabase.from("yearend_staff").delete().eq("user_id", uid).eq("year", YEAREND_YEAR).in("emp_id", deletes);
          if (error) errors.push(error.message);
          else for (const id of deletes) snap.current.rows.delete(id);
        }
        if (payChanged) {
          const { error } = await supabase
            .from("yearend_boards")
            .upsert({ user_id: uid, year: YEAREND_YEAR, payday: pay || null, updated_at: now }, { onConflict: "user_id,year" });
          if (error) errors.push(error.message);
          else snap.current.payday = pay;
        }
        if (errors.length > 0) {
          console.error("yearend save failed", errors[0]);
          setStatus("error");
          return;
        }
        localStorage.setItem(META_KEY, JSON.stringify({ uid, synced: [...snap.current.rows.keys()] } satisfies Meta));
        setStatus("saved");
      });
    }, 600);
    return () => clearTimeout(t);
  }, [uid, pulled, employees, payday, pushTry]);

  // 읽기에 실패했으면 다시 읽고, 올리기에 실패했으면 다시 올린다(다시 읽으면 이 기기에서 고친 체크가 덮이므로).
  const retry = useCallback(() => {
    if (uid && pulled === uid) setPushTry((n) => n + 1);
    else setPullTry((n) => n + 1);
  }, [uid, pulled]);
  return { status, retry };
}
