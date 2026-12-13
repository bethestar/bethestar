import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from "./config";

/** 서버(페이지·서버 액션·라우트)용 Supabase 클라이언트. 설정 전이면 null */
export async function createClient() {
  if (!supabaseReady) return null;
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy 가 맡는다.
        }
      },
    },
  });
}

/** 로그인한 사용자와 프로필. 없으면 null */
export async function getMe() {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("*") // avatar_path 칸(0012)이 아직 없어도 깨지지 않게 * 로 읽는다
    .eq("id", data.user.id)
    .maybeSingle();
  return {
    id: data.user.id,
    email: data.user.email ?? "",
    provider: (data.user.app_metadata?.provider as string | undefined) ?? "email",
    nickname: (profile?.nickname as string | undefined) ?? "",
    role: (profile?.role as string | undefined) ?? "",
    avatarPath: (profile?.avatar_path as string | null | undefined) ?? null,
  };
}
