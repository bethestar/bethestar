/**
 * Supabase 연결 값. Vercel 환경 변수에 넣는다(공개 키라 브라우저에 보여도 되는 값).
 * - NEXT_PUBLIC_SUPABASE_URL
 * - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (예전 이름 NEXT_PUBLIC_SUPABASE_ANON_KEY 도 받는다)
 * 값이 없으면 로그인·글쓰기를 끄고 "준비 중" 화면을 보여 준다.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabaseReady = Boolean(SUPABASE_URL && SUPABASE_KEY);
