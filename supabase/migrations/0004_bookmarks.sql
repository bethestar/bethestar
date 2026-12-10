-- 세무인 즐겨찾기: 회원이 법령 조문·판례·조세심판원 결정을 모아 둔다.
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0001 다음).
-- 즐겨찾기는 본인만 볼 수 있다(글·댓글과 달리 남에게 공개하지 않음).

create table if not exists public.bookmarks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- article: 법령 조문 / case: 판례 / tribunal: 조세심판원 결정
  kind text not null check (kind in ('article', 'case', 'tribunal')),
  -- article: "{법령ID}:{조문 앵커}" (예 001565:a12), case·tribunal: 국가법령정보센터 일련번호
  ref_key text not null check (char_length(ref_key) between 1 and 80),
  -- 목록에 보일 이름과 주소(저장할 때의 이름을 남겨 둔다)
  title text not null check (char_length(title) between 1 and 300),
  sub text not null default '' check (char_length(sub) <= 300),
  href text not null check (href like '/%' and char_length(href) <= 500),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref_key)
);
create index if not exists bookmarks_user_created on public.bookmarks (user_id, created_at desc);

alter table public.bookmarks enable row level security;

drop policy if exists "bookmarks read own" on public.bookmarks;
create policy "bookmarks read own" on public.bookmarks for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "bookmarks insert own" on public.bookmarks;
create policy "bookmarks insert own" on public.bookmarks for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "bookmarks delete own" on public.bookmarks;
create policy "bookmarks delete own" on public.bookmarks for delete to authenticated
  using (auth.uid() = user_id);
