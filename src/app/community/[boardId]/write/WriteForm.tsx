"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState, startTransition, type FormEvent } from "react";
import { createPost, updatePost, type FormState } from "@/app/community/actions";
import { BOARD_TAGS, isBoardTag, isBodyOptional, SEMUSA_BOARD, tagLabel } from "@/lib/communityShared";
import { communityCategories } from "@/lib/menuData";
import type { CatalogDoc } from "@/lib/communityRefs";
import RefPicker from "@/components/community/RefPicker";
import { AiCheck } from "@/components/community/AiMark";
import SimilarQuestions from "@/components/community/SimilarQuestions";
import { QNA_DRAFT_KEY } from "@/lib/qnaDraft";
import { bodyHint } from "@/lib/writeHints";
import { clearDraft, readDraft, saveDraft, type WriteDraft } from "@/lib/writeDraft";

const chip = (on: boolean) =>
  `inline-flex h-9 cursor-pointer items-center rounded-full border px-3.5 text-[13px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600 ${
    on ? "border-brand-600 bg-brand-50 font-semibold text-brand-700" : "border-gray-300 text-gray-700 hover:border-gray-400"
  }`;

/**
 * 글쓰기 칸. 게시판과 말머리를 이 화면 안에서 고르며, 바꿔도 쓰던 제목·본문은 그대로 남는다.
 * initial(글 id·제목·본문·말머리)을 주면 고치기 화면이 된다(게시판은 못 바꾸고 임시 저장도 하지 않는다).
 */
