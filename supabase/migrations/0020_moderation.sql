-- 세무인 커뮤니티: 신고 · 회원 차단 · 이용 제한 · 운영자
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(0019 다음. 다시 돌려도 결과는 같다).
-- 그다음 운영자 계정을 한 줄로 지정한다(맨 아래 안내).
--
-- 근거
--  - 「정보통신망 이용촉진 및 정보보호 등에 관한 법률」 제44조의2제2항: 삭제·임시조치를 하면 즉시 신청인과 정보게재자에게
--    알리고, 조치한 사실을 해당 게시판에 공시한다. → 가린 글은 자리를 남겨 "운영 정책에 따라 가려진 글입니다"로 보이고,
--    신고한 회원과 글쓴이에게 운영 알림(mod_notices)을 남긴다.
--  - 같은 조 제4항: 임시조치 기간은 30일 이내. → hidden_at 으로 가린 날을 남겨 운영자 화면에서 센다.
--  - 이용약관 제10조(삭제와 임시조치)·제11조(이용 제한: 경고, 글쓰기 제한).
--
-- 구조
--  - admins: 운영자 계정. 누구도 직접 읽거나 쓸 수 없고 is_admin() 으로만 확인한다.
--    (profiles 에 칸으로 두지 않는다: profiles 는 누구나 읽고 본인이 모든 칸을 고칠 수 있다.)
--  - 운영자 동작은 모두 admin_* 함수(security definer) 안에서 is_admin() 을 확인한다.
--  - 가리기: 원래 제목·본문은 mod_hidden 으로 옮기고(글쓴이·운영자만 읽음) 글에는 안내 문구만 남긴다.
--    그래서 목록·검색·API 어느 경로로도 가린 내용이 나가지 않는다.
--  - 기록(신고·차단·이용 제한·운영 알림)은 회원이 탈퇴하면 함께 지워진다(on delete cascade, 2026-12-21 결정).

-- 운영자 ----------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 이용 제한 ---------------------------------------------------------------------
create table if not exists public.member_sanctions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- warn: 경고(기록만) / write_ban: 글·댓글·추천 쓰기 제한
  kind text not null check (kind in ('warn', 'write_ban')),
  -- 글쓰기 제한이 끝나는 때. null 이면 기한 없음
  until timestamptz,
  reason text not null check (char_length(reason) between 1 and 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  lifted_at timestamptz
);
create index if not exists member_sanctions_user on public.member_sanctions (user_id, created_at desc);
alter table public.member_sanctions enable row level security;
revoke all on public.member_sanctions from anon, authenticated;
grant select on public.member_sanctions to authenticated;
drop policy if exists "sanctions read own or admin" on public.member_sanctions;
create policy "sanctions read own or admin" on public.member_sanctions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create or replace function public.is_write_banned()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.member_sanctions s
     where s.user_id = auth.uid() and s.kind = 'write_ban' and s.lifted_at is null
       and (s.until is null or s.until > now())
  );
$$;
revoke all on function public.is_write_banned() from public, anon;
grant execute on function public.is_write_banned() to authenticated;

-- 가리기 ------------------------------------------------------------------------
alter table public.posts add column if not exists hidden_at timestamptz;
alter table public.comments add column if not exists hidden_at timestamptz;
-- 로그아웃 상태도 가린 글인지 알 수 있게(0010 칸 단위 권한 목록에 더함)
grant select (hidden_at) on public.posts to anon;

