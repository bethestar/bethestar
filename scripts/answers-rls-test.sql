-- 0025_answers.sql 권한·규칙 시험. 로컬 PostgreSQL 에 0001~0025 와 회원 a 경리, b 사무소 직원, d 운영자, e 확인된 세무사를
-- 넣은 뒤 psql -f 로 돌린다(시험 글은 여기서 만든다). 운영 DB 에서 돌리지 않는다.
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
set client_min_messages = warning;
create temp table t_result (n serial, name text, ok boolean);
alter table public.posts disable trigger posts_rate_limit;
alter table public.comments disable trigger comments_rate_limit;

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
create or replace function pg_temp.st(p bigint) returns text language sql as $$
  select answer_state || '/' || coalesce((accepted_comment_id is not null)::text, '') from public.posts where id = p
$$;
create or replace function pg_temp.cm(who text, p bigint, parent bigint default null) returns bigint language sql as $$
  select pg_temp.val(who, format('insert into comments (post_id, parent_id, body) values (%s, %L, ''내용'') returning id', p, parent))::bigint
$$;

\o /dev/null
select pg_temp.val('a', $$insert into posts (board_id, tag, title, body, accepted_comment_id, answer_state) values ('qna', '양도', '질문', '본문', 1, 'accepted') returning id$$) as q \gset
select pg_temp.chk('새 질문은 대기·채택 없음', pg_temp.st(:q), 'waiting/false');
select pg_temp.val('a', $$insert into posts (board_id, tag, title, body) values ('free', '잡담', '자유', '본문') returning id$$) as f \gset
-- 답변 상태
select pg_temp.cm('a', :q) as own \gset
select pg_temp.chk('질문자 본인 답변만으로는 대기', pg_temp.st(:q), 'waiting/false');
select pg_temp.cm('b', :q, :own) as r0 \gset
select pg_temp.chk('남의 답글(댓글)만으로는 대기', pg_temp.st(:q), 'waiting/false');
select pg_temp.cm('b', :q) as b1 \gset
select pg_temp.chk('남의 답변이 달리면 답변 있음', pg_temp.st(:q), 'answered/false');
select pg_temp.cm('e', :q) as e1 \gset
select pg_temp.cm('b', :f) as fc \gset
select pg_temp.chk('추천 수 끼워 넣기 무시', pg_temp.val('b', format('insert into comments (post_id, body, like_count) values (%s, ''내용'', 99) returning like_count', :f)), '0');
-- 채택 권한
select pg_temp.chk('남이 채택 거절', pg_temp.val('b', format('select accept_answer(%s)::text', :b1)), 'err:42501');
select pg_temp.chk('운영자도 채택 거절', pg_temp.val('d', format('select accept_answer(%s)::text', :b1)), 'err:42501');
select pg_temp.chk('로그아웃 채택 거절', pg_temp.val('anon', format('select accept_answer(%s)::text', :b1)), 'err:42501');
select pg_temp.chk('답글 채택 거절', pg_temp.val('a', format('select accept_answer(%s)::text', :r0)), 'err:P0002');
select pg_temp.chk('자유 글 댓글 채택 거절', pg_temp.val('a', format('select accept_answer(%s)::text', :fc)), 'err:42501');
select pg_temp.chk('채택 칸 직접 고치기 거절', pg_temp.val('a', format('update posts set accepted_comment_id = %s where id = %s returning 1', :b1, :q)), 'err:42501');
select pg_temp.chk('상태 직접 고치기 거절', pg_temp.val('a', format('update posts set answer_state = ''accepted'' where id = %s returning 1', :q)), 'err:42501');
select pg_temp.chk('상태 함수 직접 부르기 거절', pg_temp.val('a', format('select refresh_answer_state(%s)::text', :q)), 'err:42501');
select pg_temp.chk('질문자 채택', pg_temp.val('a', format('select accept_answer(%s)::text', :b1)), '');
select pg_temp.chk('채택 상태', pg_temp.st(:q), 'accepted/true');
select pg_temp.chk('채택 뒤 수정됨 표시 없음', (select (edited_at is null)::text from posts where id = :q), 'true');
select pg_temp.chk('채택 알림 1건', pg_temp.val('b', $$select count(*)::text from notifications where kind = 'accepted'$$), '1');
select pg_temp.chk('남의 채택 알림 안 보임', pg_temp.val('e', $$select count(*)::text from notifications where kind = 'accepted'$$), '0');
select pg_temp.cm('e', :q) as e2 \gset
select pg_temp.chk('채택 뒤 새 답변이 달려도 채택 유지', pg_temp.st(:q), 'accepted/true');
select pg_temp.chk('다른 답변으로 바꾸기', pg_temp.val('a', format('select accept_answer(%s)::text', :e1)), '');
select pg_temp.chk('바꾼 답변이 채택됨', (select (accepted_comment_id = :e1)::text from posts where id = :q), 'true');
select pg_temp.chk('남이 취소 거절', pg_temp.val('b', format('select unaccept_answer(%s)::text', :q)), 'err:42501');
select pg_temp.chk('질문자 취소', pg_temp.val('a', format('select unaccept_answer(%s)::text', :q)), '');
select pg_temp.chk('취소 뒤 답변 있음', pg_temp.st(:q), 'answered/false');
select pg_temp.chk('다시 채택', pg_temp.val('a', format('select accept_answer(%s)::text', :b1)), '');
select pg_temp.chk('다시 채택해도 알림 그대로 1건', pg_temp.val('b', $$select count(*)::text from notifications where kind = 'accepted'$$), '1');
select pg_temp.chk('본인 답변 채택', pg_temp.val('a', format('select accept_answer(%s)::text', :own)) || pg_temp.st(:q), 'accepted/true');
select pg_temp.chk('본인 답변 채택은 알림 없음', pg_temp.val('a', $$select count(*)::text from notifications where kind = 'accepted'$$), '0');
-- 차단
select pg_temp.val('e', $$insert into user_blocks (blocked_id) values ('00000000-0000-0000-0000-00000000000a') returning 1$$);
delete from notifications where kind = 'accepted';
select pg_temp.val('a', format('select accept_answer(%s)::text', :e2));
select pg_temp.chk('질문자를 차단한 회원에게는 채택 알림 없음', (select count(*)::text from notifications where kind = 'accepted'), '0');
-- 추천
select pg_temp.chk('답변 추천', pg_temp.val('a', format('insert into comment_likes (comment_id) values (%s) returning 1', :b1)), '1');
select pg_temp.chk('추천 수 1', (select like_count::text from comments where id = :b1), '1');
select pg_temp.chk('추천 뒤 수정됨 표시 없음', (select (edited_at is null)::text from comments where id = :b1), 'true');
select pg_temp.chk('두 번 추천 거절', pg_temp.val('a', format('insert into comment_likes (comment_id) values (%s) returning 1', :b1)), 'err:23505');
select pg_temp.chk('내 답변 추천 거절', pg_temp.val('b', format('insert into comment_likes (comment_id) values (%s) returning 1', :b1)), 'err:42501');
select pg_temp.chk('답글 추천 거절', pg_temp.val('a', format('insert into comment_likes (comment_id) values (%s) returning 1', :r0)), 'err:42501');
select pg_temp.chk('다른 게시판 댓글 추천 거절', pg_temp.val('a', format('insert into comment_likes (comment_id) values (%s) returning 1', :fc)), 'err:42501');
select pg_temp.chk('남 이름으로 추천 거절', pg_temp.val('a', format('insert into comment_likes (comment_id, user_id) values (%s, ''00000000-0000-0000-0000-00000000000d'') returning 1', :b1)), 'err:42501');
select pg_temp.chk('로그아웃 추천 거절', pg_temp.val('anon', format('insert into comment_likes (comment_id) values (%s) returning 1', :b1)), 'err:42501');
select pg_temp.chk('남의 추천 안 보임', pg_temp.val('b', 'select count(*)::text from comment_likes'), '0');
select pg_temp.chk('추천 수 직접 고치기 거절', pg_temp.val('b', format('update comments set like_count = 9 where id = %s returning 1', :b1)), 'err:42501');
select pg_temp.chk('추천 취소', pg_temp.val('a', format('with d as (delete from comment_likes where comment_id = %s returning 1) select count(*)::text from d', :b1)), '1');
select pg_temp.chk('추천 취소 뒤 0', (select like_count::text from comments where id = :b1), '0');
-- AI 표시
select pg_temp.chk('AI 표시 켜고 쓰기', pg_temp.val('a', $$insert into posts (board_id, tag, title, body, ai_written) values ('ai', '프롬프트', '프롬프트 글', '본문', true) returning ai_written::text$$), 'true');
select pg_temp.chk('AI 표시 고치기', pg_temp.val('a', format('update posts set ai_written = true where id = %s returning ai_written::text', :q)), 'true');
select pg_temp.chk('남의 글 AI 표시 고치기 0건', pg_temp.val('b', format('update posts set ai_written = false where id = %s returning 1', :q)), 'null');
select pg_temp.chk('댓글 AI 표시 고치기', pg_temp.val('b', format('update comments set ai_written = true where id = %s returning ai_written::text', :b1)), 'true');
select pg_temp.chk('로그아웃 AI 표시 읽기', pg_temp.val('anon', format('select ai_written::text from posts where id = %s', :q)), 'true');
select pg_temp.chk('로그아웃 채택 칸 읽기 거절', pg_temp.val('anon', format('select accepted_comment_id::text from posts where id = %s', :q)), 'err:42501');
-- 가리기·되살리기·지우기
select pg_temp.val('a', format('select accept_answer(%s)::text', :b1));
select pg_temp.val('d', format('select admin_hide(%s, %s, ''시험'')::text', :q, :b1));
select pg_temp.chk('채택 답변이 가려지면 답변 있음', pg_temp.st(:q), 'answered/true');
select pg_temp.chk('가려진 답변 채택 거절', pg_temp.val('a', format('select accept_answer(%s)::text', :b1)), 'err:P0002');
select pg_temp.chk('가려진 답변 추천 거절', pg_temp.val('a', format('insert into comment_likes (comment_id) values (%s) returning 1', :b1)), 'err:42501');
select pg_temp.val('d', format('select admin_restore(%s, %s)::text', :q, :b1));
select pg_temp.chk('되살리면 채택도 돌아옴', pg_temp.st(:q), 'accepted/true');
select pg_temp.cm('a', :q, :b1) as rb \gset
select pg_temp.val('e', format('insert into comment_likes (comment_id) values (%s) returning 1', :b1));
select pg_temp.chk('답글 있는 채택 답변 자리만 남긴 삭제', pg_temp.val('b', format('update comments set deleted = true where id = %s returning body', :b1)), '삭제된 댓글입니다.');
select pg_temp.chk('삭제하면 채택 풀림', pg_temp.st(:q), 'answered/false');
select pg_temp.chk('삭제된 답변 추천 취소해도 오류 없음', pg_temp.val('e', format('with d as (delete from comment_likes where comment_id = %s returning 1) select count(*)::text from d', :b1)), '1');
select pg_temp.val('a', format('select accept_answer(%s)::text', :e1));
select pg_temp.chk('채택 답변 완전 삭제', pg_temp.val('e', format('with d as (delete from comments where id = %s returning 1) select count(*)::text from d', :e1)) || pg_temp.st(:q), '1answered/false');
select pg_temp.val('e', format('with d as (delete from comments where id = %s returning 1) select count(*)::text from d', :e2));
select pg_temp.chk('남의 답변이 다 없어지면 대기', pg_temp.st(:q), 'waiting/false');
-- 글쓰기 제한
select pg_temp.cm('e', :q) as e3 \gset
select pg_temp.val('d', $$select admin_sanction('00000000-0000-0000-0000-00000000000a', 'write_ban', 7, '시험')::text$$);
select pg_temp.chk('제한 중 채택 거절', pg_temp.val('a', format('select accept_answer(%s)::text', :e3)), 'err:42501');
select pg_temp.chk('제한 중 채택 취소 거절', pg_temp.val('a', format('select unaccept_answer(%s)::text', :q)), 'err:42501');
select pg_temp.chk('제한 중 추천 거절', pg_temp.val('a', format('insert into comment_likes (comment_id) values (%s) returning 1', :e3)), 'err:42501');
update member_sanctions set lifted_at = now();
-- 탈퇴: 답변한 회원, 추천한 회원, 질문한 회원 순으로 지워도 오류가 없다
select pg_temp.val('a', format('select accept_answer(%s)::text', :e3));
select pg_temp.val('b', format('insert into comment_likes (comment_id) values (%s) returning 1', :e3));
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.chk('추천한 회원 탈퇴 뒤 추천 수 0', (select like_count::text from comments where id = :e3), '0');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000e';
select pg_temp.chk('채택된 회원 탈퇴 뒤 대기', pg_temp.st(:q), 'waiting/false');
select pg_temp.val('a', format('select accept_answer(%s)::text', :own));
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.chk('질문한 회원 탈퇴 뒤 글 없음', (select count(*)::text from posts where id = :q), '0');

\o
select ok, name from t_result where not ok;
select '통과 ' || count(*) filter (where ok) || ' / 실패 ' || count(*) filter (where not ok) from t_result;
