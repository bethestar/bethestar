-- 세무인 오픈 전 손질(2026-12-22): 세무사 확인제, 글·댓글 쓰기 횟수 제한
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0021 다음). 여러 번 돌려도 같은 결과가 되게 썼다.
--
-- 1) 세무사 전용 게시판(0010)은 지금까지 내 정보의 "하시는 일"이 '세무사'이기만 하면 열렸다.
--    하시는 일은 회원이 스스로 바꿀 수 있어 누구나 들어올 수 있었다.
--    이제는 하시는 일이 '세무사'이고 운영자가 확인한 회원만 연다(is_semusa() 안만 바꾼다 — 0010 주석대로).
--    - 회원은 성명·사무소명(·사무소 전화)을 적어 확인을 요청한다(request_semusa_check).
--    - 운영자는 한국세무사회 '세무사 찾기' 등에서 대조한 뒤 확인·반려한다(admin_semusa_decide).
--    - 확인·반려가 끝나면 성명·전화는 바로 지운다(사무소명만 운영자 화면 표시용으로 남김). 처리방침 반영.
--    - 하시는 일을 세무사에서 다른 것으로 바꾸면 확인 기록을 지운다(다시 세무사로 바꾸면 다시 요청).
--    - 운영자 본인은 0020 규칙대로 운영자라서 읽을 수 있고, 글을 쓰려면 자기 계정도 확인 처리한다.
-- 2) 글·댓글 쓰기 횟수 제한(도배 막기). 운영자는 제외.
--    글: 10분에 3개, 하루(24시간)에 20개까지. 댓글·답글: 1분에 5개, 하루에 100개까지.

-- 1) 세무사 확인 --------------------------------------------------------------
create table if not exists public.semusa_checks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- 확인에 쓰는 값. 확인·반려 뒤 real_name·phone 은 빈 칸으로 지운다.
  real_name text not null default '' check (char_length(real_name) <= 30),
  office text not null default '' check (char_length(office) <= 60),
  phone text not null default '' check (char_length(phone) <= 20),
  status text not null default 'requested' check (status in ('requested', 'verified', 'rejected')),
  reject_reason text not null default '' check (char_length(reject_reason) <= 200),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null
);
alter table public.semusa_checks enable row level security;
revoke all on public.semusa_checks from anon, authenticated;
-- 본인은 자기 상태만 읽는다(쓰기는 아래 함수로만)
grant select (user_id, status, reject_reason, requested_at, decided_at) on public.semusa_checks to authenticated;
drop policy if exists "semusa checks read own" on public.semusa_checks;
create policy "semusa checks read own" on public.semusa_checks for select to authenticated
  using (user_id = auth.uid());

-- 지금 사용자가 확인된 세무사인가(0010 의 같은 이름 함수를 바꾼다. 이 함수를 쓰는 규칙은 그대로)
create or replace function public.is_semusa()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
      join public.semusa_checks c on c.user_id = p.id
     where p.id = auth.uid() and p.role = '세무사' and c.status = 'verified'
  );
$$;
revoke all on function public.is_semusa() from public;
grant execute on function public.is_semusa() to anon, authenticated;

-- 내 세무사 확인 상태: 'not_semusa'(하시는 일이 세무사 아님) / 'none'(요청 전) / 'requested' / 'verified' / 'rejected'
create or replace function public.my_semusa_status()
returns text
language sql
stable
security definer set search_path = ''
as $$
  select case
    when auth.uid() is null then 'not_semusa'
    when not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = '세무사') then 'not_semusa'
    else coalesce((select c.status from public.semusa_checks c where c.user_id = auth.uid()), 'none')
  end;
$$;
revoke all on function public.my_semusa_status() from public, anon;
grant execute on function public.my_semusa_status() to authenticated;

-- 확인 요청(다시 요청하면 덮어쓴다. 이미 확인된 회원은 그대로)
create or replace function public.request_semusa_check(p_name text, p_office text, p_phone text)
returns text
language plpgsql
security definer set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_office text := trim(coalesce(p_office, ''));
  v_phone text := trim(coalesce(p_phone, ''));
begin
  if auth.uid() is null then raise exception 'login required' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = '세무사') then
    raise exception 'not semusa role' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 30 or char_length(v_office) not between 2 and 60 or char_length(v_phone) > 20 then
    raise exception 'bad input' using errcode = '22023';
  end if;
  if exists (select 1 from public.semusa_checks c where c.user_id = auth.uid() and c.status = 'verified') then
    return 'verified';
  end if;
  insert into public.semusa_checks (user_id, real_name, office, phone, status, reject_reason, requested_at, decided_at, decided_by)
  values (auth.uid(), v_name, v_office, v_phone, 'requested', '', now(), null, null)
  on conflict (user_id) do update
    set real_name = excluded.real_name, office = excluded.office, phone = excluded.phone,
        status = 'requested', reject_reason = '', requested_at = now(), decided_at = null, decided_by = null;
  return 'requested';
end;
$$;
revoke all on function public.request_semusa_check(text, text, text) from public, anon;
grant execute on function public.request_semusa_check(text, text, text) to authenticated;

