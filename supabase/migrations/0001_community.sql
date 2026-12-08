-- 세무인 커뮤니티: 회원 프로필 · 글 · 댓글 · 추천
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만).

-- 회원 프로필 ------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null default '',
  role text not null default '기타' check (role in ('세무사', '사무소 직원', '경리', '기타')),
  created_at timestamptz not null default now()
);

-- 가입하면 프로필을 자동으로 만든다(닉네임·구분은 가입 화면이나 카카오 별명에서)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, nickname, role)
  values (
    new.id,
    left(coalesce(
      new.raw_user_meta_data ->> 'nickname',
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'full_name',
      split_part(coalesce(new.email, ''), '@', 1),
      ''
    ), 20),
    case when new.raw_user_meta_data ->> 'role' in ('세무사', '사무소 직원', '경리', '기타')
         then new.raw_user_meta_data ->> 'role' else '기타' end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 글 ---------------------------------------------------------------------
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  board_id text not null check (board_id in ('qna', 'free', 'office', 'bookkeeping', 'jobs')),
  tag text check (tag is null or tag in ('양도', '상증', '법인', '소득', '부가')),
  title text not null check (char_length(title) between 2 and 100),
  body text not null check (char_length(body) between 2 and 20000),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  answer_state text check (answer_state is null or answer_state in ('waiting', 'answered', 'accepted')),
  comment_count int not null default 0,
  like_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists posts_board_created on public.posts (board_id, created_at desc);
create index if not exists posts_created on public.posts (created_at desc);

-- 댓글 -------------------------------------------------------------------
create table if not exists public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists comments_post on public.comments (post_id, created_at);

-- 추천(한 사람이 한 글에 한 번) --------------------------------------------
create table if not exists public.post_likes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 숫자 맞추기: 댓글 수·추천 수, Q&A 답변 상태 ---------------------------------
create or replace function public.on_comment_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts p
       set comment_count = p.comment_count + 1,
           answer_state = case
             when p.board_id = 'qna' and p.answer_state = 'waiting' and new.author_id <> p.author_id
             then 'answered' else p.answer_state end
     where p.id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;
drop trigger if exists comments_count on public.comments;
create trigger comments_count after insert or delete on public.comments
  for each row execute function public.on_comment_change();

create or replace function public.on_like_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;
drop trigger if exists likes_count on public.post_likes;
create trigger likes_count after insert or delete on public.post_likes
  for each row execute function public.on_like_change();

-- 새 Q&A 글은 '답변 대기'로 시작, 숫자 칸은 글쓴이가 못 바꾸게 ------------------
create or replace function public.on_post_insert()
returns trigger
language plpgsql
as $$
begin
  new.answer_state := case when new.board_id = 'qna' then 'waiting' else null end;
  new.comment_count := 0;
  new.like_count := 0;
  if new.board_id <> 'qna' then new.tag := null; end if;
  return new;
end;
$$;
drop trigger if exists posts_before_insert on public.posts;
create trigger posts_before_insert before insert on public.posts
  for each row execute function public.on_post_insert();

-- 접근 권한(RLS) ----------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.post_likes enable row level security;

-- 읽기: 누구나
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (true);
drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select using (true);
drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select using (true);
drop policy if exists "likes read" on public.post_likes;
create policy "likes read" on public.post_likes for select using (true);

-- 쓰기: 로그인한 본인 것만
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update
  using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "posts insert own" on public.posts;
create policy "posts insert own" on public.posts for insert to authenticated
  with check (auth.uid() = author_id);
drop policy if exists "posts delete own" on public.posts;
create policy "posts delete own" on public.posts for delete to authenticated
  using (auth.uid() = author_id);

drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments for insert to authenticated
  with check (auth.uid() = author_id);
drop policy if exists "comments delete own" on public.comments;
create policy "comments delete own" on public.comments for delete to authenticated
  using (auth.uid() = author_id);

drop policy if exists "likes insert own" on public.post_likes;
create policy "likes insert own" on public.post_likes for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "likes delete own" on public.post_likes;
create policy "likes delete own" on public.post_likes for delete to authenticated
  using (auth.uid() = user_id);

-- 글 수정은 본인만, 그리고 제목·본문·말머리만(숫자 칸은 위 트리거가 관리)
revoke update on public.posts from anon, authenticated;
grant update (title, body, tag) on public.posts to authenticated;
drop policy if exists "posts update own" on public.posts;
create policy "posts update own" on public.posts for update to authenticated
  using (auth.uid() = author_id) with check (auth.uid() = author_id);
