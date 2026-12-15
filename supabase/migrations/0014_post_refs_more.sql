-- 세무인 커뮤니티: 근거에 기본통칙·집행기준·판례(사건번호)도 적는다 (0013 다음, 한 번만)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다.
--
-- 조문은 지금처럼 doc_id·anchor, 그 밖의 근거는 ref_key 한 칸에 적는다.
--   bsc:<메뉴 id>:<통칙 앵커>     예) bsc:income-tax:r89-154-1      (소득세법 기본통칙 89-154…1)
--   exe:<메뉴 id>:<집행기준 앵커> 예) exe:income-tax:e89-154-1      (소득세법 집행기준 89-154-1)
--   case:<사건번호>               예) case:2015두12345, case:조심2020서1234
-- 판례·통칙 화면의 "Q&A n" 칩이 이 칸을 센다. 읽기·쓰기 규칙(0013)은 그대로다.

alter table public.post_refs alter column doc_id drop not null;
alter table public.post_refs alter column anchor drop not null;
alter table public.post_refs add column if not exists ref_key text
  check (ref_key ~ '^((bsc|exe):[a-z-]{2,40}:[re][0-9_-]{3,30}|case:[0-9가-힣]{4,30})$');

-- 조문이거나(doc_id·anchor) 그 밖의 근거(ref_key)거나 둘 중 하나만
alter table public.post_refs drop constraint if exists post_refs_target;
alter table public.post_refs add constraint post_refs_target check (
  (doc_id is not null and anchor is not null and ref_key is null)
  or (doc_id is null and anchor is null and ref_key is not null)
);

drop index if exists public.post_refs_unique;
create unique index post_refs_unique on public.post_refs
  (post_id, coalesce(comment_id, 0), coalesce(doc_id, ''), coalesce(anchor, ''), coalesce(ref_key, ''));
-- 판례·통칙 화면은 "bsc:income-tax:%" 처럼 앞부분으로 찾는다
create index if not exists post_refs_key on public.post_refs (ref_key text_pattern_ops) where ref_key is not null;

grant insert (ref_key) on public.post_refs to authenticated;