create table if not exists public.mod_hidden (
  id bigint generated always as identity primary key,
  post_id bigint unique references public.posts (id) on delete cascade,
  comment_id bigint unique references public.comments (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text,
  body text not null,
  reason text not null check (char_length(reason) between 1 and 300),
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
alter table public.mod_hidden enable row level security;
revoke all on public.mod_hidden from anon, authenticated;
grant select on public.mod_hidden to authenticated;
drop policy if exists "hidden read author or admin" on public.mod_hidden;
create policy "hidden read author or admin" on public.mod_hidden for select to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- 가리거나 되살릴 때는 "(수정됨)" 표시를 붙이지 않는다(0008 함수에 한 줄 더함)
create or replace function public.on_post_update()
returns trigger
language plpgsql
as $$
begin
  if new.hidden_at is distinct from old.hidden_at then
    return new;
  end if;
  if new.title is distinct from old.title or new.body is distinct from old.body or new.tag is distinct from old.tag then
    new.edited_at := now();
  end if;
  if new.board_id <> 'qna' then new.tag := null; end if;
  return new;
end;
$$;

create or replace function public.on_comment_update()
returns trigger
language plpgsql
as $$
begin
  if old.deleted then
    raise exception 'comment already deleted';
  end if;
  if new.deleted then
    new.body := '삭제된 댓글입니다.';
    return new;
  end if;
  if new.hidden_at is distinct from old.hidden_at then
    return new;
  end if;
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

-- 운영 알림(받는 사람만 봄): 내 글이 가려짐·되살려짐·삭제됨, 내 신고 처리 결과, 이용 제한 ------------
create table if not exists public.mod_notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('hidden', 'restored', 'removed', 'report_done', 'report_dismissed', 'warn', 'write_ban', 'lifted')),
  post_id bigint references public.posts (id) on delete set null,
  -- 어느 글·댓글인지(지워져도 남게 글자로), 사유·기간
  subject text not null default '',
  detail text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists mod_notices_user on public.mod_notices (user_id, created_at desc);
alter table public.mod_notices enable row level security;
revoke all on public.mod_notices from anon, authenticated;
grant select on public.mod_notices to authenticated;
grant update (read_at) on public.mod_notices to authenticated;
drop policy if exists "mod notices read own" on public.mod_notices;
create policy "mod notices read own" on public.mod_notices for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "mod notices update own" on public.mod_notices;
create policy "mod notices update own" on public.mod_notices for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 신고 --------------------------------------------------------------------------
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- 댓글 신고도 그 댓글이 달린 글 번호를 함께 적는다
  post_id bigint not null references public.posts (id) on delete cascade,
  comment_id bigint references public.comments (id) on delete cascade,
  -- 이용약관 제8조 항목: privacy 개인정보·업무상 비밀 / rights 명예훼손·권리 침해 / abuse 욕설·음란·혐오 / ad 광고·홍보 / other 기타
  reason text not null check (reason in ('privacy', 'rights', 'abuse', 'ad', 'other')),
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
-- 한 사람이 같은 글·댓글을 한 번만
create unique index if not exists reports_once on public.reports (reporter_id, post_id, coalesce(comment_id, 0));
create index if not exists reports_open on public.reports (created_at desc) where status = 'open';
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (post_id, comment_id, reason, note) on public.reports to authenticated;
drop policy if exists "reports read own or admin" on public.reports;
create policy "reports read own or admin" on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());
-- 볼 수 있는 글·댓글만 신고한다(posts·comments 읽기 규칙이 그대로 적용된다). 내 글은 신고하지 않는다.
drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and (
      (comment_id is null and exists (select 1 from public.posts p where p.id = post_id and p.author_id <> auth.uid() and p.hidden_at is null))
      or exists (
        select 1 from public.comments c
         where c.id = comment_id and c.post_id = reports.post_id and c.author_id <> auth.uid()
           and c.hidden_at is null and not c.deleted
      )
    )
  );

