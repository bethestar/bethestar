-- 세무인 커뮤니티: 세무 Q&A 글·댓글의 근거 조문
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만). 0012(프로필 사진)와 순서는 상관없다.
--
-- 글·댓글을 저장할 때 서버(src/app/community/actions.ts)가 본문에서 조문 인용을 찾아(src/lib/communityRefs.ts)
-- 조문 단위로 여기에 적는다. 법령 화면의 조문 옆 "Q&A n" 칩이 이 표를 센다.
-- 지금은 세무 Q&A 게시판 글·댓글만 적는다(앱에서 거른다).
-- 읽기: 그 글을 볼 수 있는 사람만(posts 읽기 규칙을 그대로 따른다 → 세무사 전용 글은 세는 데서도 빠진다).
-- 쓰기·지우기: 글 근거는 글쓴이, 댓글 근거는 댓글 쓴이만.

create table if not exists public.post_refs (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  -- 댓글·답글에 쓴 근거면 그 댓글, 글 본문이면 null
  comment_id bigint references public.comments (id) on delete cascade,
  -- 국가법령정보센터 법령ID (예: 003956 소득세법 시행령)
  doc_id text not null check (doc_id ~ '^[0-9]{1,12}$'),
  -- 이 사이트 조문 앵커 (예: a154, a155-2)
  anchor text not null check (anchor ~ '^a[0-9]{1,4}(-[0-9]{1,3})?$'),
  created_at timestamptz not null default now()
);
create unique index if not exists post_refs_unique on public.post_refs (post_id, coalesce(comment_id, 0), doc_id, anchor);
create index if not exists post_refs_doc on public.post_refs (doc_id, anchor);

alter table public.post_refs enable row level security;

drop policy if exists "post_refs read" on public.post_refs;
create policy "post_refs read" on public.post_refs for select
  using (exists (select 1 from public.posts p where p.id = post_id));

drop policy if exists "post_refs insert own" on public.post_refs;
create policy "post_refs insert own" on public.post_refs for insert to authenticated
  with check (
    (comment_id is null and exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()))
    or (comment_id is not null and exists (
      select 1 from public.comments c where c.id = comment_id and c.post_id = post_refs.post_id and c.author_id = auth.uid()
    ))
  );

drop policy if exists "post_refs delete own" on public.post_refs;
create policy "post_refs delete own" on public.post_refs for delete to authenticated
  using (
    (comment_id is null and exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()))
    or (comment_id is not null and exists (select 1 from public.comments c where c.id = comment_id and c.author_id = auth.uid()))
  );

grant select on public.post_refs to anon, authenticated;
grant insert (post_id, comment_id, doc_id, anchor), delete on public.post_refs to authenticated;
