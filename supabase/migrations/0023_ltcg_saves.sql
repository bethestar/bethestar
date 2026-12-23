-- 양도소득세 계산 저장(/calculator/capital-gains/saved). 이름·주소 칸은 없고, 본인만 읽고 쓴다.
-- 화면: src/lib/ltcgSaves.ts. 처리방침(src/app/privacy)의 항목·보유 기간과 맞아야 한다.
create table if not exists public.ltcg_saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  client_no smallint not null default 1 check (client_no between 1 and 99),
  sale_year smallint not null check (sale_year between 2017 and 2099),
  -- 화면에 넣은 값(날짜·금액·고른 항목). 주소(place)나 한글이 들어 있으면 거절한다
  input jsonb not null check (jsonb_typeof(input) = 'object' and not (input ? 'place') and input::text !~ '[가-힣]' and pg_column_size(input) <= 16384),
  saved_total bigint not null check (saved_total >= 0),
  prelim_tax bigint not null default 0 check (prelim_tax >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ltcg_saves_user_idx on public.ltcg_saves (user_id, client_no, sale_year);

alter table public.ltcg_saves enable row level security;
drop policy if exists "ltcg_saves read own" on public.ltcg_saves;
create policy "ltcg_saves read own" on public.ltcg_saves for select to authenticated using (auth.uid() = user_id);
drop policy if exists "ltcg_saves insert own" on public.ltcg_saves;
create policy "ltcg_saves insert own" on public.ltcg_saves for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "ltcg_saves update own" on public.ltcg_saves;
create policy "ltcg_saves update own" on public.ltcg_saves for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "ltcg_saves delete own" on public.ltcg_saves;
create policy "ltcg_saves delete own" on public.ltcg_saves for delete to authenticated using (auth.uid() = user_id);

-- 회원마다 300건까지
create or replace function public.ltcg_saves_limit() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.ltcg_saves where user_id = new.user_id) >= 300 then
    raise exception 'ltcg_saves_limit';
  end if;
  return new;
end $$;
drop trigger if exists ltcg_saves_limit on public.ltcg_saves;
create trigger ltcg_saves_limit before insert on public.ltcg_saves for each row execute function public.ltcg_saves_limit();