-- 하루 30건까지(장난·도배 막기)
create or replace function public.on_report_insert()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if (select count(*) from public.reports r where r.reporter_id = new.reporter_id and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'too many reports' using errcode = 'P0001';
  end if;
  new.status := 'open';
  new.resolved_at := null;
  return new;
end;
$$;
revoke all on function public.on_report_insert() from public, anon, authenticated;
drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports
  for each row execute function public.on_report_insert();

-- 회원 차단(내 화면에서 그 회원의 글·댓글을 가리고 알림을 받지 않는다) -------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, delete on public.user_blocks to authenticated;
grant insert (blocked_id) on public.user_blocks to authenticated;
drop policy if exists "blocks read own" on public.user_blocks;
create policy "blocks read own" on public.user_blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists "blocks insert own" on public.user_blocks;
create policy "blocks insert own" on public.user_blocks for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists "blocks delete own" on public.user_blocks;
create policy "blocks delete own" on public.user_blocks for delete to authenticated using (blocker_id = auth.uid());

-- 댓글 알림: 받는 사람이 차단한 회원의 댓글이면 알림을 만들지 않는다(0007 함수에 조건을 더함)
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

  insert into public.notifications (user_id, actor_id, kind, post_id, comment_id)
  select distinct r, new.author_id, 'reply', new.post_id, new.id
    from unnest(array[new.reply_to_author, root_author]) as r
   where r is not null and r <> new.author_id
     and not exists (select 1 from public.user_blocks b where b.blocker_id = r and b.blocked_id = new.author_id);

  if post_author is not null and post_author <> new.author_id
     and post_author is distinct from new.reply_to_author
     and post_author is distinct from root_author
     and not exists (select 1 from public.user_blocks b where b.blocker_id = post_author and b.blocked_id = new.author_id) then
    insert into public.notifications (user_id, actor_id, kind, post_id, comment_id)
    values (post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;
  return null;
end;
$$;

-- 읽기·쓰기 규칙 고침 -------------------------------------------------------------
-- 운영자는 세무사 전용 글도 읽는다(신고 처리용). 나머지는 0015 그대로.
drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select
  using (
    (board_id <> 'semusa' or public.is_semusa() or public.is_admin())
    and (board_id <> 'jobs' or auth.uid() is not null)
  );

drop policy if exists "comments read" on public.comments;
create policy "comments read" on public.comments for select to authenticated
  using (exists (
    select 1 from public.posts p
     where p.id = post_id and (p.board_id <> 'semusa' or public.is_semusa() or public.is_admin())
  ));

-- 글쓰기 제한 중이면 글·댓글·추천을 새로 쓰거나 고칠 수 없다. 가려진 글·댓글은 글쓴이가 고칠 수 없다(지우기는 됨).
drop policy if exists "posts insert own" on public.posts;
create policy "posts insert own" on public.posts for insert to authenticated
  with check (auth.uid() = author_id and (board_id <> 'semusa' or public.is_semusa()) and not public.is_write_banned());

drop policy if exists "posts update own" on public.posts;
create policy "posts update own" on public.posts for update to authenticated
  using (auth.uid() = author_id and hidden_at is null and not public.is_write_banned())
  with check (auth.uid() = author_id);

drop policy if exists "comments insert own" on public.comments;
create policy "comments insert own" on public.comments for insert to authenticated
  with check (
    auth.uid() = author_id
    and not public.is_write_banned()
    and exists (select 1 from public.posts p where p.id = post_id and (p.board_id <> 'semusa' or public.is_semusa()))
  );

-- 댓글 고치기는 제한 중·가려진 댓글이면 안 되지만, 삭제 표시(deleted)는 본인이 언제든 할 수 있어야 해서 나눠 쓴다
drop policy if exists "comments update own" on public.comments;
create policy "comments update own" on public.comments for update to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id and (deleted or (hidden_at is null and not public.is_write_banned())));

drop policy if exists "likes insert own" on public.post_likes;
create policy "likes insert own" on public.post_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and not public.is_write_banned()
    and exists (select 1 from public.posts p where p.id = post_id and (p.board_id <> 'semusa' or public.is_semusa()))
  );

-- 운영자 함수 ---------------------------------------------------------------------
create or replace function public.admin_guard()
returns void
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.admin_guard() from public, anon, authenticated;

-- 열려 있는 신고를 처리됨으로 바꾸고 신고한 회원에게 알린다(안에서만 씀)
create or replace function public.mod_close_reports(p_post bigint, p_comment bigint, p_status text, p_subject text, p_detail text)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.mod_notices (user_id, kind, post_id, subject, detail)
  select r.reporter_id, case when p_status = 'done' then 'report_done' else 'report_dismissed' end, p_post, p_subject, p_detail
    from public.reports r
   where r.status = 'open' and r.post_id = p_post and r.comment_id is not distinct from p_comment;
  update public.reports r set status = p_status, resolved_at = now()
   where r.status = 'open' and r.post_id = p_post and r.comment_id is not distinct from p_comment;
end;
$$;
-- Supabase 는 새 함수의 실행 권한을 anon·authenticated 에게도 따로 주므로 public 과 함께 거둔다
revoke all on function public.mod_close_reports(bigint, bigint, text, text, text) from public, anon, authenticated;

-- 글·댓글 가리기(임시조치). p_comment 가 null 이면 글.
create or replace function public.admin_hide(p_post bigint, p_comment bigint, p_reason text)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_author uuid;
  v_title text;
  v_body text;
  v_subject text;
