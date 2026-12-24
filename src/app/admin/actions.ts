"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { imagePathsOf, removeFiles } from "@/lib/postImages";

export interface AdminState {
  error?: string;
  at?: number;
}

export type AdminOp = "hide" | "restore" | "delete" | "dismiss" | "warn" | "write_ban" | "lift" | "semusa_ok" | "semusa_no";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAYS = new Set(["1", "3", "7", "30", ""]);

/**
 * 운영자 조치 한 건. 권한은 DB 함수(0020 admin_*)가 다시 확인하므로 운영자가 아니면 여기서 불러도 거절된다.
 * 가리기·삭제·이용 제한은 사유가 꼭 있어야 한다(글쓴이에게 그대로 알린다: 정보통신망법 제44조의2제2항, 이용약관 제11조제2항).
 */
export async function adminAct(_prev: AdminState, form: FormData): Promise<AdminState> {
  const op = String(form.get("op") ?? "") as AdminOp;
  const post = String(form.get("postId") ?? "");
  const comment = String(form.get("commentId") ?? "");
  const user = String(form.get("userId") ?? "");
  const sanction = String(form.get("sanctionId") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  const days = String(form.get("days") ?? "");

  const supabase = await createClient();
  if (!supabase) return { error: "회원 기능 준비 중이에요." };
  const target = { p_post: Number(post), p_comment: comment ? Number(comment) : null };
  const needsTarget = op === "hide" || op === "restore" || op === "delete" || op === "dismiss";
  if (needsTarget && (!/^\d+$/.test(post) || (comment && !/^\d+$/.test(comment)))) return { error: "대상을 찾을 수 없어요." };
  const needsReason = op === "hide" || op === "delete" || op === "warn" || op === "write_ban" || op === "semusa_no";
  if (needsReason && (reason.length < 1 || reason.length > 300)) return { error: "사유를 1~300자로 적어 주세요." };

  let res: { error: { code?: string; message: string } | null };
  switch (op) {
    case "hide":
      res = await supabase.rpc("admin_hide", { ...target, p_reason: reason });
      break;
    case "restore":
      res = await supabase.rpc("admin_restore", target);
      break;
    case "delete": {
      // 글을 지우면 붙은 그림 파일도 지운다(파일은 DB 가 지울 수 없다, 0026)
      const files = comment ? [] : await imagePathsOf(supabase, target.p_post);
      res = await supabase.rpc("admin_delete", { ...target, p_reason: reason });
      if (!res.error) await removeFiles(supabase, files);
      break;
    }
    case "dismiss":
      res = await supabase.rpc("admin_dismiss_reports", target);
      break;
    case "warn":
    case "write_ban":
      if (!UUID.test(user)) return { error: "회원을 찾을 수 없어요." };
      if (!DAYS.has(days)) return { error: "기간을 골라 주세요." };
      res = await supabase.rpc("admin_sanction", { p_user: user, p_kind: op, p_days: op === "write_ban" && days ? Number(days) : null, p_reason: reason });
      break;
    case "lift":
      if (!/^\d+$/.test(sanction)) return { error: "제한 기록을 찾을 수 없어요." };
      res = await supabase.rpc("admin_lift", { p_sanction: Number(sanction) });
      break;
    case "semusa_ok":
    case "semusa_no":
      // 세무사 확인·반려(DB 0022). 반려 사유는 회원 알림에 그대로 보인다
      if (!UUID.test(user)) return { error: "회원을 찾을 수 없어요." };
      res = await supabase.rpc("admin_semusa_decide", { p_user: user, p_ok: op === "semusa_ok", p_reason: op === "semusa_no" ? reason : "" });
      break;
    default:
      return { error: "알 수 없는 조치예요." };
  }
  if (res.error) {
    console.error("[admin] act failed:", op, res.error.code, res.error.message);
    return { error: res.error.code === "42501" ? "운영자만 할 수 있어요." : "처리하지 못했어요. 이미 처리됐는지 새로 고쳐 확인해 주세요." };
  }
  revalidatePath("/admin");
  if (needsTarget) {
    revalidatePath("/community", "layout");
    revalidatePath("/");
  }
  return { at: Date.now() };
}
