/**
 * 커뮤니티 글 데이터.
 * 아직 글 저장소(DB)와 로그인이 없어서 모든 목록이 빈 배열이다.
 * 저장소를 붙이면 이 파일의 함수만 바꾸면 화면은 그대로 쓴다.
 */

export type AnswerState = "waiting" | "answered" | "accepted";

export interface Post {
  id: string;
  boardId: string;
  /** 말머리(세목 등). 세무 Q&A는 양도·상증·법인·소득·부가 */
  tag?: string;
  title: string;
  /** 글쓴이 구분: 세무사 / 사무소 직원 / 경리 */
  authorRole: string;
  createdAt: string;
  comments: number;
  likes: number;
  /** 세무 Q&A 글만 쓴다 */
  answer?: AnswerState;
}

/** 세무 Q&A 말머리 */
export const QNA_TAGS = ["양도", "상증", "법인", "소득", "부가"] as const;

export const ANSWER_LABEL: Record<AnswerState, string> = {
  waiting: "답변 대기",
  answered: "답변 있음",
  accepted: "답변 채택",
};

export async function getLatestPosts(boardId?: string, limit = 20): Promise<Post[]> {
  void boardId;
  void limit;
  return [];
}

export async function getPopularPosts(limit = 5): Promise<Post[]> {
  void limit;
  return [];
}
