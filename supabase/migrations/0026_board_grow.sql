-- 세무인 커뮤니티: 그림 첨부, 관심 말머리 알림, 확인된 세무사 표시, 조회수
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0025 다음).
-- 사이트 코드를 올리기 전에 먼저 돌린다. 옛 코드도 이 규칙에서 그대로 돌아간다.
--
-- 1) 조회수: posts.view_count. 로그인한 회원이 글을 열면 add_post_view 로 하나 더한다. 누가 읽었는지는 저장하지 않는다.
-- 2) 관심 말머리: tag_follows 에 고른 말머리의 새 글이 올라오면 알림 종류 'tag'(댓글 번호 없음)를 만든다.
-- 3) 확인된 세무사 표시: profiles.semusa_badge. 운영자가 확인한 세무사가 스스로 켰을 때만 참이 된다.
--    하시는 일(role)은 그대로 다른 회원에게 보이지 않는다(2026-12-21 결정).
-- 4) 그림: 비공개 버킷 post-images 에 '<회원 id>/<무작위>.jpg' 로 올리고 post_images 에 글과 잇는다. 한 글에 4장까지.
--    본문을 볼 수 있는 회원만 읽는다. 파일은 SQL 로 지울 수 없어(Storage API 만) 글 삭제·탈퇴 때 사이트 코드가 지운다.

begin;

-- 1) 조회수 -------------------------------------------------------------------------
alter table public.posts add column if not exists view_count int not null default 0;
alter table public.posts add column if not exists image_count int not null default 0;
grant select (view_count, image_count) on public.posts to anon;

create or replace function public.add_post_view(p_post bigint)
returns void
language sql
security definer set search_path = ''
as $$
  update public.posts p set view_count = p.view_count + 1
   where p.id = p_post and p.hidden_at is null and p.author_id <> auth.uid()
     and (p.board_id <> 'semusa' or public.is_semusa() or public.is_admin());
$$;
revoke all on function public.add_post_view(bigint) from public, anon;
grant execute on function public.add_post_view(bigint) to authenticated;

-- 새 글: 조회수·그림 수도 0 에서 시작한다(0025 함수에 두 줄 더함)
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
  new.view_count := 0;
  new.image_count := 0;
  new.active_at := now();
  return new;
end;
$$;

-- 2) 관심 말머리 ----------------------------------------------------------------------
create table if not exists public.tag_follows (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  board_id text not null check (board_id in ('qna', 'knowhow', 'ai', 'free', 'jobs', 'semusa')),
  tag text not null check (char_length(tag) between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (user_id, board_id, tag)
);
create index if not exists tag_follows_tag on public.tag_follows (board_id, tag);
alter table public.tag_follows enable row level security;
revoke all on public.tag_follows from anon, authenticated;
grant select, delete on public.tag_follows to authenticated;
grant insert (user_id, board_id, tag) on public.tag_follows to authenticated;
drop policy if exists "tag follows read own" on public.tag_follows;
create policy "tag follows read own" on public.tag_follows for select to authenticated using (user_id = auth.uid());
drop policy if exists "tag follows insert own" on public.tag_follows;
create policy "tag follows insert own" on public.tag_follows for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "tag follows delete own" on public.tag_follows;
create policy "tag follows delete own" on public.tag_follows for delete to authenticated using (user_id = auth.uid());

-- 한 사람이 60개까지(지금 말머리는 모두 32개)
create or replace function public.on_tag_follow_insert()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if (select count(*) from public.tag_follows f where f.user_id = new.user_id) >= 60 then
    raise exception 'too many tag follows' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.on_tag_follow_insert() from public, anon, authenticated;
drop trigger if exists tag_follows_limit on public.tag_follows;
create trigger tag_follows_limit before insert on public.tag_follows
  for each row execute function public.on_tag_follow_insert();

-- 알림 종류 'tag': 댓글 번호가 없다
alter table public.notifications alter column comment_id drop not null;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('comment', 'reply', 'accepted', 'tag') and (kind = 'tag') = (comment_id is null));

create or replace function public.on_post_notify()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, actor_id, kind, post_id)
  select f.user_id, new.author_id, 'tag', new.id
    from public.tag_follows f
   where f.board_id = new.board_id and f.tag = new.tag and f.user_id <> new.author_id
     and not exists (select 1 from public.user_blocks b where b.blocker_id = f.user_id and b.blocked_id = new.author_id)
     -- 세무사 전용은 지금도 볼 수 있는 회원에게만(is_semusa 와 같은 조건, 운영자 포함)
     and (new.board_id <> 'semusa'
          or exists (select 1 from public.admins a where a.user_id = f.user_id)
          or exists (select 1 from public.profiles p join public.semusa_checks c on c.user_id = p.id
                      where p.id = f.user_id and p.role = '세무사' and c.status = 'verified'));
  return null;
