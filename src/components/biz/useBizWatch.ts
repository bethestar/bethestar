"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { BizStatus } from "@/lib/bizStatus";
import { WATCH_MAX, snapshotOf, type WatchRow } from "@/lib/bizWatch";

/**
 * 거래처 지켜보기 목록(0019_biz_watch.sql)을 읽고 고친다. 회원 본인 줄만(RLS).
 * 화면이 뜬 뒤 브라우저에서 따로 읽어서 /biz-status 첫 표시를 늦추지 않는다.
 * 표가 아직 없거나(운영 SQL 실행 전) 읽기에 실패하면 "0곳"으로 보이지 않고 error 를 돌려준다.
 */
export type WatchState = { status: "loading" } | { status: "error" } | { status: "ready"; rows: WatchRow[] };

const COLS = "id, b_no, memo, stt_cd, tax_type_cd, tax_type, end_dt, checked_at, changed_at, change_note, unseen";

export function useBizWatch() {
  const [state, setState] = useState<WatchState>({ status: "loading" });
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const supabase = createClient();
      if (!supabase) return setState({ status: "error" });
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user.id ?? null;
      if (!alive) return;
      setUserId(uid);
      if (!uid) return setState({ status: "error" });
      const { data, error } = await supabase.from("biz_watch").select(COLS).eq("user_id", uid).order("id").limit(WATCH_MAX);
      if (!alive) return;
      if (error) {
        console.error("biz_watch read failed", error.code, error.message);
        return setState({ status: "error" });
      }
      setState({ status: "ready", rows: (data ?? []) as WatchRow[] });
    })();
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => (state.status === "ready" ? state.rows : []), [state]);
  const setRows = (f: (prev: WatchRow[]) => WatchRow[]) => setState((s) => (s.status === "ready" ? { status: "ready", rows: f(s.rows) } : s));

  /** 조회 결과에서 고른 번호를 넣는다. 이미 있는 번호는 건너뛴다. 돌려주는 값: 오류 문구(없으면 "") */
  const add = useCallback(
    async (items: BizStatus[]): Promise<string> => {
      const supabase = createClient();
      if (!supabase || !userId || state.status !== "ready") return "지켜보기를 지금 쓸 수 없어요.";
      const have = new Set(state.rows.map((r) => r.b_no));
      const fresh = items.filter((r) => /^\d{10}$/.test(r.bNo) && !have.has(r.bNo));
      if (fresh.length === 0) return "";
      if (state.rows.length + fresh.length > WATCH_MAX) return `지켜보기는 ${WATCH_MAX}곳까지예요. 지금 ${state.rows.length}곳이라 ${WATCH_MAX - state.rows.length}곳만 더 넣을 수 있어요.`;
      const { data, error } = await supabase
        .from("biz_watch")
        .insert(fresh.map((r) => ({ user_id: userId, b_no: r.bNo, ...snapshotOf(r) })))
        .select(COLS);
      if (error) {
        console.error("biz_watch insert failed", error.code, error.message);
        return "저장하지 못했어요. 잠시 뒤 다시 해 주세요.";
      }
      setRows((prev) => [...prev, ...((data ?? []) as WatchRow[])]);
      return "";
    },
    [userId, state],
  );

  const remove = useCallback(
    async (bNo: string) => {
      const supabase = createClient();
      if (!supabase || !userId) return false;
      const { error } = await supabase.from("biz_watch").delete().eq("user_id", userId).eq("b_no", bNo);
      if (error) {
        console.error("biz_watch delete failed", error.code, error.message);
        return false;
      }
      setRows((prev) => prev.filter((r) => r.b_no !== bNo));
      window.dispatchEvent(new Event("semuin:notifications"));
      return true;
    },
    [userId],
  );

  const saveMemo = useCallback(
    async (bNo: string, memo: string) => {
      const supabase = createClient();
      const text = memo.trim().slice(0, 30);
      if (!supabase || !userId) return false;
      const { error } = await supabase.from("biz_watch").update({ memo: text }).eq("user_id", userId).eq("b_no", bNo);
      if (error) {
        console.error("biz_watch memo failed", error.code, error.message);
        return false;
      }
      setRows((prev) => prev.map((r) => (r.b_no === bNo ? { ...r, memo: text } : r)));
      return true;
    },
    [userId],
  );

  /** 목록을 펼쳐 봤으면 "바뀜(안 봄)" 표시를 내리고 상단 종 숫자를 다시 세게 한다 */
  const markSeen = useCallback(async () => {
    const supabase = createClient();
    if (!supabase || !userId || !rows.some((r) => r.unseen)) return;
    const { error } = await supabase.from("biz_watch").update({ unseen: false }).eq("user_id", userId).eq("unseen", true);
    if (error) return console.error("biz_watch seen failed", error.code, error.message);
    window.dispatchEvent(new Event("semuin:notifications"));
    // 화면에서는 이번에 본 줄의 "새로 바뀜" 강조를 바로 끄지 않는다(무엇이 바뀌었는지 보고 있는 중이므로)
  }, [userId, rows]);

  return { state, rows, add, remove, saveMemo, markSeen };
}
