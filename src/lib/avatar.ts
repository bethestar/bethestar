import { SUPABASE_URL } from "@/lib/supabase/config";

/** profiles.avatar_path(버킷 avatars 안 경로) → 공개 사진 주소. 없으면 null */
export function avatarUrl(path: string | null | undefined): string | null {
  if (!path || !SUPABASE_URL) return null;
  return `${SUPABASE_URL}/storage/v1/object/public/avatars/${path.split("/").map(encodeURIComponent).join("/")}`;
}
