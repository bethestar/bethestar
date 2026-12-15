"use client";

import { useActionState, useEffect } from "react";
import { createPost, updatePost, type FormState } from "@/app/community/actions";
import { QNA_TAGS } from "@/lib/communityShared";
import type { CatalogDoc } from "@/lib/communityRefs";
import RefPicker from "@/components/community/RefPicker";
import { QNA_DRAFT_KEY } from "@/lib/qnaDraft";

/** 글쓰기 칸. initial(글 id·제목·본문·말머리)을 주면 고치기 화면이 된다 */
export default function WriteForm({
  boardId,
  initial,
  lawDocs,
  defaultBody,
  fromCalc,
}: {
  boardId: string;
  initial?: { postId: string; title: string; body: string; tag?: string };
  /** 근거 조문 찾기에 쓰는 법령 목록 (세무 Q&A만, 없으면 찾기 버튼 없음) */
  lawDocs?: CatalogDoc[];
  /** 새 글 본문 처음 값 (법령 화면 "이 조문으로 질문하기"에서 온 조문) */
  defaultBody?: string;
  /** 계산기 "이 계산으로 질문하기"에서 왔으면 그 탭에 남긴 초안(입력값·결과·근거)을 빈 본문에 넣는다 */
  fromCalc?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(initial ? updatePost : createPost, {});
  const isQna = boardId === "qna";
  useEffect(() => {
    if (!fromCalc || initial) return;
    let draft: string | null = null;
    try {
      draft = sessionStorage.getItem(QNA_DRAFT_KEY);
      sessionStorage.removeItem(QNA_DRAFT_KEY);
    } catch {
      return;
    }
    const ta = document.getElementById("body") as HTMLTextAreaElement | null;
    if (!draft || !ta || ta.value.trim()) return;
    ta.value = draft;
    // "궁금한 점: " 뒤에 바로 이어 쓰게
    const at = draft.indexOf("\n");
    ta.focus();
    ta.setSelectionRange(at < 0 ? draft.length : at, at < 0 ? draft.length : at);
    ta.scrollTop = 0;
  }, [fromCalc, initial]);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="boardId" value={boardId} />
      {initial && <input type="hidden" name="postId" value={initial.postId} />}
      {isQna && (
        <fieldset>
          <legend className="mb-1.5 block text-sm font-medium text-gray-700">세목</legend>
          <div className="flex flex-wrap gap-2">
            {QNA_TAGS.map((t) => (
              <label key={t} className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-gray-300 px-4 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="tag" value={t} required defaultChecked={initial?.tag === t} className="accent-brand-600" />
                {t}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div>
        <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-gray-700">제목</label>
        <input id="title" name="title" required minLength={2} maxLength={100} defaultValue={initial?.title}
          className="h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
      </div>
      <div>
        <label htmlFor="body" className="mb-1.5 block text-sm font-medium text-gray-700">본문</label>
        <textarea id="body" name="body" required minLength={2} maxLength={20000} rows={12} defaultValue={initial?.body ?? defaultBody}
          placeholder={isQna ? "사실관계(취득·양도 시기, 금액 등)를 적어 주시면 답이 빨라요. 고객 이름·주민번호 같은 개인정보는 빼 주세요." : "고객 이름·주민번호 같은 개인정보는 빼 주세요."}
          className="w-full rounded-lg border border-gray-300 p-4 text-base leading-relaxed focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
        {lawDocs && lawDocs.length > 0 && <RefPicker docs={lawDocs} textareaId="body" />}
      </div>
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-brand-600 text-[15px] font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? (initial ? "저장 중…" : "올리는 중…") : initial ? "고친 내용 저장" : "올리기"}
      </button>
    </form>
  );
}
