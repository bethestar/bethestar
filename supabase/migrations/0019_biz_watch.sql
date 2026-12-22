-- 세무인: 거래처 지켜보기 (사업자 상태 일괄조회 /biz-status)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0018 다음).
-- 회원이 고른 거래처 사업자등록번호와 마지막으로 확인한 국세청 상태를 남긴다. 회원 본인만 읽고 고칠 수 있다.
-- 매일 아침 다시 조회하는 작업(/api/cron/biz-watch)은 서버 전용 secret key 로 읽고 고친다(RLS 우회).
-- 상태·과세유형·폐업일이 바뀌면 changed_at·change_note 를 적고 unseen = true 로 둔다 → 상단 종 알림 숫자.
-- 메일은 보내지 않는다. 탈퇴하면 profiles 삭제와 함께 지워진다.

create table if not exists public.biz_watch (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  b_no text not null check (b_no ~ '^[0-9]{10}$'),
  -- 거래처를 알아보기 위한 메모(선택)
  memo text not null default '' check (char_length(memo) <= 30),
  -- 마지막으로 확인한 국세청 값: 01 계속, 02 휴업, 03 폐업, 빈 값 미등록
  stt_cd text not null default '' check (char_length(stt_cd) <= 2),
  tax_type_cd text not null default '' check (char_length(tax_type_cd) <= 2),
  tax_type text not null default '' check (char_length(tax_type) <= 60),
  end_dt text not null default '' check (char_length(end_dt) <= 10),
  checked_at timestamptz not null default now(),
  -- 마지막으로 바뀐 때와 무엇이 바뀌었는지(예: "계속 → 폐업")
  changed_at timestamptz,
  change_note text not null default '' check (char_length(change_note) <= 120),
  -- 바뀐 뒤 회원이 아직 목록을 열어 보지 않았으면 true
  unseen boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, b_no)
);
create index if not exists biz_watch_user_unseen on public.biz_watch (user_id) where unseen;

-- 회원 한 명당 300곳까지
create or replace function public.biz_watch_limit()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if (select count(*) from public.biz_watch w where w.user_id = new.user_id) >= 300 then
    raise exception 'biz_watch limit 300' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists biz_watch_limit on public.biz_watch;
create trigger biz_watch_limit before insert on public.biz_watch
  for each row execute function public.biz_watch_limit();

alter table public.biz_watch enable row level security;

drop policy if exists "biz_watch own select" on public.biz_watch;
create policy "biz_watch own select" on public.biz_watch
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "biz_watch own insert" on public.biz_watch;
create policy "biz_watch own insert" on public.biz_watch
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "biz_watch own update" on public.biz_watch;
create policy "biz_watch own update" on public.biz_watch
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "biz_watch own delete" on public.biz_watch;
create policy "biz_watch own delete" on public.biz_watch
  for delete to authenticated using (user_id = (select auth.uid()));
