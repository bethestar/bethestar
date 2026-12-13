-- 세무인: 월 마감 도우미 기한 알림 메일 구독
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0008 다음).
-- 회원 한 명당 한 줄. 회원 본인만 읽고 고칠 수 있다. 매일 발송 작업은 서버 전용 secret key 로 읽는다(RLS 우회).
-- 수신 거부 링크는 unsub_token 으로 찾아 줄을 지운다(로그인 없이). 탈퇴하면 profiles 삭제와 함께 지워진다.

create table if not exists public.close_alert_subs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- 알림 받을 이메일(카카오 가입 회원은 계정에 이메일이 없어 따로 받는다)
  email text not null check (char_length(email) between 3 and 254 and email like '%_@_%'),
  -- 받을 항목 대상: employer(직원·원천징수) / corp(법인) / individual(개인사업자). 빈 배열이면 전체
  who text[] not null default '{}' check (who <@ array['employer', 'corp', 'individual']::text[]),
  -- 기한 며칠 전에 받을지
  days_before smallint not null default 3 check (days_before in (1, 3, 7)),
  -- 수신 동의 시각(개인정보 보호법 제15조제1항제1호 동의 기록)
  consent_at timestamptz not null default now(),
  unsub_token uuid not null default gen_random_uuid() unique,
  -- 같은 날 두 번 보내지 않도록 마지막 발송일(한국 날짜)
  last_sent_on date,
  created_at timestamptz not null default now()
);

alter table public.close_alert_subs enable row level security;

drop policy if exists "close_alert_subs own select" on public.close_alert_subs;
create policy "close_alert_subs own select" on public.close_alert_subs
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "close_alert_subs own insert" on public.close_alert_subs;
create policy "close_alert_subs own insert" on public.close_alert_subs
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "close_alert_subs own update" on public.close_alert_subs;
create policy "close_alert_subs own update" on public.close_alert_subs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "close_alert_subs own delete" on public.close_alert_subs;
create policy "close_alert_subs own delete" on public.close_alert_subs
  for delete to authenticated using (user_id = (select auth.uid()));
