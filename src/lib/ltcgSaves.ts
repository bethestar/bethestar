/**
 * 양도소득세 계산 저장(회원만). 표: supabase/migrations/0023_ltcg_saves.sql
 * 이름·주소는 보내지 않는다. 넣은 값(input)은 components/calc/ltcgState.ts 의 keepState 가 주소를 빼고 만든다.
 */
import { createClient } from "@/lib/supabase/client";

/** 회원마다 저장할 수 있는 건수(DB 트리거와 같아야 한다) */
export const SAVE_MAX = 300;
export const CLIENT_MAX = 99;

export interface LtcgSave {
  id: string;
  client_no: number;
  sale_year: number;
  input: unknown;
  /** 저장할 때의 세액 합계 */
  saved_total: number;
  /** 예정신고 때 신고한 양도소득세 */
  prelim_tax: number;
}
export type NewSave = Omit<LtcgSave, "id" | "prelim_tax"> & { prelim_tax?: number };
const TABLE = "ltcg_saves";
const COLS = "id, client_no, sale_year, input, saved_total, prelim_tax";

export class SaveError extends Error {}
const fail = (e: { message: string }, what: string): never => {
  console.error("ltcg saves failed", e.message);
  throw new SaveError(e.message.includes("ltcg_saves_limit") ? `${SAVE_MAX}건까지 저장할 수 있어요. 안 쓰는 계산을 지운 뒤 저장해 주세요.` : `${what} 잠시 뒤 다시 해 주세요.`);
};
const db = () => {
  const c = createClient();
  if (!c) throw new SaveError("지금은 저장 기능을 쓸 수 없어요.");
  return c;
};

export async function listSaves(): Promise<LtcgSave[]> {
  const { data, error } = await db().from(TABLE).select(COLS).order("client_no").order("sale_year", { ascending: false }).order("created_at").limit(SAVE_MAX);
  if (error) fail(error, "저장한 계산을 불러오지 못했어요.");
  return (data ?? []) as LtcgSave[];
}
/** 지금까지 쓴 의뢰인 번호 */
export async function listClients(): Promise<number[]> {
  const { data, error } = await db().from(TABLE).select("client_no").limit(SAVE_MAX);
  if (error) fail(error, "의뢰인 번호를 불러오지 못했어요.");
  return [...new Set((data ?? []).map((r) => Number(r.client_no)))].sort((a, b) => a - b);
}
export async function addSave(row: NewSave): Promise<string> {
  const { data, error } = await db().from(TABLE).insert(row).select("id").single();
  if (error) fail(error, "저장하지 못했어요.");
  return (data as { id: string }).id;
}
/** 고친 것이 없으면(다른 기기에서 지웠으면) false */
export async function updateSave(id: string, row: Partial<NewSave>): Promise<boolean> {
  const { data, error } = await db().from(TABLE).update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) fail(error, "저장하지 못했어요.");
  return (data ?? []).length > 0;
}
export async function deleteSave(id: string): Promise<void> {
  const { error } = await db().from(TABLE).delete().eq("id", id);
  if (error) fail(error, "지우지 못했어요.");
}
export async function deleteAllSaves(uid: string): Promise<void> {
  const { error } = await db().from(TABLE).delete().eq("user_id", uid);
  if (error) fail(error, "지우지 못했어요.");
}
