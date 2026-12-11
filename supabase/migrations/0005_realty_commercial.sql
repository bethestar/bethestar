-- 세무인 부동산 정보: 국세청 상업용건물·오피스텔 기준시가.
-- 국세청은 이 기준시가를 API 없이 공공데이터포털 파일(XLSX, 연 1회)로만 낸다.
-- 파일을 scripts/import-nts-commercial.mjs 로 이 표에 넣고, 사이트는 읽기만 한다.
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만).
--
-- 2026년 파일은 호 단위 2,490,451줄이다. 호마다 한 줄씩 넣으면 DB 용량이 커서,
-- 건물(필지·연도·상가건물번호) 한 줄에 호 목록을 units(jsonb)로 묶어 둔다.

create table if not exists public.realty_commercial_prices (
  -- 필지고유번호 19자리(법정동코드 10 + 특수지 1 + 본번 4 + 부번 4)
  pnu text not null check (pnu ~ '^[0-9]{19}$'),
  -- 고시 기준연도 (고시일자의 연도)
  year int not null,
  notice_date date,
  -- 파일의 상가건물번호
  building_no text not null default '',
  -- 파일의 상가건물블록주소(건물 이름)
  name text not null default '',
  -- 호 목록: [동, 층, 호, 고시가격(원/㎡), 전용면적(㎡), 공유면적(㎡), 종류(상가·오피스텔)] 의 배열
  units jsonb not null default '[]'::jsonb,
  primary key (pnu, year, building_no)
);

alter table public.realty_commercial_prices enable row level security;

-- 공개 자료라 누구나 읽는다. 쓰기는 서버 전용 키(가져오기 스크립트)만.
drop policy if exists "commercial prices read" on public.realty_commercial_prices;
create policy "commercial prices read" on public.realty_commercial_prices for select to anon, authenticated using (true);
