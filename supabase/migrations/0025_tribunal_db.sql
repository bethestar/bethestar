-- 세무인: 최근 조세심판원 결정문 보관 (통합검색 속도, 법제처가 멈췄을 때 대비)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0024 다음).
-- 자료: 국가법령정보 공동활용 조세심판원 재결례(data.go.kr 15140320·15140321, 공공누리 제1유형 출처표시).
-- 매일 새벽 /api/cron/tribunal-db 가 서버 전용 secret key 로 채운다. 회원·글 표와 이어진 곳이 없어 이 표만 지워도 된다:
--   drop table public.tt_decisions, public.tt_state;  drop function public.tt_search, public.tt_status, public.tt_known, public.tt_trim;
-- 색인(pg_trgm)은 두지 않는다: 용량이 두 배가 되고, 두 글자 낱말·흔한 낱말에서는 빨라지지 않았다(2026-12-24 결정문 표본 실측).

begin;

create table if not exists public.tt_decisions (
  id bigint primary key,
  name text not null,
  claim_no text not null default '',
  decided_at date not null,
  kind text not null default '',
  -- 검색용 글: 사건명·청구번호·재결요지·주문·청구취지·이유·관련법령·참조결정에서 빈칸을 모두 뺀 것
  body text compression lz4 not null
);
create index if not exists tt_decisions_decided on public.tt_decisions (decided_at desc, id desc);
-- 오래된 결정을 뺀 자리를 바로 다시 쓰게 자주 청소한다(표가 불어나지 않게).
alter table public.tt_decisions set (
  autovacuum_vacuum_scale_factor = 0.02, toast.autovacuum_vacuum_scale_factor = 0.02
);

create table if not exists public.tt_state (
  id int primary key default 1 check (id = 1),
  since date,            -- 이 날짜부터의 결정은 빠짐없이 들어 있다
  updated_at timestamptz,
  alerted_at timestamptz -- 용량 알림 메일을 마지막으로 보낸 때
);
insert into public.tt_state (id) values (1) on conflict do nothing;

-- 공개 키로는 읽거나 쓸 수 없다(정책 없음 = 모두 거절). 서버 secret key 만 쓴다.
alter table public.tt_decisions enable row level security;
alter table public.tt_state enable row level security;
revoke all on public.tt_decisions, public.tt_state from anon, authenticated;

-- 낱말(빈칸 뺀 것)이 모두 든 결정, 최신순. 목록은 화면이 보일 수 있는 4,000건까지, total 은 전체 건수.
create or replace function public.tt_search(terms text[])
returns jsonb language sql stable set search_path = '' as $$
  with hit as (
    select d.id, d.name, d.claim_no, d.decided_at, d.kind
      from public.tt_decisions d
     where not exists (select 1 from unnest(terms) w where strpos(d.body, w) = 0)
     order by d.decided_at desc, d.id desc
  )
  select jsonb_build_object(
    'since', (select s.since from public.tt_state s),
    'total', (select count(*) from hit),
    'items', coalesce((select jsonb_agg(to_jsonb(h)) from (select * from hit limit 4000) h), '[]'::jsonb)
  );
$$;

-- 주어진 번호 가운데 이미 있는 것
create or replace function public.tt_known(ids bigint[])
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(d.id), '[]'::jsonb) from public.tt_decisions d where d.id = any (ids);
$$;

create or replace function public.tt_status()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'count', (select count(*) from public.tt_decisions),
    'oldest', (select min(decided_at) from public.tt_decisions),
    'since', s.since,
    'alerted_at', s.alerted_at,
    'live_bytes', (select coalesce(sum(pg_catalog.pg_column_size(d.body) + pg_catalog.pg_column_size(d.name) + 100), 0) from public.tt_decisions d),
    'table_bytes', pg_catalog.pg_total_relation_size('public.tt_decisions'),
    'db_bytes', pg_catalog.pg_database_size(pg_catalog.current_database())
  ) from public.tt_state s;
$$;

-- 가장 오래된 결정 n건을 빼고 그 번호를 돌려준다. 남은 자료의 빠짐없는 첫 날짜도 맞춘다.
create or replace function public.tt_trim(n int)
returns jsonb language plpgsql set search_path = '' as $$
declare
  gone jsonb;
  last_day date;
begin
  with del as (
    delete from public.tt_decisions d
     where d.id in (select o.id from public.tt_decisions o order by o.decided_at, o.id limit greatest(n, 0))
    returning d.id, d.decided_at
  )
  select coalesce(jsonb_agg(del.id), '[]'::jsonb), max(del.decided_at) into gone, last_day from del;
  if last_day is not null then
    update public.tt_state s set since = greatest(s.since, last_day + 1) where s.since is not null;
  end if;
  return gone;
end;
$$;

revoke execute on function public.tt_search(text[]), public.tt_known(bigint[]), public.tt_status(), public.tt_trim(int) from public, anon, authenticated;
grant execute on function public.tt_search(text[]), public.tt_known(bigint[]), public.tt_status(), public.tt_trim(int) to service_role;
grant select, insert, update, delete on public.tt_decisions, public.tt_state to service_role;

commit;
