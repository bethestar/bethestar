-- 세무인 연말정산 도우미: 로그인한 회원의 진행 상태를 계정에 저장한다(다른 기기에서 이어 쓰기).
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0001 다음).
--
-- 직원 이름은 저장하지 않는다. 이름 칸 자체가 없다(이름은 회원의 브라우저에만 있다).
-- 서버에는 직원마다 브라우저가 만든 무작위 번호(emp_id)와 체크 4칸, 순서, 2월 급여일만 둔다.
-- emp_id 는 영문 소문자·숫자만 받는다(한글 이름 같은 글자를 넣을 수 없게).
-- 본인만 읽고 쓴다(즐겨찾기 0004·조문 메모 0016 과 같다). 회원 탈퇴 때 profiles cascade 로 함께 지워진다.

create table if not exists public.yearend_staff (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- 귀속 연도
  year smallint not null check (year between 2024 and 2100),
  emp_id text not null check (emp_id ~ '^[a-z0-9]{1,16}$'),
  -- 표에서의 순서(0부터)
  pos integer not null default 0 check (pos between 0 and 9999),
  list boolean not null default false,
  consent boolean not null default false,
  form boolean not null default false,
  docs boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, year, emp_id)
);

create table if not exists public.yearend_boards (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  year smallint not null check (year between 2024 and 2100),
  -- 2월 급여일(회원이 넣은 날짜)
  payday date,
  updated_at timestamptz not null default now(),
  primary key (user_id, year)
);

alter table public.yearend_staff enable row level security;
alter table public.yearend_boards enable row level security;

drop policy if exists "yearend_staff read own" on public.yearend_staff;
create policy "yearend_staff read own" on public.yearend_staff for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "yearend_staff insert own" on public.yearend_staff;
create policy "yearend_staff insert own" on public.yearend_staff for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "yearend_staff update own" on public.yearend_staff;
create policy "yearend_staff update own" on public.yearend_staff for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "yearend_staff delete own" on public.yearend_staff;
create policy "yearend_staff delete own" on public.yearend_staff for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "yearend_boards read own" on public.yearend_boards;
create policy "yearend_boards read own" on public.yearend_boards for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "yearend_boards insert own" on public.yearend_boards;
create policy "yearend_boards insert own" on public.yearend_boards for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "yearend_boards update own" on public.yearend_boards;
create policy "yearend_boards update own" on public.yearend_boards for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "yearend_boards delete own" on public.yearend_boards;
create policy "yearend_boards delete own" on public.yearend_boards for delete to authenticated
  using (auth.uid() = user_id);