export default function WriteForm({
  boardId,
  initialTag = "",
  initial,
  userId,
  semusaOk = false,
  lawDocs,
  defaultBody,
  fromCalc,
}: {
  boardId: string;
  /** 미리 골라 둘 말머리(목록에서 거르던 말머리) */
  initialTag?: string;
  initial?: { postId: string; title: string; body: string; tag?: string; ai?: boolean };
  /** 임시 저장 주인. 새 글에서만 쓴다 */
  userId?: string;
  /** 세무사 전용 게시판에 쓸 수 있는가 */
  semusaOk?: boolean;
  /** 근거 조문 찾기에 쓰는 법령 목록 (세무·회계 Q&A에서만 보인다) */
  lawDocs?: CatalogDoc[];
  /** 새 글 본문 처음 값 (법령 화면 "이 조문으로 질문하기"에서 온 조문) */
  defaultBody?: string;
  /** 계산기 "이 계산으로 질문하기"에서 왔으면 그 탭에 남긴 초안(입력값·결과·근거)을 빈 본문에 넣는다 */
  fromCalc?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(initial ? updatePost : createPost, {});
  const [board, setBoard] = useState(boardId);
  const [tag, setTag] = useState(initial?.tag ?? initialTag);
  const [semusaNote, setSemusaNote] = useState(false);
  // 세무·회계 Q&A 새 질문에서 비슷한 질문을 찾을 제목
  const [titleText, setTitleText] = useState("");
  const [offer, setOffer] = useState<WriteDraft | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autosave = !initial && Boolean(userId);
  const isQna = board === "qna";

  const aiBox = () => formRef.current?.elements.namedItem("ai") as HTMLInputElement | null;
  const field = (name: "title" | "body") => formRef.current?.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;

  /** 지금 칸에 있는 글을 임시 저장한다. 제목이 비고 본문이 처음 값 그대로면 저장하지 않는다 */
  const store = useCallback(
    (over: { board?: string; tag?: string; sent?: boolean } = {}) => {
      clearTimeout(timer.current);
      if (!autosave || !userId) return;
      const title = field("title")?.value ?? "";
      const body = field("body")?.value ?? "";
      if (!title.trim() && body.trim() === (defaultBody ?? "").trim()) return;
      saveDraft({ userId, boardId: over.board ?? board, tag: over.tag ?? tag, title, body, ai: aiBox()?.checked ?? false, sent: over.sent });
    },
    [autosave, userId, board, tag, defaultBody],
  );

  // 화면이 열리면: 계산기에서 온 초안을 넣고, 전에 쓰던 글이 있으면 이어 쓸지 묻는다
  useEffect(() => {
    if (initial) return;
    if (fromCalc) {
      let draft: string | null = null;
      try {
        draft = sessionStorage.getItem(QNA_DRAFT_KEY);
        sessionStorage.removeItem(QNA_DRAFT_KEY);
      } catch {
        // 저장소가 막혀 있으면 빈 칸으로 연다
      }
      const ta = document.getElementById("body") as HTMLTextAreaElement | null;
      if (draft && ta && !ta.value.trim()) {
        ta.value = draft;
        // "궁금한 점: " 뒤에 바로 이어 쓰게
        const at = draft.indexOf("\n");
        ta.focus();
        ta.setSelectionRange(at < 0 ? draft.length : at, at < 0 ? draft.length : at);
        ta.scrollTop = 0;
      }
    }
    if (!userId) return;
    const t = setTimeout(() => setOffer(readDraft(userId)), 0);
    return () => clearTimeout(t);
  }, [fromCalc, initial, userId]);

  // 올리지 못하고 돌아오면 "올림" 표시를 지워 초안을 남긴다
  useEffect(() => {
    if (state.error) store();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 오류가 새로 왔을 때만
  }, [state]);

  const pickBoard = (id: string) => {
    if (id === SEMUSA_BOARD && !semusaOk) {
      setSemusaNote(true);
      return;
    }
    setSemusaNote(false);
    const nextTag = isBoardTag(id, tag) ? tag : "";
    setBoard(id);
    setTag(nextTag);
    store({ board: id, tag: nextTag });
  };

  const resume = () => {
    if (!offer) return;
    const usable = communityCategories.some((c) => c.id === offer.boardId) && (offer.boardId !== SEMUSA_BOARD || semusaOk);
    const nextBoard = usable ? offer.boardId : board;
    setBoard(nextBoard);
    setTag(isBoardTag(nextBoard, offer.tag) ? offer.tag : "");
    const [t, b] = [field("title"), field("body")];
    if (t) t.value = offer.title;
    if (b) b.value = offer.body;
    const ai = aiBox();
    if (ai) ai.checked = Boolean(offer.ai);
    setTitleText(offer.title);
    setOffer(null);
    b?.focus();
  };

  // form 의 action 속성을 쓰면 오류로 돌아올 때 React 가 칸을 비운다. 직접 보내서 쓰던 글을 남긴다
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    store({ sent: true });
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onInput={() => {
        if (!autosave) return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => store(), 400);
      }}
      onBlur={() => autosave && !pending && store()}
      className="space-y-5"
    >
      <input type="hidden" name="boardId" value={board} />
      {initial && <input type="hidden" name="postId" value={initial.postId} />}

      {!initial && (
        <>
          <h1 className="text-2xl font-extrabold text-gray-900">{isQna ? "질문하기" : "글쓰기"}</h1>
          {offer && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-brand-50 px-4 py-3 text-sm" role="status">
              <p className="min-w-0 flex-1 basis-52 text-gray-800">
                쓰던 글이 있어요: <b className="break-words font-semibold">{offer.title.trim() || offer.body.trim().slice(0, 30)}</b>
              </p>
              <span className="flex shrink-0 gap-2">
                <button type="button" onClick={resume} className="h-9 rounded-lg bg-brand-600 px-3.5 text-[13px] font-bold text-white hover:bg-brand-700">
                  이어 쓰기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearDraft();
                    setOffer(null);
                    store();
                  }}
                  className="h-9 rounded-lg px-2.5 text-[13px] text-gray-600 hover:text-gray-900"
                >
                  지우기
                </button>
              </span>
            </div>
          )}
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700">게시판</legend>
            <div className="flex flex-wrap gap-1.5">
              {communityCategories.map((c) => (
                <label key={c.id} className={chip(board === c.id)}>
                  {/* name 을 주지 않으면 폼 값에 들어가지 않는다. 게시판 값은 위 hidden 칸이 보낸다 */}
                  <input type="radio" className="sr-only" checked={board === c.id} onChange={() => pickBoard(c.id)} />
                  {c.label}
                </label>
              ))}
            </div>
            {semusaNote && (
              <p className="mt-2 text-[13px] text-gray-600" role="status">
                세무사 전용은 운영자가 확인한 세무사 회원만 쓸 수 있어요.{" "}
                <Link href="/community/semusa" className="font-semibold text-brand-700 underline-offset-2 hover:underline">확인 요청하기</Link>
              </p>
            )}
          </fieldset>
        </>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-gray-700">말머리</legend>
        <div className="space-y-2">
          {(BOARD_TAGS[board] ?? []).map((g, i) => (
            <div key={g.label ?? i} className="flex items-start gap-2">
              {g.label && <span className="w-8 shrink-0 pt-2 text-[13px] text-gray-500">{g.label}</span>}
              <div className="flex flex-wrap gap-1.5">
                {g.tags.map((t) => (
                  <label key={t} className={chip(tag === t)}>
                    <input
                      type="radio"
                      name="tag"
                      value={t}
                      required
                      checked={tag === t}
                      onChange={() => {
                        setTag(t);
                        store({ tag: t });
                      }}
                      className="sr-only"
                    />
                    {tagLabel(t)}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-gray-700">제목</label>
        <input id="title" name="title" required minLength={2} maxLength={100} defaultValue={initial?.title} autoComplete="off"
          onInput={(e) => !initial && setTitleText(e.currentTarget.value)}
          className="h-12 w-full rounded-lg border border-gray-300 px-4 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
        {isQna && !initial && <SimilarQuestions title={titleText} />}
      </div>
      <div>
        <label htmlFor="body" className="mb-1.5 block text-sm font-medium text-gray-700">
          본문{isBodyOptional(board) && <span className="ml-1 font-normal text-gray-500">(없어도 돼요)</span>}
        </label>
        <textarea id="body" name="body" required={!isBodyOptional(board)} minLength={2} maxLength={20000} rows={12} defaultValue={initial?.body ?? defaultBody}
          placeholder={bodyHint(board, tag)}
          className="w-full rounded-lg border border-gray-300 p-4 text-base leading-relaxed focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200" />
        {isQna && lawDocs && lawDocs.length > 0 && <RefPicker docs={lawDocs} textareaId="body" />}
      </div>
      <AiCheck defaultChecked={initial?.ai} note={isQna ? "근거 조문은 직접 확인해 주세요." : undefined} />
      {isQna && !initial && <p className="text-[13px] text-gray-500">실무자끼리 나누는 의견이며 세무 상담이 아닙니다.</p>}
      {state.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending}
        className="h-12 w-full rounded-lg bg-brand-600 text-[15px] font-bold text-white hover:bg-brand-700 disabled:opacity-60">
        {pending ? (initial ? "저장 중…" : "올리는 중…") : initial ? "고친 내용 저장" : "올리기"}
      </button>
    </form>
  );
}
