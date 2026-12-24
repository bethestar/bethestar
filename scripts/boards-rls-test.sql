-- 0024_boards_v2.sql 권한·규칙 시험. 로컬 PostgreSQL 에 0001~0022, 옛 글(글 1 자유·2 사무소 운영·3 경리 실무·4 세무·회계 Q&A·5 구인·6 세무사 전용,
-- 글 1 에 댓글), 0024 를 차례로 올린 뒤 psql -f 로 돌린다. 회원 a 경리, b 사무소 직원, d 운영자, e 확인된 세무사.
-- 각 줄은 "기대한 대로면 t". 운영 DB 에서 돌리지 않는다(시험 자료를 넣는다).
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
set client_min_messages = warning;
create temp table t_result (n serial, name text, ok boolean);
alter table public.posts disable trigger posts_rate_limit;

create or replace function pg_temp.val(who text, q text) returns text language plpgsql as $$
declare r text;
begin
  if who = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true); set local role anon;
  else
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || who, true); set local role authenticated;
  end if;
  begin execute q into r; exception when others then r := 'err:' || sqlstate; end;
  reset role;
  return coalesce(r, 'null');
end $$;
create or replace function pg_temp.chk(name text, got text, want text) returns void language plpgsql as $$
begin
  insert into t_result (name, ok) values (name || ' → ' || got || case when got = want then '' else ' (기대 ' || want || ')' end, got = want);
end $$;
create or replace function pg_temp.ins(who text, board text, tag text, body text default '본문') returns text language sql as $$
  select pg_temp.val(who, format('insert into posts (board_id, tag, title, body) values (%L, %L, ''새 글'', %L) returning board_id || ''/'' || coalesce(tag, ''-'')', board, tag, body))
$$;

\o /dev/null
-- 1. 옛 글 옮기기
select pg_temp.chk('옛 자유 글 말머리', (select board_id || '/' || tag from posts where id = 1), 'free/잡담');
select pg_temp.chk('옛 사무소 운영 글', (select board_id || '/' || tag from posts where id = 2), 'free/사무소 운영');
select pg_temp.chk('옛 경리 실무 글', (select board_id || '/' || tag from posts where id = 3), 'knowhow/업무 팁');
select pg_temp.chk('옛 질문 말머리 유지', (select board_id || '/' || tag || '/' || answer_state from posts where id = 4), 'qna/상증/waiting');
select pg_temp.chk('옛 구인 글 그대로', (select board_id || '/' || coalesce(tag, '-') from posts where id = 5), 'jobs/-');
select pg_temp.chk('옛 세무사 글 그대로', (select board_id || '/' || coalesce(tag, '-') from posts where id = 6), 'semusa/-');
select pg_temp.chk('옮긴 글에 수정됨 표시 없음', (select count(*)::text from posts where id <= 6 and edited_at is not null), '0');
select pg_temp.chk('마지막 움직임 = 댓글 시각', (select (p.active_at = c.created_at)::text from posts p join comments c on c.post_id = p.id where p.id = 1), 'true');
select pg_temp.chk('댓글 없는 글은 쓴 시각', (select (active_at = created_at)::text from posts where id = 4), 'true');

-- 2. 게시판마다 말머리 전부 받는지, 남의 게시판 말머리는 막는지
do $$
declare r record; got text;
begin
  for r in select * from (values
    ('qna', array['양도','상증','소득','법인','부가','지방세','국세기본·조사','원천·연말정산','급여·4대보험','증빙·전표','결산·회계','기타']),
    ('knowhow', array['신고 시즌','업무 팁','서식·엑셀','개정세법','프로그램']),
    ('ai', array['프롬프트','활용 사례','도구·자동화','AI 질문','소식']),
    ('free', array['잡담','사무소 운영','직장 생활·이직','고민']),
    ('jobs', array['구인','구직']),
    ('semusa', array['수임·보수','직원·사무소','업무 책임','기타'])) v(board, tags)
  loop
    for i in 1 .. array_length(r.tags, 1) loop
      got := pg_temp.ins('e', r.board, r.tags[i]);
      perform pg_temp.chk(r.board || ' ' || r.tags[i], got, r.board || '/' || r.tags[i]);
    end loop;
    got := pg_temp.ins('e', r.board, '없는말머리');
    perform pg_temp.chk(r.board || ' 없는 말머리 거절', got, 'err:23514');
  end loop;
end $$;
select pg_temp.chk('자유에 세목 말머리 거절', pg_temp.ins('a', 'free', '양도'), 'err:23514');
select pg_temp.chk('없는 게시판 거절', pg_temp.ins('a', 'nope', null), 'err:23514');

-- 3. 옛 화면에서 온 글
select pg_temp.chk('옛 화면 사무소 운영 → 자유', pg_temp.ins('a', 'office', null), 'free/사무소 운영');
select pg_temp.chk('옛 화면 경리 실무 → 노하우', pg_temp.ins('a', 'bookkeeping', null), 'knowhow/업무 팁');
select pg_temp.chk('옛 화면 자유(말머리 없음)', pg_temp.ins('a', 'free', null), 'free/-');