-- 하시는 일을 세무사에서 다른 것으로 바꾸면 확인 기록을 지운다
create or replace function public.on_profile_role_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if old.role = '세무사' and new.role is distinct from '세무사' then
    delete from public.semusa_checks where user_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.on_profile_role_change() from public, anon, authenticated;
drop trigger if exists profiles_role_change on public.profiles;
create trigger profiles_role_change after update of role on public.profiles
  for each row execute function public.on_profile_role_change();

-- 운영 알림 종류에 세무사 확인 결과를 더한다(0020 mod_notices)
alter table public.mod_notices drop constraint if exists mod_notices_kind_check;
alter table public.mod_notices add constraint mod_notices_kind_check
  check (kind in ('hidden', 'restored', 'removed', 'report_done', 'report_dismissed', 'warn', 'write_ban', 'lifted', 'semusa_ok', 'semusa_no'));

-- 운영자: 확인 요청 목록(기다리는 것 먼저, 그다음 최근 처리)
create or replace function public.admin_semusa_checks(p_limit int default 50)
returns table (
  user_id uuid, nickname text, role text, real_name text, office text, phone text,
  status text, reject_reason text, requested_at timestamptz, decided_at timestamptz
)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  perform public.admin_guard();
  return query
  select c.user_id, p.nickname, p.role, c.real_name, c.office, c.phone, c.status, c.reject_reason, c.requested_at, c.decided_at
    from public.semusa_checks c
    join public.profiles p on p.id = c.user_id
   order by (c.status = 'requested') desc, coalesce(c.decided_at, c.requested_at) desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- 운영자: 확인(p_ok true) 또는 반려(false, 사유 필수). 운영자 본인 계정도 이 함수로 확인할 수 있다.
-- 요청이 없는 회원도 확인할 수 있다(하시는 일이 세무사여야 함).
create or replace function public.admin_semusa_decide(p_user uuid, p_ok boolean, p_reason text)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
begin
  perform public.admin_guard();
  if not exists (select 1 from public.profiles p where p.id = p_user and p.role = '세무사') then
    raise exception 'not semusa role';
  end if;
  if not p_ok and char_length(v_reason) not between 1 and 200 then raise exception 'reason required'; end if;
  insert into public.semusa_checks (user_id, status, reject_reason, decided_at, decided_by)
  values (p_user, case when p_ok then 'verified' else 'rejected' end, case when p_ok then '' else v_reason end, now(), auth.uid())
  on conflict (user_id) do update
    set status = excluded.status, reject_reason = excluded.reject_reason,
        decided_at = now(), decided_by = auth.uid(),
        -- 확인이 끝나면 성명·전화는 남기지 않는다
        real_name = '', phone = '';
  insert into public.mod_notices (user_id, kind, subject, detail)
  values (p_user, case when p_ok then 'semusa_ok' else 'semusa_no' end, '', case when p_ok then '' else v_reason end);
end;
$$;

revoke all on function public.admin_semusa_checks(int) from public, anon, authenticated;
revoke all on function public.admin_semusa_decide(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_semusa_checks(int) to authenticated;
grant execute on function public.admin_semusa_decide(uuid, boolean, text) to authenticated;

-- 2) 글·댓글 쓰기 횟수 제한 ------------------------------------------------------
create or replace function public.on_post_insert_rate()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if public.is_admin() then return new; end if;
  if (select count(*) from public.posts p where p.author_id = new.author_id and p.created_at > now() - interval '10 minutes') >= 3
     or (select count(*) from public.posts p where p.author_id = new.author_id and p.created_at > now() - interval '1 day') >= 20 then
    raise exception 'write rate limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.on_post_insert_rate() from public, anon, authenticated;
drop trigger if exists posts_rate_limit on public.posts;
create trigger posts_rate_limit before insert on public.posts
  for each row execute function public.on_post_insert_rate();

create or replace function public.on_comment_insert_rate()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if public.is_admin() then return new; end if;
  if (select count(*) from public.comments c where c.author_id = new.author_id and c.created_at > now() - interval '1 minute') >= 5
     or (select count(*) from public.comments c where c.author_id = new.author_id and c.created_at > now() - interval '1 day') >= 100 then
    raise exception 'write rate limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.on_comment_insert_rate() from public, anon, authenticated;
drop trigger if exists comments_rate_limit on public.comments;
create trigger comments_rate_limit before insert on public.comments
  for each row execute function public.on_comment_insert_rate();

create index if not exists posts_author_created on public.posts (author_id, created_at desc);
create index if not exists comments_author_created on public.comments (author_id, created_at desc);

-- 3) 운영자가 가린 글(0020 hidden_at)은 세무사 전용 회색 목록에서도 뺀다(다른 목록은 화면 코드에서 뺌) ---
create or replace function public.semusa_titles(lim int default 50)
returns table (id bigint, title text, comment_count int, like_count int, created_at timestamptz)
language sql
stable
security definer set search_path = ''
as $$
  select p.id, p.title, p.comment_count, p.like_count, p.created_at
    from public.posts p
   where p.board_id = 'semusa' and p.hidden_at is null
   order by p.created_at desc
   limit least(greatest(coalesce(lim, 50), 1), 100);
$$;
revoke all on function public.semusa_titles(int) from public;
grant execute on function public.semusa_titles(int) to anon, authenticated;
