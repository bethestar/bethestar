-- 세무인 커뮤니티: 게시판 6개 구성과 모든 게시판 말머리
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0022 다음. 0023 은 다른 작업 번호라 없어도 된다).
-- 사이트 코드를 올리기 전에 먼저 돌린다. 옛 코드도 이 규칙에서 그대로 돌아간다.
--
-- 1) 게시판: 실무 노하우(knowhow)·AI 활용(ai)을 더하고, 사무소 운영(office)·경리 실무(bookkeeping)를 닫는다.
--    사무소 운영 글 → 자유 + 말머리 '사무소 운영', 경리 실무 글 → 실무 노하우 + 말머리 '업무 팁'.
-- 2) 말머리: 게시판마다 정해진 값만. 목록은 src/lib/communityShared.ts BOARD_TAGS 와 같아야 한다.
--    비어 있는 것(null)은 받는다(예전 글, 옛 코드). 새 글에 꼭 고르게 하는 것은 화면 코드가 한다.
-- 3) 자유 게시판은 제목만 있는 글을 받는다.
-- 4) active_at: 글을 쓴 때 또는 마지막 댓글이 달린 때. 커뮤니티 첫 화면이 이 순서로 보인다.

begin;

-- 옛 검사 규칙(board_id, tag, body 길이)을 이름과 상관없이 찾아 지운다 ------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.posts'::regclass and contype = 'c'
       and (pg_get_constraintdef(oid) like '%board_id%'
         or pg_get_constraintdef(oid) like '%tag%'
         or pg_get_constraintdef(oid) like '%char_length(body)%')
  loop
    execute format('alter table public.posts drop constraint %I', c.conname);
  end loop;
end $$;

-- 마지막 움직임 -------------------------------------------------------------------
alter table public.posts add column if not exists active_at timestamptz not null default now();

-- 글을 옮기고 말머리를 채운다. "(수정됨)"이 붙지 않게 고침 트리거를 잠깐 끈다 --------------
alter table public.posts disable trigger posts_before_update;
update public.posts set board_id = 'free', tag = '사무소 운영' where board_id = 'office';
update public.posts set board_id = 'knowhow', tag = '업무 팁' where board_id = 'bookkeeping';
update public.posts set tag = '잡담' where board_id = 'free' and tag is null;
update public.posts p
   set active_at = greatest(p.created_at, coalesce((select max(c.created_at) from public.comments c where c.post_id = p.id), p.created_at));
alter table public.posts enable trigger posts_before_update;

-- 새 검사 규칙 ---------------------------------------------------------------------
alter table public.posts add constraint posts_board_id_check
  check (board_id in ('qna', 'knowhow', 'ai', 'free', 'jobs', 'semusa'));
alter table public.posts add constraint posts_tag_check check (
  tag is null or case board_id
    when 'qna' then tag in ('양도', '상증', '소득', '법인', '부가', '지방세', '국세기본·조사',
                            '원천·연말정산', '급여·4대보험', '증빙·전표', '결산·회계', '기타')
    when 'knowhow' then tag in ('신고 시즌', '업무 팁', '서식·엑셀', '개정세법', '프로그램')
    when 'ai' then tag in ('프롬프트', '활용 사례', '도구·자동화', 'AI 질문', '소식')
    when 'free' then tag in ('잡담', '사무소 운영', '직장 생활·이직', '고민')
    when 'jobs' then tag in ('구인', '구직')
    when 'semusa' then tag in ('수임·보수', '직원·사무소', '업무 책임', '기타')
    else false
  end
);
alter table public.posts add constraint posts_body_check check (
  char_length(body) <= 20000 and (char_length(body) >= 2 or (board_id = 'free' and body = ''))
);

-- 글 쓸 때: 말머리를 더는 지우지 않는다. 옛 화면에서 온 닫힌 게시판 글은 새 자리로 돌린다 ----
create or replace function public.on_post_insert()
returns trigger
language plpgsql
as $$
begin
  if new.board_id = 'office' then
    new.board_id := 'free';
    new.tag := '사무소 운영';
  elsif new.board_id = 'bookkeeping' then
    new.board_id := 'knowhow';
    new.tag := '업무 팁';
  end if;
  new.answer_state := case when new.board_id = 'qna' then 'waiting' else null end;
  new.comment_count := 0;
  new.like_count := 0;
  new.active_at := now();
  return new;
end;
$$;

-- 글 고칠 때(0020 함수에서 "세무 Q&A 가 아니면 말머리를 지운다" 한 줄을 뺀 것) --------------
create or replace function public.on_post_update()
returns trigger
language plpgsql
as $$
begin
  if new.hidden_at is distinct from old.hidden_at then
    return new;
  end if;
  if new.title is distinct from old.title or new.body is distinct from old.body or new.tag is distinct from old.tag then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

-- 댓글이 달리면 마지막 움직임을 고친다(0001 함수에 active_at 한 줄을 더한 것) ----------------
create or replace function public.on_comment_change()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts p
       set comment_count = p.comment_count + 1,
           active_at = now(),
           answer_state = case
             when p.board_id = 'qna' and p.answer_state = 'waiting' and new.author_id <> p.author_id
             then 'answered' else p.answer_state end
     where p.id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;

-- 로그아웃 상태도 순서를 매길 수 있게(0010 칸 단위 권한 목록에 더함)
grant select (active_at) on public.posts to anon;

create index if not exists posts_active on public.posts (active_at desc);
create index if not exists posts_board_tag_created on public.posts (board_id, tag, created_at desc);

commit;
