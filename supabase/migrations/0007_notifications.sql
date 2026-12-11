-- 세무인 커뮤니티: 알림(종 아이콘)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0006 다음).
-- 알림이 가는 경우: 내 글에 댓글, 내 댓글(또는 그 답글)에 답글. 내가 쓴 댓글로는 나한테 안 간다.
-- 알림은 받는 사람만 볼 수 있다.

-- 답글이 "누구에게" 단 것인지(답글에 단 답글은 맨 위 댓글 아래로 붙지만, 알림은 원래 상대에게)
alter table public.comments
  add column if not exists reply_to_author uuid references public.profiles (id) on delete set null;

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

-- 알림 ----------------------------------------------------------------------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  -- comment: 내 글에 댓글 / reply: 내 댓글에 답글
  kind text not null check (kind in ('comment', 'reply')),
  post_id bigint not null references public.posts (id) on delete cascade,
  comment_id bigint not null references public.comments (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created on public.notifications (user_id, created_at desc);
create index if not exists notifications_user_unread on public.notifications (user_id) where read_at is null;

create or replace function public.on_comment_notify()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  post_author uuid;
  root_author uuid;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;
  if new.parent_id is not null then
    select c.author_id into root_author from public.comments c where c.id = new.parent_id;
  end if;

  -- 답글: 바로 위 상대와 그 묶음의 맨 위 댓글 작성자
  insert into public.notifications (user_id, actor_id, kind, post_id, comment_id)
  select distinct r, new.author_id, 'reply', new.post_id, new.id
    from unnest(array[new.reply_to_author, root_author]) as r
   where r is not null and r <> new.author_id;

  -- 글쓴이: 위에서 이미 답글 알림을 받은 사람이 아니면 "내 글에 댓글"
  if post_author is not null and post_author <> new.author_id
     and post_author is distinct from new.reply_to_author
     and post_author is distinct from root_author then
    insert into public.notifications (user_id, actor_id, kind, post_id, comment_id)
    values (post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists comments_notify on public.comments;
create trigger comments_notify after insert on public.comments
  for each row execute function public.on_comment_notify();

-- 접근 권한: 본인 알림만 읽고, 읽음 표시만 바꾸고, 지울 수 있다(만드는 건 위 트리거만)
alter table public.notifications enable row level security;
drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "notifications update own" on public.notifications;
create policy "notifications update own" on public.notifications for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "notifications delete own" on public.notifications;
create policy "notifications delete own" on public.notifications for delete to authenticated
  using (auth.uid() = user_id);
revoke insert, update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
