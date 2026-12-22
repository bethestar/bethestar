/** 커뮤니티 공용 타입·상수(브라우저에서도 쓴다) */
import type { CommunityRef } from "./communityRefs";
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

/** 운영자가 가린 글·댓글의 원래 내용과 사유(글쓴이 본인과 운영자만 받는다) */
export interface HiddenOriginal {
  title?: string;
  body: string;
  reason: string;
}

export interface PostDetail extends Post {
  body: string;
  /** 로그아웃이라 본문을 받지 못함(글 내용은 회원만) */
  bodyHidden?: boolean;
  authorId: string;
  createdAtIso: string;
  edited?: boolean;
  /** 운영 정책에 따라 가려진 글(제목·본문은 안내 문구로 바뀌어 온다) */
  hidden?: boolean;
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
  /** 운영 정책에 따라 가려진 댓글(본문은 안내 문구로 바뀌어 온다) */
  hidden?: boolean;
  /** 본문 속 근거 조문·사건번호 (서버에서 찾아 넣는다) */
  refs?: CommunityRef[];
}

/** 세무 Q&A 말머리 */
export const QNA_TAGS = ["양도", "상증", "법인", "소득", "부가"] as const;
export const ROLES = ["세무사", "사무소 직원", "경리", "기타"] as const;

/**
 * 세무사 전용 게시판. 하시는 일이 '세무사'이고 운영자가 확인한 회원만 목록·본문·댓글을 읽고 쓴다
 * (DB 규칙: 0010_members_only.sql, 확인제는 0022_prelaunch.sql is_semusa()). 운영자도 읽을 수 있다(0020).
 */
export const SEMUSA_BOARD = "semusa";
export const SEMUSA_ROLE = "세무사";

/**
 * 회원 전용 게시판: 목록(제목)까지 로그인한 회원만 본다. 로그아웃이면 목록·검색·인기글에서 빠진다
 * (DB 규칙: supabase/migrations/0015_jobs_members_only.sql).
 * 구인·구직: 비회원에게 구인·구직 정보를 보이지 않기 위함(「직업안정법」 제2조의2제8호·제23조 직업정보제공사업 쟁점, 2026-12-15 사용자 결정).
 */
export const MEMBERS_ONLY_BOARDS: readonly string[] = ["jobs"];

/** 로그인해야 목록을 볼 수 있는 게시판인가 */
export function isMembersOnlyBoard(boardId: string): boolean {
  return MEMBERS_ONLY_BOARDS.includes(boardId);
}

/**
 * 세무사 확인 상태(DB 0022 my_semusa_status). not_semusa: 하시는 일이 세무사가 아니거나 로그아웃,
 * none: 확인 요청 전, requested: 운영자 확인 중, verified: 확인됨, rejected: 반려, error: 상태를 읽지 못함
 */
export type SemusaStatus = "not_semusa" | "none" | "requested" | "verified" | "rejected" | "error";

/** 이 게시판 글을 볼 수 있는가. semusaOk 는 확인된 세무사이거나 운영자인지(getSemusaAccess) */
export function canSeeBoard(boardId: string, semusaOk = false): boolean {
  return boardId !== SEMUSA_BOARD || semusaOk;
}

export const ANSWER_LABEL: Record<AnswerState, string> = {
  waiting: "답변 대기",
  answered: "답변 있음",
  accepted: "답변 채택",
};


/** 신고 사유(이용약관 제8조 항목과 맞춘다). DB reports.reason 값과 같아야 한다 */
export const REPORT_REASONS = [
  { id: "privacy", label: "개인정보·업무상 비밀 노출" },
  { id: "rights", label: "명예훼손·권리 침해" },
  { id: "abuse", label: "욕설·음란·혐오 표현" },
  { id: "ad", label: "광고·홍보" },
  { id: "other", label: "기타" },
] as const;
export const REPORT_REASON_LABEL: Record<string, string> = Object.fromEntries(REPORT_REASONS.map((r) => [r.id, r.label]));

/** 운영 문의 메일(이용약관·처리방침의 문의처와 같다) */
export const CONTACT_EMAIL = "semuin.help@gmail.com";
