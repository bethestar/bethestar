-- 세무인 커뮤니티: 세무 Q&A 답변 채택·답변 추천, AI 작성 표시
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0024 다음).
-- 사이트 코드를 올리기 전에 먼저 돌린다. 옛 코드도 이 규칙에서 그대로 돌아간다.
--
-- 세무 Q&A 에서 "답변"은 글에 바로 단 댓글(parent_id 가 없는 것)이고, 답글은 "댓글"이라 부른다.
-- 1) 채택: 질문한 회원만 accept_answer / unaccept_answer 함수로 한다. posts.accepted_comment_id 는 직접 못 고친다.
-- 2) 답변 상태(answer_state)는 지금 보이는 답변으로 정한다: 채택 / 남이 단 답변 있음 / 대기.
--    답변이 지워지거나 가려지면 상태도 되돌아가고, 가려진 답변이 되살아나면 채택도 돌아온다.
-- 3) 답변 추천: comment_likes. 내 답변은 추천할 수 없고, 누가 추천했는지는 본인 것만 보인다.
-- 4) AI 작성: 글·댓글에 쓴 사람이 켜는 표시.
-- 5) 알림 종류 accepted: 내 답변이 채택됨.

begin;

alter table public.posts add column if not exists accepted_comment_id bigint references public.comments (id) on delete set null;
alter table public.posts add column if not exists ai_written boolean not null default false;
alter table public.comments add column if not exists ai_written boolean not null default false;
alter table public.comments add column if not exists like_count int not null default 0;
create index if not exists posts_accepted_comment on public.posts (accepted_comment_id) where accepted_comment_id is not null;

-- AI 작성 표시는 글쓴이가 고칠 수 있다(고치기 규칙은 0020 그대로). 로그아웃 목록에도 보인다
grant update (ai_written) on public.posts to authenticated;
grant update (ai_written) on public.comments to authenticated;
grant select (ai_written) on public.posts to anon;

-- 새 글: 채택 칸은 늘 비운 채 시작한다(0024 함수에 한 줄 더함) ---------------------------
create or replace function public.on_post_insert()
returns trigger
language plpgsql
as $$
begin
  if new.board_id = 'office' then
    new.board_id := 'free';
    new.tag := '사무소 운영';
  elsif new.board_id = 'bookkeeping' then
    new.board_id := 'knowhow';
    new.tag := '업무 팁';
  end if;
  new.answer_state := case when new.board_id = 'qna' then 'waiting' else null end;
  new.accepted_comment_id := null;
  new.comment_count := 0;
  new.like_count := 0;
  new.active_at := now();
  return new;
end;
$$;

-- 새 댓글: 추천 수는 늘 0 에서 시작한다(0007 함수에 한 줄 더함) ----------------------------
create or replace function public.on_comment_before_insert()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  p_post bigint;
  p_parent bigint;
  p_author uuid;
begin
  new.like_count := 0;
  new.reply_to_author := null;
  if new.parent_id is null then
    return new;
  end if;
  select c.post_id, c.parent_id, c.author_id into p_post, p_parent, p_author
    from public.comments c where c.id = new.parent_id;
  if not found or p_post <> new.post_id then
    raise exception 'parent comment not in this post';
  end if;
  new.reply_to_author := p_author;
  if p_parent is not null then
    new.parent_id := p_parent;
  end if;
  return new;
end;
$$;

-- 답변 상태 다시 정하기 ---------------------------------------------------------------
create or replace function public.refresh_answer_state(p_post bigint)
returns void
language sql
security definer set search_path = ''
as $$
  update public.posts p
     set answer_state = case
       when exists (select 1 from public.comments c
                     where c.id = p.accepted_comment_id and c.post_id = p.id and not c.deleted and c.hidden_at is null) then 'accepted'
       when exists (select 1 from public.comments c
                     where c.post_id = p.id and c.parent_id is null and c.author_id <> p.author_id
                       and not c.deleted and c.hidden_at is null) then 'answered'
       else 'waiting' end
   where p.id = p_post and p.board_id = 'qna';
$$;
revoke all on function public.refresh_answer_state(bigint) from public, anon, authenticated;

create or replace function public.on_comment_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set comment_count = comment_count + 1, active_at = now() where id = new.post_id;
    perform public.refresh_answer_state(new.post_id);
  elsif tg_op = 'DELETE' then
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
    perform public.refresh_answer_state(old.post_id);
  else
    -- 자리만 남긴 삭제는 채택도 푼다. 가리기는 되살릴 수 있어 채택 칸을 남겨 둔다
    if new.deleted then
      update public.posts set accepted_comment_id = null where id = new.post_id and accepted_comment_id = new.id;
    end if;
    perform public.refresh_answer_state(new.post_id);
  end if;
  return null;
