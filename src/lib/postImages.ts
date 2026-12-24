import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { MAX_IMAGES, type PostImage } from "@/lib/communityShared";

/**
 * 글에 붙인 그림(DB 0026 post_images + 비공개 버킷 post-images). 본문을 볼 수 있는 회원만 읽는다.
 * 파일은 DB 가 지울 수 없어(Storage API 만) 글 삭제·그림 빼기·탈퇴 때 여기 함수로 지운다.
 */
const BUCKET = "post-images";
/** 그림 주소가 살아 있는 시간(초). 글 화면을 열 때마다 새로 만든다 */
const URL_SECONDS = 3600;

type Supa = NonNullable<Awaited<ReturnType<typeof createClient>>>;
type Upload = { path: string; width: number; height: number };

export async function getPostImages(supabase: Supa, postId: string): Promise<PostImage[]> {
  const { data, error } = await supabase
    .from("post_images")
    .select("path, width, height")
    .eq("post_id", Number(postId))
    .order("position")
    .order("id");
  if (error) console.error("[images] list failed:", error.code, error.message);
  const rows = (data ?? []) as Upload[];
  if (!rows.length) return [];
  const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), URL_SECONDS);
  if (signError) console.error("[images] sign failed:", signError.message);
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  // 주소를 못 만든 그림도 자리를 남겨 "불러오지 못했어요"로 알린다
  return rows.map((r) => ({ ...r, url: urls.get(r.path) ?? "" }));
}

/** 글쓰기 폼의 images 값(올린 그림 목록)을 읽는다. 내 폴더의 것만, 4장까지. 모양이 이상하면 null */
export function parseImages(raw: FormDataEntryValue | null, userId: string): Upload[] | null {
  if (raw === null || raw === "") return [];
  try {
    const list = JSON.parse(String(raw)) as Upload[];
    if (!Array.isArray(list) || list.length > MAX_IMAGES) return null;
    const size = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 10000;
    const ok = list.every((i) => typeof i.path === "string" && i.path.startsWith(`${userId}/`) && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(i.path) && size(i.width) && size(i.height));
    return ok && new Set(list.map((i) => i.path)).size === list.length ? list.map(({ path, width, height }) => ({ path, width, height })) : null;
  } catch {
    return null;
  }
}

/** 글의 그림을 list 와 같게 맞춘다(뺀 것은 파일까지 지우고, 더한 것은 잇고, 순서를 맞춘다). 실패하면 false */
export async function setPostImages(supabase: Supa, postId: number, list: Upload[]): Promise<boolean> {
  const { data, error } = await supabase.from("post_images").select("path, position").eq("post_id", postId);
  if (error) {
    console.error("[images] read failed:", error.code, error.message);
    return list.length === 0;
  }
  const now = (data ?? []) as { path: string; position: number }[];
  const gone = now.filter((r) => !list.some((i) => i.path === r.path)).map((r) => r.path);
  if (gone.length) {
    const { error: delError } = await supabase.from("post_images").delete().eq("post_id", postId).in("path", gone);
    if (delError) {
      console.error("[images] detach failed:", delError.code, delError.message);
      return false;
    }
    await removeFiles(supabase, gone);
  }
  const fresh = list.flatMap((i, position) => (now.some((r) => r.path === i.path) ? [] : [{ post_id: postId, ...i, position }]));
  if (fresh.length) {
    const { error: addError } = await supabase.from("post_images").insert(fresh);
    if (addError) {
      console.error("[images] attach failed:", addError.code, addError.message);
      return false;
    }
  }
  for (const [position, i] of list.entries()) {
    const old = now.find((r) => r.path === i.path);
    if (old && old.position !== position) await supabase.from("post_images").update({ position }).eq("path", i.path);
  }
  return true;
}

/** 글을 지우기 전에 그 글의 그림 파일 이름을 적어 둔다 */
export async function imagePathsOf(supabase: Supa, postId: number): Promise<string[]> {
  const { data } = await supabase.from("post_images").select("path").eq("post_id", postId);
  return ((data ?? []) as { path: string }[]).map((r) => r.path);
}

export async function removeFiles(supabase: Supa, paths: string[]): Promise<boolean> {
  if (!paths.length) return true;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.error("[images] remove failed:", error.message);
  return !error;
}

/** 탈퇴: 내 폴더의 그림 파일을 모두 지운다. 다 지우지 못하면 false */
export async function removeAllMyFiles(supabase: Supa, userId: string): Promise<boolean> {
  for (let i = 0; i < 100; i++) {
    const { data, error } = await supabase.storage.from(BUCKET).list(userId, { limit: 100 });
    if (error) {
      console.error("[images] my list failed:", error.message);
      return false;
    }
    if (!data?.length) return true;
    if (!(await removeFiles(supabase, data.map((f) => `${userId}/${f.name}`)))) return false;
  }
  return false;
}

/** 올리다 그만둬 어느 글에도 붙지 않은 내 그림을 하루 뒤에 지운다. 그림 있는 글을 올릴 때 함께 돈다 */
export async function sweepMyFiles(supabase: Supa, userId: string): Promise<void> {
  const { data } = await supabase.storage.from(BUCKET).list(userId, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
  const old = (data ?? []).filter((f) => f.created_at && Date.now() - new Date(f.created_at).getTime() > 86400000).map((f) => `${userId}/${f.name}`);
  if (!old.length) return;
  const { data: used, error } = await supabase.from("post_images").select("path").in("path", old);
  if (error) return;
  const keep = new Set(((used ?? []) as { path: string }[]).map((r) => r.path));
  await removeFiles(supabase, old.filter((p) => !keep.has(p)));
}