-- 4. 본문 없는 글은 자유만
select pg_temp.chk('자유 제목만', pg_temp.ins('a', 'free', '잡담', ''), 'free/잡담');
select pg_temp.chk('자유 본문 1자 거절', pg_temp.ins('a', 'free', '잡담', '가'), 'err:23514');
select pg_temp.chk('Q&A 제목만 거절', pg_temp.ins('a', 'qna', '양도', ''), 'err:23514');
select pg_temp.chk('노하우 제목만 거절', pg_temp.ins('a', 'knowhow', '업무 팁', ''), 'err:23514');

-- 5. 기존 권한 그대로
select pg_temp.chk('세무사 아닌 회원의 세무사 전용 글쓰기 거절', pg_temp.ins('a', 'semusa', '기타'), 'err:42501');
select pg_temp.chk('로그아웃 글쓰기 거절', pg_temp.ins('anon', 'free', '잡담'), 'err:42501');
select pg_temp.chk('로그아웃 본문 읽기 거절', pg_temp.val('anon', 'select body from posts where id = 1'), 'err:42501');
select pg_temp.chk('로그아웃 active_at 읽기', pg_temp.val('anon', 'select (active_at is not null)::text from posts where id = 1'), 'true');
select pg_temp.chk('로그아웃 노하우·AI 목록 읽기', pg_temp.val('anon', $$select (count(*) > 0)::text from (select id from posts where board_id in ('knowhow', 'ai')) x$$), 'true');
select pg_temp.chk('로그아웃 구인·구직 0건', pg_temp.val('anon', $$select count(id)::text from posts where board_id = 'jobs'$$), '0');
select pg_temp.chk('로그아웃 세무사 전용 0건', pg_temp.val('anon', $$select count(id)::text from posts where board_id = 'semusa'$$), '0');
select pg_temp.chk('회원 구인·구직 읽기', pg_temp.val('a', $$select (count(*) > 0)::text from posts where board_id = 'jobs'$$), 'true');
select pg_temp.chk('회원 세무사 전용 0건', pg_temp.val('a', $$select count(*)::text from posts where board_id = 'semusa'$$), '0');
select pg_temp.chk('운영자 세무사 전용 읽기', pg_temp.val('d', $$select (count(*) > 0)::text from posts where board_id = 'semusa'$$), 'true');
select pg_temp.chk('회원이 게시판 옮기기 거절', pg_temp.val('a', $$update posts set board_id = 'semusa' where id = 1 returning 'x'$$), 'err:42501');
select pg_temp.chk('회원이 active_at 고치기 거절', pg_temp.val('a', $$update posts set active_at = now() where id = 1 returning 'x'$$), 'err:42501');
select pg_temp.chk('남의 글 고치기 0건', pg_temp.val('b', $$update posts set tag = '고민' where id = 1 returning 'x'$$), 'null');

-- 6. 고치기·댓글
select pg_temp.chk('자유 글 말머리 고치기 유지', pg_temp.val('a', $$update posts set tag = '고민' where id = 1 returning tag || '/' || (edited_at is not null)::text$$), '고민/true');
select pg_temp.chk('남의 게시판 말머리로 고치기 거절', pg_temp.val('a', $$update posts set tag = '양도' where id = 1 returning tag$$), 'err:23514');
select pg_temp.chk('댓글 달기', pg_temp.val('b', $$insert into comments (post_id, body) values (4, '답') returning 'ok'$$), 'ok');
select pg_temp.chk('댓글 뒤 답변 있음·수·움직임', (select answer_state || '/' || comment_count || '/' || (active_at > now() - interval '1 minute')::text from posts where id = 4), 'answered/1/true');
select pg_temp.chk('댓글 뒤 수정됨 표시 없음', (select (edited_at is null)::text from posts where id = 4), 'true');
-- 운영자 가리기·되살리기: 제목만 있는 자유 글도 된다
select pg_temp.chk('제목만 글 가리기', pg_temp.val('d', $$select admin_hide(id, null, '시험')::text from posts where board_id = 'free' and body = '' limit 1$$), '');
select pg_temp.chk('제목만 글 되살리기', pg_temp.val('d', $$select admin_restore(post_id, null)::text from mod_hidden where post_id is not null limit 1$$), '');
select pg_temp.chk('되살린 글 본문 빈칸·말머리 유지', (select count(*)::text from posts where board_id = 'free' and body = '' and tag = '잡담' and hidden_at is null), '1');

alter table public.posts enable trigger posts_rate_limit;
select pg_temp.chk('글 횟수 제한 그대로', pg_temp.ins('a', 'free', '잡담'), 'err:P0001');

\o
select ok, name from t_result where not ok;
select '통과 ' || count(*) filter (where ok) || ' / 실패 ' || count(*) filter (where not ok) from t_result;