end;
$$;
drop trigger if exists comments_state on public.comments;
create trigger comments_state after update of deleted, hidden_at on public.comments
  for each row when (old.deleted is distinct from new.deleted or old.hidden_at is distinct from new.hidden_at)
  execute function public.on_comment_change();

-- 답변 추천 -------------------------------------------------------------------------
create table if not exists public.comment_likes (
  comment_id bigint not null references public.comments (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_likes_user on public.comment_likes (user_id);
alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon, authenticated;
grant select, delete on public.comment_likes to authenticated;
grant insert (comment_id, user_id) on public.comment_likes to authenticated;
drop policy if exists "comment likes read own" on public.comment_likes;
create policy "comment likes read own" on public.comment_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists "comment likes delete own" on public.comment_likes;
create policy "comment likes delete own" on public.comment_likes for delete to authenticated using (user_id = auth.uid());
drop policy if exists "comment likes insert own" on public.comment_likes;
create policy "comment likes insert own" on public.comment_likes for insert to authenticated
  with check (
    user_id = auth.uid()
    and not public.is_write_banned()
    and exists (
      select 1 from public.comments c join public.posts p on p.id = c.post_id
       where c.id = comment_id and c.parent_id is null and c.author_id <> auth.uid()
         and not c.deleted and c.hidden_at is null and p.board_id = 'qna' and p.hidden_at is null
    )
  );

create or replace function public.on_comment_like_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  -- 삭제된 댓글은 고치면 오류가 나므로(0008) 건너뛴다. 회원 탈퇴로 추천이 지워질 때도 걸리지 않게 한다
  if tg_op = 'INSERT' then
    update public.comments set like_count = like_count + 1 where id = new.comment_id and not deleted;
  else
    update public.comments set like_count = greatest(like_count - 1, 0) where id = old.comment_id and not deleted;
  end if;
  return null;
end;
$$;
revoke all on function public.on_comment_like_change() from public, anon, authenticated;
drop trigger if exists comment_likes_count on public.comment_likes;
create trigger comment_likes_count after insert or delete on public.comment_likes
  for each row execute function public.on_comment_like_change();

-- 알림 종류 더하기 --------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.notifications add constraint notifications_kind_check check (kind in ('comment', 'reply', 'accepted'));

-- 채택 / 채택 취소 --------------------------------------------------------------------
create or replace function public.accept_answer(p_comment bigint)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_post bigint;
  v_author uuid;
begin
  select c.post_id, c.author_id into v_post, v_author
    from public.comments c
   where c.id = p_comment and c.parent_id is null and not c.deleted and c.hidden_at is null;
  if not found then raise exception 'answer not found' using errcode = 'P0002'; end if;
  perform 1 from public.posts p
    where p.id = v_post and p.board_id = 'qna' and p.author_id = v_me and p.hidden_at is null for update;
  if not found or public.is_write_banned() then raise exception 'not allowed' using errcode = '42501'; end if;

  update public.posts set accepted_comment_id = p_comment where id = v_post;
  perform public.refresh_answer_state(v_post);

  -- 답변한 회원에게 한 번만 알린다(취소했다 다시 채택해도 또 보내지 않는다). 질문한 회원을 차단했으면 보내지 않는다
  if v_author <> v_me
     and not exists (select 1 from public.notifications n where n.kind = 'accepted' and n.comment_id = p_comment)
     and not exists (select 1 from public.user_blocks b where b.blocker_id = v_author and b.blocked_id = v_me) then
    insert into public.notifications (user_id, actor_id, kind, post_id, comment_id)
    values (v_author, v_me, 'accepted', v_post, p_comment);
  end if;
end;
$$;
revoke all on function public.accept_answer(bigint) from public, anon;
grant execute on function public.accept_answer(bigint) to authenticated;

create or replace function public.unaccept_answer(p_post bigint)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  update public.posts set accepted_comment_id = null
   where id = p_post and board_id = 'qna' and author_id = auth.uid() and hidden_at is null and not public.is_write_banned();
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  perform public.refresh_answer_state(p_post);
end;
$$;
revoke all on function public.unaccept_answer(bigint) from public, anon;
grant execute on function public.unaccept_answer(bigint) to authenticated;

-- 지금 있는 질문의 상태를 새 규칙으로 맞춘다 -------------------------------------------------
select public.refresh_answer_state(id) from public.posts where board_id = 'qna';

create index if not exists posts_answer_state on public.posts (answer_state, created_at desc) where board_id = 'qna';

commit;