begin
  perform public.admin_guard();
  if coalesce(char_length(trim(p_reason)), 0) = 0 then raise exception 'reason required'; end if;
  if p_comment is null then
    select p.author_id, p.title, p.body into v_author, v_title, v_body
      from public.posts p where p.id = p_post and p.hidden_at is null for update;
    if not found then raise exception 'post not found or already hidden'; end if;
    insert into public.mod_hidden (post_id, author_id, title, body, reason) values (p_post, v_author, v_title, v_body, trim(p_reason));
    update public.posts set title = '운영 정책에 따라 가려진 글입니다', body = '운영 정책에 따라 가려진 글입니다.', hidden_at = now()
     where id = p_post;
    v_subject := v_title;
  else
    select c.author_id, c.body into v_author, v_body
      from public.comments c where c.id = p_comment and c.post_id = p_post and c.hidden_at is null and not c.deleted for update;
    if not found then raise exception 'comment not found or already hidden'; end if;
    insert into public.mod_hidden (comment_id, author_id, body, reason) values (p_comment, v_author, v_body, trim(p_reason));
    update public.comments set body = '운영 정책에 따라 가려진 댓글입니다.', hidden_at = now() where id = p_comment;
    v_subject := left(v_body, 60);
  end if;
  insert into public.mod_notices (user_id, kind, post_id, subject, detail) values (v_author, 'hidden', p_post, v_subject, trim(p_reason));
  perform public.mod_close_reports(p_post, p_comment, 'done', v_subject, '가림');
end;
$$;

-- 가린 글·댓글 되살리기
create or replace function public.admin_restore(p_post bigint, p_comment bigint)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  h public.mod_hidden%rowtype;
begin
  perform public.admin_guard();
  if p_comment is null then
    select * into h from public.mod_hidden m where m.post_id = p_post for update;
    if not found then raise exception 'not hidden'; end if;
    update public.posts set title = h.title, body = h.body, hidden_at = null where id = p_post;
  else
    select * into h from public.mod_hidden m where m.comment_id = p_comment for update;
    if not found then raise exception 'not hidden'; end if;
    update public.comments set body = h.body, hidden_at = null where id = p_comment;
  end if;
  delete from public.mod_hidden where id = h.id;
  insert into public.mod_notices (user_id, kind, post_id, subject, detail)
  values (h.author_id, 'restored', p_post, coalesce(h.title, left(h.body, 60)), '');
end;
$$;

-- 글·댓글 삭제. 답글이 달린 댓글은 자리("삭제된 댓글입니다.")를 남긴다.
create or replace function public.admin_delete(p_post bigint, p_comment bigint, p_reason text)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_author uuid;
  v_subject text;
begin
  perform public.admin_guard();
  if coalesce(char_length(trim(p_reason)), 0) = 0 then raise exception 'reason required'; end if;
  if p_comment is null then
    select p.author_id, coalesce(m.title, p.title) into v_author, v_subject
      from public.posts p left join public.mod_hidden m on m.post_id = p.id where p.id = p_post;
    if not found then raise exception 'post not found'; end if;
    perform public.mod_close_reports(p_post, null, 'done', v_subject, '삭제');
    insert into public.mod_notices (user_id, kind, subject, detail) values (v_author, 'removed', v_subject, trim(p_reason));
    delete from public.posts where id = p_post;
  else
    select c.author_id, left(coalesce(m.body, c.body), 60) into v_author, v_subject
      from public.comments c left join public.mod_hidden m on m.comment_id = c.id
     where c.id = p_comment and c.post_id = p_post and not c.deleted;
    if not found then raise exception 'comment not found'; end if;
    perform public.mod_close_reports(p_post, p_comment, 'done', v_subject, '삭제');
    insert into public.mod_notices (user_id, kind, post_id, subject, detail) values (v_author, 'removed', p_post, v_subject, trim(p_reason));
    if exists (select 1 from public.comments r where r.parent_id = p_comment) then
      delete from public.mod_hidden where comment_id = p_comment;
      update public.comments set deleted = true, hidden_at = null where id = p_comment;
    else
      delete from public.comments where id = p_comment;
    end if;
  end if;
end;
$$;

-- 신고를 "문제 없음"으로 닫기
create or replace function public.admin_dismiss_reports(p_post bigint, p_comment bigint)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_subject text;
begin
  perform public.admin_guard();
  if p_comment is null then
    select p.title into v_subject from public.posts p where p.id = p_post;
  else
    select left(c.body, 60) into v_subject from public.comments c where c.id = p_comment;
  end if;
  perform public.mod_close_reports(p_post, p_comment, 'dismissed', coalesce(v_subject, ''), '');
