-- 세무인 홍보 유입 경로(UTM) 세기
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(0020 다음. 다시 돌려도 결과는 같다).
--
-- 왜 직접 세나
--  - Vercel Web Analytics Hobby 요금제에는 UTM 보고와 사용자 정의 이벤트가 없다
--    (vercel.com/docs/analytics/limits-and-pricing, 2026-12-21 확인). 그래서 홍보 주소 꼬리표를 여기서 센다.
--
-- 무엇을 남기나
--  - visit_sources: 꼬리표(utm_source·utm_medium·utm_campaign)가 붙은 주소로 들어온 방문 1건씩.
--    출처·매체·캠페인·처음 본 화면 경로·시각만 남긴다. 회원 id·IP·브라우저 정보는 남기지 않는다.
--  - signup_sources: 꼬리표 주소로 들어와 가입한 회원의 첫 유입 경로(회원 1명당 1건).
--    가입한 지 24시간 안인 회원만, 처음 한 번만 남긴다(기존 회원이 나중에 꼬리표 주소로 와도 바뀌지 않음).
--    profiles 는 누구나 읽을 수 있어 칸을 따로 두지 않는다. 회원 탈퇴 시 함께 지워진다.
--  - 두 표 모두 누구도 직접 읽거나 쓸 수 없고, 아래 함수로만 쓰고 운영자만 합계를 본다.
--  - 방문 기록은 400일이 지나면 운영자 통계 함수를 부를 때 지운다.

create table if not exists public.visit_sources (
  id bigint generated always as identity primary key,
  source text not null check (source ~ '^[a-z0-9._-]{1,40}$'),
  medium text check (medium is null or medium ~ '^[a-z0-9._-]{1,40}$'),
  campaign text check (campaign is null or campaign ~ '^[a-z0-9._-]{1,40}$'),
  landing_path text check (landing_path is null or char_length(landing_path) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists visit_sources_created on public.visit_sources (created_at desc);
alter table public.visit_sources enable row level security;
revoke all on public.visit_sources from anon, authenticated;

create table if not exists public.signup_sources (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  source text not null check (source ~ '^[a-z0-9._-]{1,40}$'),
  medium text check (medium is null or medium ~ '^[a-z0-9._-]{1,40}$'),
  campaign text check (campaign is null or campaign ~ '^[a-z0-9._-]{1,40}$'),
  created_at timestamptz not null default now()
);
create index if not exists signup_sources_created on public.signup_sources (created_at desc);
alter table public.signup_sources enable row level security;
revoke all on public.signup_sources from anon, authenticated;

-- 꼬리표 값 다듬기: 소문자, 허용 글자만, 40자. 맞지 않으면 null
create or replace function public.clean_utm(v text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when v is null then null
    when lower(btrim(v)) ~ '^[a-z0-9._-]{1,40}$' then lower(btrim(v))
    else null
  end;
$$;

-- 방문 1건 남기기(로그인 안 해도 됨)
create or replace function public.log_visit_source(p_source text, p_medium text, p_campaign text, p_path text)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  s text := public.clean_utm(p_source);
begin
  if s is null then return; end if;
  insert into public.visit_sources (source, medium, campaign, landing_path)
  values (
    s,
    public.clean_utm(p_medium),
    public.clean_utm(p_campaign),
    case when p_path ~ '^/[A-Za-z0-9/_.~%-]{0,199}$' then p_path else null end
  );
end;
$$;
revoke all on function public.log_visit_source(text, text, text, text) from public;
grant execute on function public.log_visit_source(text, text, text, text) to anon, authenticated;

-- 가입 경로 남기기: 로그인한 본인, 가입 24시간 안, 처음 한 번만
create or replace function public.set_my_signup_source(p_source text, p_medium text, p_campaign text)
returns boolean
language plpgsql
security definer set search_path = ''
as $$
declare
  s text := public.clean_utm(p_source);
  joined timestamptz;
begin
  if auth.uid() is null or s is null then return false; end if;
  select u.created_at into joined from auth.users u where u.id = auth.uid();
  if joined is null or joined < now() - interval '24 hours' then return false; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid()) then return false; end if;
  insert into public.signup_sources (user_id, source, medium, campaign)
  values (auth.uid(), s, public.clean_utm(p_medium), public.clean_utm(p_campaign))
  on conflict (user_id) do nothing;
  return found;
end;
$$;
revoke all on function public.set_my_signup_source(text, text, text) from public;
grant execute on function public.set_my_signup_source(text, text, text) to authenticated;

-- 운영자 통계: 최근 p_days 일 동안 출처·매체·캠페인별 방문 수와 가입 수
create or replace function public.admin_source_stats(p_days int)
returns table (source text, medium text, campaign text, visits bigint, signups bigint)
language plpgsql
security definer set search_path = ''
as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 400)));
begin
  if not public.is_admin() then
    raise exception 'not admin' using errcode = '42501';
  end if;
  delete from public.visit_sources where created_at < now() - interval '400 days';
  return query
    with v as (
      select x.source, coalesce(x.medium, '') as medium, coalesce(x.campaign, '') as campaign, count(*) as n
        from public.visit_sources x where x.created_at >= since
       group by 1, 2, 3
    ), g as (
      select y.source, coalesce(y.medium, '') as medium, coalesce(y.campaign, '') as campaign, count(*) as n
        from public.signup_sources y where y.created_at >= since
       group by 1, 2, 3
    )
    select coalesce(v.source, g.source), coalesce(v.medium, g.medium), coalesce(v.campaign, g.campaign),
           coalesce(v.n, 0)::bigint, coalesce(g.n, 0)::bigint
      from v full join g on v.source = g.source and v.medium = g.medium and v.campaign = g.campaign
     order by 5 desc, 4 desc, 1;
end;
$$;
revoke all on function public.admin_source_stats(int) from public;
grant execute on function public.admin_source_stats(int) to authenticated;
