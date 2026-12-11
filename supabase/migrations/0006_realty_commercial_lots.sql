-- 세무인 부동산 정보: 국세청 상업용건물·오피스텔 기준시가 (2005년~, 전 연도).
-- 0005(realty_commercial_prices, 연도·건물마다 한 줄)는 연도를 다 넣으면 무료 요금제 DB 한도(500MB)에 닿는다.
-- 그래서 필지(PNU)마다 한 줄에 전 연도 호별 가격을 묶어 gzip 으로 줄여 둔다.
-- data = gzip(JSON) : { v:1, u:[[동,층,호],…], y:{ "2026":{ d:고시일자, n:[건물명…], b:[호별 건물명 번호]?, p:[㎡당 가격…], a:[전용면적…], s:[공유면적…] } } }
--   p·a·s 는 u 와 같은 순서이고, 그해 고시되지 않은 호는 null 이다.
-- scripts/import-nts-commercial.mjs 로 넣고, 사이트(src/lib/realty/commercial.ts)는 읽기만 한다.
-- Supabase 대시보드 > SQL Editor 에 붙여 넣고 Run 한다(한 번만).

create table if not exists public.realty_commercial_lots (
  -- 필지고유번호 19자리(법정동코드 10 + 특수지 1 + 본번 4 + 부번 4)
  pnu text primary key check (pnu ~ '^[0-9]{19}$'),
  -- 들어 있는 고시 기준연도
  years int[] not null default '{}',
  data bytea not null,
  updated_at timestamptz not null default now()
);

alter table public.realty_commercial_lots enable row level security;

-- 공개 자료라 누구나 읽는다. 쓰기는 서버 전용 키(가져오기 스크립트)만.
drop policy if exists "commercial lots read" on public.realty_commercial_lots;
create policy "commercial lots read" on public.realty_commercial_lots for select to anon, authenticated using (true);

-- 새 표로 사이트가 바뀐 것을 확인한 뒤에만 옛 표를 지운다(따로 실행):
-- drop table if exists public.realty_commercial_prices;
