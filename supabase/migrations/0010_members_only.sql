-- 세무인 커뮤니티: 글 내용은 회원만, 세무사 전용 게시판
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0009 다음).
--
-- 1) 글 목록(제목·글쓴이·숫자)은 누구나 본다. 글 본문과 댓글은 로그인한 회원만 읽는다.
--    로그아웃(anon)에게는 posts 의 body 칸 읽기 권한을 주지 않는다(칸 단위 권한).
--    주의: 앞으로 posts 에 칸을 더하면 anon 에게 보일 칸이면 아래 grant 목록에도 더한다.
-- 2) 세무사 전용 게시판(board_id 'semusa'): 내 정보의 하시는 일이 '세무사'인 회원만
--    본문·댓글을 읽고 글을 쓴다. 그 밖의 사람에게는 semusa_titles() 로 제목·숫자·날짜만
--    (글쓴이·본문 없이) 돌려주어 회색 목록으로 보인다. 베타 동안은 별도 인증 없이 profiles.role 로 판단한다.
--    인증을 붙이면 is_semusa() 안만 바꾸면 된다.

-- 게시판 목록에 semusa 추가 ---------------------------------------------------
-- 0001 에서 이름 없이 만든 board_id 검사 규칙을 이름과 상관없이 찾아 지운다
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.posts'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%board_id%'
  loop
    execute format('alter table public.posts drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.posts add constraint posts_board_id_check
  check (board_id in ('qna', 'free', 'office', 'semusa', 'bookkeeping', 'jobs'));

-- 지금 사용자가 세무사인가 -----------------------------------------------------
create or replace function public.is_semusa()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = '세무사');
$$;
revoke all on function public.is_semusa() from public;
grant execute on function public.is_semusa() to anon, authenticated;

-- 글 읽기: 세무사 전용 글은 세무사만 ------------------------------------------
drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select
  using (board_id <> 'semusa' or public.is_semusa());

-- 글 쓰기: 세무사 전용 게시판은 세무사만
drop policy if exists "posts insert own" on public.posts;
create policy "posts insert own" on public.posts for insert to authenticated
  with check (auth.uid() = author_id and (board_id <> 'semusa' or public.is_semusa()));

-- 로그아웃 상태는 본문(body)을 못 읽게: 표 전체 권한을 거두고 목록에 쓰는 칸만 준다
revoke select on public.posts from anon;
grant select (id, board_id, tag, title, author_id, answer_state, comment_count, like_count, created_at, edited_at)
  on public.posts to anon;

-- 댓글: 회원만, 그리고 그 글을 볼 수 있는 사람만 -----------------------------
drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and (p.board_id <> 'semusa' or public.is_semusa())));

drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments for insert to authenticated
  with check (
    auth.uid() = author_id
    and exists (select 1 from public.posts p where p.id = post_id and (p.board_id <> 'semusa' or public.is_semusa()))
  );

-- 추천: 볼 수 있는 글에만 ----------------------------------------------------
drop policy if exists "likes insert own" on public.post_likes;
create policy "likes insert own" on public.post_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.posts p where p.id = post_id and (p.board_id <> 'semusa' or public.is_semusa()))
  );

-- 세무사가 아닌 사람에게 보일 세무사 전용 글 목록: 제목·댓글 수·추천 수·날짜만(글쓴이·본문 없음) ---
create or replace function public.semusa_titles(lim int default 50)
returns table (id bigint, title text, comment_count int, like_count int, created_at timestamptz)
language sql
stable
security definer set search_path = ''
as $$
  select p.id, p.title, p.comment_count, p.like_count, p.created_at
    from public.posts p
   where p.board_id = 'semusa'
   order by p.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
revoke all on function public.semusa_titles(int) from public;
grant execute on function public.semusa_titles(int) to anon, authenticated;
