/** 커뮤니티 공용 타입·상수(브라우저에서도 쓴다) */
import type { CommunityRef } from "./communityRefs";
export type AnswerState = "waiting" | "answered" | "accepted";

export interface Post {
  id: string;
  boardId: string;
  /** 말머리. 게시판마다 정해진 값(BOARD_TAGS). 예전 글은 없을 수 있다 */
  tag?: string;
  title: string;
  /** 글쓴이 구분: 세무사 / 사무소 직원 / 경리 / 기타 */
  authorRole: string;
  authorName: string;
  createdAt: string;
  /** 최근 하루 안에 새 댓글이 달림(커뮤니티 첫 화면의 "새 댓글" 표시) */
  freshComment?: boolean;
  comments: number;
  likes: number;
  /** 세무·회계 Q&A 글만 쓴다 */
  answer?: AnswerState;
  /** 쓴 사람이 "AI 작성"을 켠 글 */
  ai?: boolean;
  /** 조회수. 세무사 전용 회색 목록에는 없다 */
  views?: number;
  /** 붙인 그림 수 */
  images?: number;
  /** 글쓴이가 켠 확인된 세무사 표시(DB 0026) */
  authorSemusa?: boolean;
}

/** 한 글에 붙일 수 있는 그림 수(DB 0026 on_post_image_change 와 같다) */
export const MAX_IMAGES = 4;

export interface PostImage {
  path: string;
  /** 잠깐만 살아 있는 주소. 만들지 못했으면 빈 글자 */
  url: string;
  width: number;
  height: number;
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
  /** 채택된 답변(댓글) id. 세무·회계 Q&A만, 로그인했을 때만 온다 */
  acceptedId?: string;
}

export interface Comment {
  id: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  /** 확인된 세무사 표시(DB 0026) */
  authorSemusa?: boolean;
  createdAt: string;
  /** 답글이면 부모 댓글 id. 댓글이면 없음 */
  parentId?: string;
  /** 답글이 있어 자리만 남긴 삭제 댓글 */
  deleted?: boolean;
  /** 고친 적 있음 */
  edited?: boolean;
  /** 운영 정책에 따라 가려진 댓글(본문은 안내 문구로 바뀌어 온다) */
  hidden?: boolean;
  /** 세무·회계 Q&A 답변(글에 바로 단 댓글)이 받은 추천 수 */
  likes: number;
  /** 쓴 사람이 "AI 작성"을 켠 댓글 */
  ai?: boolean;
  /** 본문 속 근거 조문·사건번호 (서버에서 찾아 넣는다) */
  refs?: CommunityRef[];
}

export interface TagGroup {
  /** 묶음 이름(세무·회계 Q&A만 두 묶음) */
  label?: string;
  tags: readonly string[];
}

/**
 * 게시판별 말머리(2026-12-24 게시판 기획). 새 글은 하나를 꼭 고른다.
 * 값을 더하거나 바꾸면 DB 규칙 posts_tag_check(supabase/migrations/0024_boards_v2.sql)도 새 마이그레이션으로 함께 바꾼다.
 * 맞는지는 `npm run boards:check` 가 본다.
 */
export const BOARD_TAGS: Record<string, readonly TagGroup[]> = {
  qna: [
    { label: "세목", tags: ["양도", "상증", "소득", "법인", "부가", "지방세", "국세기본·조사"] },
    { label: "실무", tags: ["원천·연말정산", "급여·4대보험", "증빙·전표", "결산·회계", "기타"] },
  ],
  knowhow: [{ tags: ["신고 시즌", "업무 팁", "서식·엑셀", "개정세법", "프로그램"] }],
  ai: [{ tags: ["프롬프트", "활용 사례", "도구·자동화", "AI 질문", "소식"] }],
  free: [{ tags: ["잡담", "사무소 운영", "직장 생활·이직", "고민"] }],
  jobs: [{ tags: ["구인", "구직"] }],
  semusa: [{ tags: ["수임·보수", "직원·사무소", "업무 책임", "기타"] }],
};

export function isBoardTag(boardId: string, tag: string): boolean {
  return (BOARD_TAGS[boardId] ?? []).some((g) => g.tags.includes(tag));
}

/** 화면에 보일 말머리 이름. DB 값 "상증"은 풀어 쓴다 */
export function tagLabel(tag: string): string {
  return tag === "상증" ? "상속·증여" : tag;
}

/** 글쓰기 주소. tag 가 그 게시판 말머리면 미리 골라 둔다 */
export function writeHref(boardId: string, tag = ""): string {
  return `/community/${boardId}/write${isBoardTag(boardId, tag) ? `?tag=${encodeURIComponent(tag)}` : ""}`;
}

/** 세무·회계 Q&A 목록을 답변 상태·인기로 거르는 값(?f=). 말머리와 함께 걸 수 있다(?f=accepted&t=양도) */
export const QNA_STATUS = [
  { id: "popular", label: "인기" },
  { id: "waiting", label: "답변 대기" },
  { id: "accepted", label: "채택된 답" },
] as const;

export function isQnaStatus(boardId: string, f: string): boolean {
  return boardId === "qna" && QNA_STATUS.some((s) => s.id === f);
}

/** 게시판 목록 주소. 하나만 거르면 ?f=, 답변 상태와 말머리를 함께 거르면 ?f=상태&t=말머리 */
export function boardHref(boardId: string, status = "", tag = ""): string {
  const f = status || tag;
  if (!f) return `/community/${boardId}`;
  return `/community/${boardId}?f=${encodeURIComponent(f)}${status && tag ? `&t=${encodeURIComponent(tag)}` : ""}`;
}

/** 닫은 게시판(2026-12-24)의 옛 주소가 갈 새 자리. 글 주소(/community/office/12)는 글 화면이 그 글의 지금 게시판으로 넘긴다 */
export const CLOSED_BOARDS: Record<string, { boardId: string; tag?: string }> = {
  office: { boardId: "free", tag: "사무소 운영" },
  bookkeeping: { boardId: "qna" },
};

/** 본문 없이 제목만으로 올릴 수 있는 게시판인가 (DB posts_body_check 와 같다) */
export function isBodyOptional(boardId: string): boolean {
  return boardId === "free";
}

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
