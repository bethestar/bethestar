/**
 * 쓰던 글 임시 저장(이 브라우저 localStorage). 서버로 보내지 않는다.
 * 회원 id 를 함께 적어 같은 브라우저를 쓰는 다른 회원에게는 꺼내 보이지 않고, 7일이 지나면 지운다.
 * 올리기를 누르면 sent 표시만 하고, 올라간 글 화면이 열릴 때(ClearDraft) 지운다. 올리다 실패하면 그대로 남는다.
 */
const KEY = "semuin:write-draft";
const KEEP_MS = 7 * 86400000;

export interface WriteDraft {
  userId: string;
  boardId: string;
  tag: string;
  title: string;
  body: string;
  ai?: boolean;
  at: number;
  sent?: boolean;
}

export function readDraft(userId: string): WriteDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as WriteDraft | null;
    if (!d || typeof d.title !== "string" || typeof d.body !== "string") return null;
    if (Date.now() - d.at > KEEP_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return d.userId === userId ? d : null;
  } catch {
    return null;
  }
}

export function saveDraft(d: Omit<WriteDraft, "at">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...d, at: Date.now() }));
  } catch {
    // 저장 공간이 없거나 막혀 있으면 임시 저장 없이 쓴다
  }
}

/** sentOnly: 올리기를 누른 초안만 지운다 */
export function clearDraft(sentOnly = false) {
  try {
    if (sentOnly && !(JSON.parse(localStorage.getItem(KEY) ?? "null") as WriteDraft | null)?.sent) return;
    localStorage.removeItem(KEY);
  } catch {
    // 무시
  }
}