end;
$$;

-- 이용 제한 걸기: kind 'warn' 또는 'write_ban'. p_days 가 null 이면 기한 없음(경고는 기한 없음).
create or replace function public.admin_sanction(p_user uuid, p_kind text, p_days int, p_reason text)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_until timestamptz;
begin
  perform public.admin_guard();
  if p_kind not in ('warn', 'write_ban') then raise exception 'bad kind'; end if;
  if coalesce(char_length(trim(p_reason)), 0) = 0 then raise exception 'reason required'; end if;
  if p_kind = 'write_ban' and p_days is not null then
    if p_days < 1 or p_days > 3650 then raise exception 'bad days'; end if;
    v_until := now() + make_interval(days => p_days);
  end if;
  insert into public.member_sanctions (user_id, kind, until, reason, created_by)
  values (p_user, p_kind, v_until, trim(p_reason), auth.uid());
  insert into public.mod_notices (user_id, kind, subject, detail)
  values (
    p_user, p_kind, trim(p_reason),
    case when p_kind = 'warn' then '' when v_until is null then '기한 없음'
         else to_char(v_until at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') || '까지' end
  );
end;
$$;

-- 글쓰기 제한 풀기
create or replace function public.admin_lift(p_sanction bigint)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_user uuid;
begin
  perform public.admin_guard();
  update public.member_sanctions set lifted_at = now()
   where id = p_sanction and kind = 'write_ban' and lifted_at is null
  returning user_id into v_user;
  if v_user is null then raise exception 'sanction not found'; end if;
  insert into public.mod_notices (user_id, kind) values (v_user, 'lifted');
end;
$$;

-- 회원 목록(운영자 화면): 닉네임·가입일·글과 댓글 수·지금 걸린 제한. 이메일은 돌려주지 않는다.
create or replace function public.admin_members(p_query text default '', p_limit int default 50)
returns table (
  id uuid, nickname text, role text, created_at timestamptz,
  post_count bigint, comment_count bigint, warn_count bigint,
  ban_id bigint, ban_until timestamptz, ban_reason text
)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  perform public.admin_guard();
  return query
  select p.id, p.nickname, p.role, p.created_at,
         (select count(*) from public.posts x where x.author_id = p.id),
         (select count(*) from public.comments x where x.author_id = p.id and not x.deleted),
         (select count(*) from public.member_sanctions s where s.user_id = p.id and s.kind = 'warn'),
         b.id, b.until, b.reason
    from public.profiles p
    left join lateral (
      select s.id, s.until, s.reason from public.member_sanctions s
       where s.user_id = p.id and s.kind = 'write_ban' and s.lifted_at is null and (s.until is null or s.until > now())
       order by s.created_at desc limit 1
    ) b on true
   where coalesce(p_query, '') = '' or p.nickname ilike '%' || replace(replace(p_query, '%', '\%'), '_', '\_') || '%'
   order by (b.id is not null) desc, p.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke all on function public.admin_hide(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.admin_restore(bigint, bigint) from public, anon, authenticated;
revoke all on function public.admin_delete(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public.admin_dismiss_reports(bigint, bigint) from public, anon, authenticated;
revoke all on function public.admin_sanction(uuid, text, int, text) from public, anon, authenticated;
revoke all on function public.admin_lift(bigint) from public, anon, authenticated;
revoke all on function public.admin_members(text, int) from public, anon, authenticated;
grant execute on function public.admin_hide(bigint, bigint, text) to authenticated;
grant execute on function public.admin_restore(bigint, bigint) to authenticated;
grant execute on function public.admin_delete(bigint, bigint, text) to authenticated;
grant execute on function public.admin_dismiss_reports(bigint, bigint) to authenticated;
grant execute on function public.admin_sanction(uuid, text, int, text) to authenticated;
grant execute on function public.admin_lift(bigint) to authenticated;
grant execute on function public.admin_members(text, int) to authenticated;

-- 운영자 지정(위를 실행한 뒤 한 번): 운영자 계정의 닉네임으로 id 를 찾아 넣는다.
--   insert into public.admins (user_id) select id from public.profiles where nickname = '운영자 닉네임';
-- 닉네임이 겹치면 Authentication > Users 화면의 UID 를 직접 넣는다.
--   insert into public.admins (user_id) values ('00000000-0000-0000-0000-000000000000');