end;
$$;
revoke all on function public.on_post_notify() from public, anon, authenticated;
drop trigger if exists posts_notify on public.posts;
create trigger posts_notify after insert on public.posts
  for each row when (new.tag is not null) execute function public.on_post_notify();

-- 3) 확인된 세무사 표시 ------------------------------------------------------------------
alter table public.profiles add column if not exists semusa_badge boolean not null default false;

-- profiles 는 본인이 모든 칸을 고칠 수 있으므로, 확인된 세무사가 아니면 켜도 꺼진 채로 둔다
create or replace function public.on_profile_badge()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.semusa_badge and not (new.role = '세무사' and exists (
       select 1 from public.semusa_checks c where c.user_id = new.id and c.status = 'verified')) then
    new.semusa_badge := false;
  end if;
  return new;
end;
$$;
revoke all on function public.on_profile_badge() from public, anon, authenticated;
drop trigger if exists profiles_badge on public.profiles;
create trigger profiles_badge before insert or update on public.profiles
  for each row execute function public.on_profile_badge();

-- 확인이 취소되거나 기록이 지워지면 표시도 끈다
create or replace function public.on_semusa_check_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.status <> 'verified' then
    update public.profiles set semusa_badge = false where id = old.user_id and semusa_badge;
  end if;
  return null;
end;
$$;
revoke all on function public.on_semusa_check_change() from public, anon, authenticated;
drop trigger if exists semusa_checks_badge on public.semusa_checks;
create trigger semusa_checks_badge after update or delete on public.semusa_checks
  for each row execute function public.on_semusa_check_change();

-- 4) 그림 -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.post_images (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  path text not null unique check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 10000),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists post_images_post on public.post_images (post_id, position);
alter table public.post_images enable row level security;
revoke all on public.post_images from anon, authenticated;
grant select, delete on public.post_images to authenticated;
grant insert (post_id, path, width, height, position) on public.post_images to authenticated;
grant update (position) on public.post_images to authenticated;
-- 글을 볼 수 있는 회원만(posts 읽기 규칙이 그대로 걸린다). 가려진 글의 그림은 글쓴이와 운영자만
drop policy if exists "post images read" on public.post_images;
create policy "post images read" on public.post_images for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id
                  and (p.hidden_at is null or p.author_id = auth.uid() or public.is_admin())));
-- 내 글에, 내 폴더의 그림만
drop policy if exists "post images insert own" on public.post_images;
create policy "post images insert own" on public.post_images for insert to authenticated
  with check (
    split_part(path, '/', 1) = auth.uid()::text
    and not public.is_write_banned()
    and exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid() and p.hidden_at is null)
  );
drop policy if exists "post images update own" on public.post_images;
create policy "post images update own" on public.post_images for update to authenticated
  using (not public.is_write_banned() and exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid() and p.hidden_at is null));
drop policy if exists "post images delete own" on public.post_images;
create policy "post images delete own" on public.post_images for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid() and p.hidden_at is null));

create or replace function public.on_post_image_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- 글 줄을 잠그고 세어 동시에 넣어도 4장을 넘지 않게 한다
    update public.posts set image_count = image_count + 1 where id = new.post_id;
    if (select count(*) from public.post_images i where i.post_id = new.post_id) > 4 then
      raise exception 'too many images' using errcode = 'P0001';
    end if;
  else
    update public.posts set image_count = greatest(image_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;
revoke all on function public.on_post_image_change() from public, anon, authenticated;
drop trigger if exists post_images_count on public.post_images;
create trigger post_images_count after insert or delete on public.post_images
  for each row execute function public.on_post_image_change();

-- 올릴 수 있는가: 내 폴더, 글쓰기 제한 아님, 하루 40장까지
create or replace function public.can_upload_post_image(p_name text)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select auth.uid() is not null
     and p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
     and split_part(p_name, '/', 1) = auth.uid()::text
     and not public.is_write_banned()
     and (select count(*) from storage.objects o
           where o.bucket_id = 'post-images' and o.name like auth.uid()::text || '/%' and o.created_at > now() - interval '1 day') < 40;
$$;
revoke all on function public.can_upload_post_image(text) from public, anon;
grant execute on function public.can_upload_post_image(text) to authenticated;

drop policy if exists "post image files insert" on storage.objects;
create policy "post image files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and public.can_upload_post_image(name));
-- 읽기: 내가 올린 것, 또는 볼 수 있는 글에 붙은 것(post_images 읽기 규칙이 그대로 걸린다)
drop policy if exists "post image files read" on storage.objects;
create policy "post image files read" on storage.objects for select to authenticated
  using (bucket_id = 'post-images' and (
    split_part(name, '/', 1) = auth.uid()::text
    or public.is_admin()
    or exists (select 1 from public.post_images i where i.path = name)
  ));
drop policy if exists "post image files delete" on storage.objects;
create policy "post image files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));

commit;
