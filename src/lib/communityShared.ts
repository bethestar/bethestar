/** 커뮤니티 공용 타입·상수(브라우저에서도 쓴다) */
export type AnswerState = "waiting" | "answered" | "accepted";

export interface Post {
  id: string;
  boardId: string;
  /** 말머리(세목). 세무 Q&A만 */
  tag?: string;
  title: string;
  /** 글쓴이 구분: 세무사 / 사무소 직원 / 경리 / 기타 */
  authorRole: string;
  authorName: string;
  createdAt: string;
  comments: number;
  likes: number;
  /** 세무 Q&A 글만 쓴다 */
  answer?: AnswerState;
}

export interface PostDetail extends Post {
  body: string;
  authorId: string;
  createdAtIso: string;
  edited?: boolean;
}

export interface Comment {
  id: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  createdAt: string;
  /** 답글이면 부모 댓글 id. 댓글이면 없음 */
  parentId?: string;
  /** 답글이 있어 자리만 남긴 삭제 댓글 */
  deleted?: boolean;
  /** 고친 적 있음 */
  edited?: boolean;
}

/** 세무 Q&A 말머리 */
export const QNA_TAGS = ["양도", "상증", "법인", "소득", "부가"] as const;
export const ROLES = ["세무사", "사무소 직원", "경리", "기타"] as const;

export const ANSWER_LABEL: Record<AnswerState, string> = {
  waiting: "답변 대기",
  answered: "답변 있음",
  accepted: "답변 채택",
};

