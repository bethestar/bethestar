-- 세무인 조문 메모: 회원이 법령 조문마다 자기만 보는 메모를 남긴다.
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0001 다음).
-- 메모는 본인만 읽고 쓴다(즐겨찾기 0004 와 같다). 회원 탈퇴 때 profiles cascade 로 함께 지워진다.

create table if not exists public.article_memos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- "{법령ID}:{조문 앵커}" (예 001565:a28). 즐겨찾기 article 의 ref_key 와 같은 모양
  ref_key text not null check (char_length(ref_key) between 1 and 80),
  -- 목록에 보일 이름과 주소(저장할 때의 이름을 남겨 둔다)
  title text not null check (char_length(title) between 1 and 300),
  href text not null check (href like '/%' and char_length(href) <= 500),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, ref_key)
);
create index if not exists article_memos_user_updated on public.article_memos (user_id, updated_at desc);

alter table public.article_memos enable row level security;

drop policy if exists "article_memos read own" on public.article_memos;
create policy "article_memos read own" on public.article_memos for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "article_memos insert own" on public.article_memos;
create policy "article_memos insert own" on public.article_memos for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "article_memos update own" on public.article_memos;
create policy "article_memos update own" on public.article_memos for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "article_memos delete own" on public.article_memos;
create policy "article_memos delete own" on public.article_memos for delete to authenticated
  using (auth.uid() = user_id);
