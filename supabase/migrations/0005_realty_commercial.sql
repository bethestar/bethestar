-- 세무인 부동산 정보: 국세청 상업용건물·오피스텔 기준시가.
-- 국세청은 이 기준시가를 API 없이 공공데이터포털 파일(XLSX, 연 1회)로만 낸다.
-- 파일을 scripts/import-nts-commercial.mjs 로 이 표에 넣고, 사이트는 읽기만 한다.
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만).

create table if not exists public.realty_commercial_prices (
  id bigint generated always as identity primary key,
  -- 필지고유번호 19자리(법정동코드 10 + 특수지 1 + 본번 4 + 부번 4)
  pnu text not null check (pnu ~ '^[0-9]{19}$'),
  -- 고시 기준연도 (고시일자의 연도)
  year int not null,
  notice_date date,
  building_no text not null default '',
  block text not null default '',
  dong text not null default '',
  floor text not null default '',
  ho text not null default '',
  -- 고시가격(원/㎡)
  price_per_m2 bigint,
  private_area numeric,
  shared_area numeric,
  unique (pnu, year, building_no, block, dong, floor, ho)
);
create index if not exists realty_commercial_pnu on public.realty_commercial_prices (pnu, year desc);

alter table public.realty_commercial_prices enable row level security;

-- 공개 자료라 누구나 읽는다. 쓰기는 서버 전용 키(가져오기 스크립트)만.
drop policy if exists "commercial prices read" on public.realty_commercial_prices;
create policy "commercial prices read" on public.realty_commercial_prices for select to anon, authenticated using (true);
