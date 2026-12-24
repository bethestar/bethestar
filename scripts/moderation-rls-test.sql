-- 0020_moderation.sql 권한 시험. 로컬 PostgreSQL 에 0001~0020 을 올린 뒤 psql -f 로 돌린다.
-- 각 줄은 "기대한 대로면 ok". 마지막에 통과/실패 수를 낸다. 운영 DB 에서 돌리지 않는다(시험 자료를 넣는다).
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
set client_min_messages = warning;
create temp table t_result (n serial, name text, ok boolean);
grant all on t_result to anon, authenticated; grant all on sequence t_result_n_seq to anon, authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@x.test', '{"nickname":"글쓴이","role":"경리"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@x.test', '{"nickname":"신고자","role":"사무소 직원"}'),
  ('00000000-0000-0000-0000-00000000000c', 'c@x.test', '{"nickname":"구경꾼","role":"기타"}'),
  ('00000000-0000-0000-0000-00000000000d', 'd@x.test', '{"nickname":"운영자","role":"기타"}'),
  ('00000000-0000-0000-0000-00000000000e', 'e@x.test', '{"nickname":"세무사","role":"세무사"}');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000000d');

-- 실행 도우미: 누구로(as) 어떤 SQL 을 돌려 성공했는지/몇 줄인지
create or replace function pg_temp.run(who text, q text) returns text language plpgsql as $$
declare r text; cnt bigint;
begin
  if who = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true); set local role anon;
  else
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || who, true); set local role authenticated;
  end if;
  begin
    execute q; get diagnostics cnt = row_count; r := 'ok:' || cnt;
  exception when others then r := 'err:' || sqlstate;
  end;
  reset role;
  return r;
end $$;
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
create or replace procedure pg_temp.chk(name text, got text, want text) language plpgsql as $$
begin
  insert into t_result (name, ok) values (name || ' → ' || got || case when got = want then '' else ' (기대 ' || want || ')' end, got = want);
end $$;

-- 준비: A 가 글 2개(자유, 세무·회계 Q&A), E 가 세무사 전용 글, B·C 가 댓글
select pg_temp.run('a', $$insert into posts (board_id, title, body) values ('free', '원래 제목', '원래 본문')$$);
select pg_temp.run('a', $$insert into posts (board_id, title, body, tag) values ('qna', '질문 제목', '질문 본문', '양도')$$);
select pg_temp.run('e', $$insert into posts (board_id, title, body) values ('semusa', '세무사 글', '세무사 본문')$$);
select pg_temp.run('c', $$insert into comments (post_id, body) values (1, 'C의 댓글')$$);
select pg_temp.run('b', $$insert into comments (post_id, body) values (1, 'B의 댓글')$$);

-- 1. 운영자 표·함수 권한
call pg_temp.chk('01 회원이 admins 읽기 거절', pg_temp.run('b', 'select * from admins'), 'err:42501');
call pg_temp.chk('02 회원이 admins 에 자기 넣기 거절', pg_temp.run('b', $$insert into admins values ('00000000-0000-0000-0000-00000000000b')$$), 'err:42501');
call pg_temp.chk('03 로그아웃이 admins 읽기 거절', pg_temp.run('anon', 'select * from admins'), 'err:42501');
call pg_temp.chk('04 is_admin: 회원 false', pg_temp.val('b', 'select is_admin()'), 'false');
call pg_temp.chk('05 is_admin: 운영자 true', pg_temp.val('d', 'select is_admin()'), 'true');
call pg_temp.chk('06 회원이 admin_hide 거절', pg_temp.run('b', $$select admin_hide(1, null, 'x')$$), 'err:42501');
call pg_temp.chk('07 회원이 admin_delete 거절', pg_temp.run('b', $$select admin_delete(1, null, 'x')$$), 'err:42501');
call pg_temp.chk('08 회원이 admin_sanction 거절', pg_temp.run('b', $$select admin_sanction('00000000-0000-0000-0000-00000000000a', 'write_ban', 1, 'x')$$), 'err:42501');
call pg_temp.chk('09 회원이 admin_members 거절', pg_temp.run('b', 'select * from admin_members()'), 'err:42501');
call pg_temp.chk('10 로그아웃이 admin_hide 거절', pg_temp.run('anon', $$select admin_hide(1, null, 'x')$$), 'err:42501');
call pg_temp.chk('11 회원이 admin_restore 거절', pg_temp.run('b', 'select admin_restore(1, null)'), 'err:42501');
call pg_temp.chk('12 회원이 admin_dismiss_reports 거절', pg_temp.run('b', 'select admin_dismiss_reports(1, null)'), 'err:42501');
call pg_temp.chk('13 회원이 admin_lift 거절', pg_temp.run('b', 'select admin_lift(1)'), 'err:42501');
call pg_temp.chk('14 회원이 안쪽 함수 mod_close_reports 직접 호출 거절', pg_temp.run('b', $$select mod_close_reports(1, null, 'done', '', '')$$), 'err:42501');

-- 2. 신고
call pg_temp.chk('14-2 로그아웃이 admin_members 거절', pg_temp.run('anon', 'select * from admin_members()'), 'err:42501');
call pg_temp.chk('15 B 가 글 신고', pg_temp.run('b', $$insert into reports (post_id, reason, note) values (1, 'abuse', '욕설')$$), 'ok:1');
call pg_temp.chk('16 같은 글 두 번 신고 거절', pg_temp.run('b', $$insert into reports (post_id, reason) values (1, 'ad')$$), 'err:23505');
call pg_temp.chk('17 내 글 신고 거절', pg_temp.run('a', $$insert into reports (post_id, reason) values (1, 'ad')$$), 'err:42501');
call pg_temp.chk('18 로그아웃 신고 거절', pg_temp.run('anon', $$insert into reports (post_id, reason) values (1, 'ad')$$), 'err:42501');
call pg_temp.chk('19 신고자 이름을 남으로 바꿔 넣기 거절', pg_temp.run('b', $$insert into reports (reporter_id, post_id, reason) values ('00000000-0000-0000-0000-00000000000c', 2, 'ad')$$), 'err:42501');
call pg_temp.chk('20 처리 상태를 넣어 신고 거절', pg_temp.run('b', $$insert into reports (post_id, reason, status) values (2, 'ad', 'done')$$), 'err:42501');
call pg_temp.chk('21 못 보는 세무사 전용 글 신고 거절', pg_temp.run('b', $$insert into reports (post_id, reason) values (3, 'ad')$$), 'err:42501');
call pg_temp.chk('22 B 가 C 댓글 신고', pg_temp.run('b', $$insert into reports (post_id, comment_id, reason) values (1, 1, 'rights')$$), 'ok:1');
call pg_temp.chk('23 댓글과 글 번호가 안 맞으면 거절', pg_temp.run('c', $$insert into reports (post_id, comment_id, reason) values (2, 2, 'ad')$$), 'err:42501');
call pg_temp.chk('24 B 는 자기 신고만 읽음', pg_temp.val('b', 'select count(*) from reports'), '2');
call pg_temp.chk('25 C 는 남의 신고 못 읽음', pg_temp.val('c', 'select count(*) from reports'), '0');
call pg_temp.chk('26 글쓴이 A 는 자기 글 신고를 못 읽음', pg_temp.val('a', 'select count(*) from reports'), '0');
call pg_temp.chk('27 운영자는 신고 전부 읽음', pg_temp.val('d', 'select count(*) from reports'), '2');
call pg_temp.chk('28 회원이 신고 상태 고치기 거절', pg_temp.run('b', $$update reports set status = 'done'$$), 'err:42501');
call pg_temp.chk('29 회원이 신고 지우기 거절', pg_temp.run('b', 'delete from reports'), 'err:42501');

-- 3. 가리기
call pg_temp.chk('30 운영자가 글 가리기', pg_temp.run('d', $$select admin_hide(1, null, '욕설')$$), 'ok:1');
call pg_temp.chk('31 가린 글 제목이 안내 문구로', pg_temp.val('anon', 'select title from posts where id = 1'), '운영 정책에 따라 가려진 글입니다');
call pg_temp.chk('32 회원에게 본문도 안내 문구', pg_temp.val('c', 'select body from posts where id = 1'), '운영 정책에 따라 가려진 글입니다.');
call pg_temp.chk('33 가려도 (수정됨) 안 붙음', pg_temp.val('c', 'select edited_at is null from posts where id = 1'), 'true');
call pg_temp.chk('34 남은 원래 내용 못 읽음', pg_temp.val('c', 'select count(*) from mod_hidden'), '0');
call pg_temp.chk('35 로그아웃은 원래 내용 표 거절', pg_temp.run('anon', 'select * from mod_hidden'), 'err:42501');
call pg_temp.chk('36 글쓴이는 원래 내용 읽음', pg_temp.val('a', 'select title from mod_hidden where post_id = 1'), '원래 제목');
call pg_temp.chk('37 운영자는 원래 내용 읽음', pg_temp.val('d', 'select body from mod_hidden where post_id = 1'), '원래 본문');
call pg_temp.chk('38 글쓴이가 가린 글 고치기 0줄', pg_temp.run('a', $$update posts set title = '되돌림', body = '되돌림' where id = 1$$), 'ok:0');
call pg_temp.chk('39 글쓴이가 hidden_at 풀기 거절', pg_temp.run('a', 'update posts set hidden_at = null where id = 1'), 'err:42501');
call pg_temp.chk('40 글쓴이에게 가림 알림 1건', pg_temp.val('a', $$select count(*) from mod_notices where kind = 'hidden'$$), '1');
call pg_temp.chk('41 신고자에게 처리 알림 1건', pg_temp.val('b', $$select count(*) from mod_notices where kind = 'report_done'$$), '1');
call pg_temp.chk('42 남의 운영 알림 못 읽음', pg_temp.val('c', 'select count(*) from mod_notices'), '0');
call pg_temp.chk('43 글 신고가 처리됨으로', pg_temp.val('d', $$select status from reports where post_id = 1 and comment_id is null$$), 'done');
call pg_temp.chk('44 가린 글 신고 거절', pg_temp.run('c', $$insert into reports (post_id, reason) values (1, 'ad')$$), 'err:42501');
call pg_temp.chk('45 운영자가 댓글 가리기', pg_temp.run('d', $$select admin_hide(1, 1, '권리 침해')$$), 'ok:1');
call pg_temp.chk('46 가린 댓글 본문 안내 문구', pg_temp.val('b', 'select body from comments where id = 1'), '운영 정책에 따라 가려진 댓글입니다.');
call pg_temp.chk('47 댓글 쓴 C 가 가린 댓글 고치기 거절', pg_temp.run('c', $$update comments set body = '되돌림' where id = 1$$), 'err:42501');
call pg_temp.chk('48 운영자가 글 되살리기', pg_temp.run('d', 'select admin_restore(1, null)'), 'ok:1');
call pg_temp.chk('49 되살린 제목', pg_temp.val('anon', 'select title from posts where id = 1'), '원래 제목');
call pg_temp.chk('50 되살린 뒤 보관 내용 삭제(댓글 것만 남음)', pg_temp.val('d', 'select count(*) from mod_hidden'), '1');
call pg_temp.chk('51 운영자가 댓글 되살리기', pg_temp.run('d', 'select admin_restore(1, 1)'), 'ok:1');
call pg_temp.chk('52 되살린 댓글 본문', pg_temp.val('b', 'select body from comments where id = 1'), 'C의 댓글');

-- 4. 차단
call pg_temp.chk('53 B 가 A 차단', pg_temp.run('b', $$insert into user_blocks (blocked_id) values ('00000000-0000-0000-0000-00000000000a')$$), 'ok:1');
call pg_temp.chk('54 나를 차단 거절', pg_temp.run('b', $$insert into user_blocks (blocked_id) values ('00000000-0000-0000-0000-00000000000b')$$), 'err:23514');
call pg_temp.chk('55 남 이름으로 차단 거절', pg_temp.run('b', $$insert into user_blocks (blocker_id, blocked_id) values ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a')$$), 'err:42501');
call pg_temp.chk('56 차단당한 A 는 차단 사실 못 봄', pg_temp.val('a', 'select count(*) from user_blocks'), '0');
call pg_temp.chk('57 로그아웃 차단 목록 거절', pg_temp.run('anon', 'select * from user_blocks'), 'err:42501');
select pg_temp.run('b', $$insert into posts (board_id, title, body) values ('free', 'B의 글', 'B의 본문')$$);
select pg_temp.run('a', $$insert into comments (post_id, body) values (4, '차단당한 A의 댓글')$$);
call pg_temp.chk('58 차단한 회원 댓글은 알림 안 옴', pg_temp.val('b', 'select count(*) from notifications'), '0');
select pg_temp.run('c', $$insert into comments (post_id, body) values (4, 'C의 댓글')$$);
call pg_temp.chk('59 다른 회원 댓글은 알림 옴', pg_temp.val('b', 'select count(*) from notifications'), '1');
call pg_temp.chk('60 차단 풀기', pg_temp.run('b', 'delete from user_blocks'), 'ok:1');

-- 5. 이용 제한
call pg_temp.chk('61 운영자가 A 글쓰기 제한 7일', pg_temp.run('d', $$select admin_sanction('00000000-0000-0000-0000-00000000000a', 'write_ban', 7, '광고 반복')$$), 'ok:1');
call pg_temp.chk('62 제한 중 글쓰기 거절', pg_temp.run('a', $$insert into posts (board_id, title, body) values ('free', '새 글', '새 본문')$$), 'err:42501');
call pg_temp.chk('63 제한 중 댓글 거절', pg_temp.run('a', $$insert into comments (post_id, body) values (4, '댓글')$$), 'err:42501');
call pg_temp.chk('64 제한 중 추천 거절', pg_temp.run('a', 'insert into post_likes (post_id) values (4)'), 'err:42501');
call pg_temp.chk('65 제한 중 글 고치기 0줄', pg_temp.run('a', $$update posts set body = '고침' where id = 2$$), 'ok:0');
call pg_temp.chk('66 제한 중 내 댓글 삭제 표시는 됨', pg_temp.run('a', 'update comments set deleted = true where id = 3'), 'ok:1');
call pg_temp.chk('67 제한 중 내 글 지우기는 됨', pg_temp.run('a', 'delete from posts where id = 2'), 'ok:1');
call pg_temp.chk('68 A 는 자기 제한 읽음', pg_temp.val('a', 'select reason from member_sanctions'), '광고 반복');
call pg_temp.chk('69 남의 제한 못 읽음', pg_temp.val('c', 'select count(*) from member_sanctions'), '0');
call pg_temp.chk('70 회원이 제한 직접 넣기 거절', pg_temp.run('c', $$insert into member_sanctions (user_id, kind, reason) values ('00000000-0000-0000-0000-00000000000b', 'write_ban', 'x')$$), 'err:42501');
call pg_temp.chk('71 A 가 자기 제한 풀기 거절', pg_temp.run('a', 'update member_sanctions set lifted_at = now()'), 'err:42501');
call pg_temp.chk('72 다른 회원 C 는 그대로 글쓰기', pg_temp.run('c', $$insert into posts (board_id, title, body) values ('free', 'C의 글', 'C의 본문')$$), 'ok:1');
call pg_temp.chk('73 운영자가 제한 풀기', pg_temp.run('d', 'select admin_lift(1)'), 'ok:1');
call pg_temp.chk('74 풀린 뒤 글쓰기', pg_temp.run('a', $$insert into posts (board_id, title, body) values ('free', '다시 글', '다시 본문')$$), 'ok:1');
call pg_temp.chk('75 경고는 글쓰기를 막지 않음', pg_temp.val('d', $$select admin_sanction('00000000-0000-0000-0000-00000000000a', 'warn', null, '주의') is null$$), 'false');
call pg_temp.chk('76 경고 뒤에도 댓글 씀', pg_temp.run('a', $$insert into comments (post_id, body) values (4, '경고 뒤 댓글')$$), 'ok:1');
call pg_temp.chk('77 A 운영 알림: 가림·되살림·제한·풀림·경고', pg_temp.val('a', 'select count(*) from mod_notices'), '5');
call pg_temp.chk('78 운영 알림 읽음 표시는 본인만', pg_temp.run('a', 'update mod_notices set read_at = now()'), 'ok:5');
call pg_temp.chk('79 운영 알림 내용 고치기 거절', pg_temp.run('a', $$update mod_notices set detail = 'x'$$), 'err:42501');

-- 6. 삭제·문제 없음·세무사 전용
call pg_temp.chk('80 운영자가 세무사 전용 글 읽음', pg_temp.val('d', 'select title from posts where id = 3'), '세무사 글');
call pg_temp.chk('81 일반 회원은 세무사 전용 글 못 읽음', pg_temp.val('c', 'select count(*) from posts where id = 3'), '0');
select pg_temp.run('c', $$insert into reports (post_id, comment_id, reason) values (1, 2, 'ad')$$);
call pg_temp.chk('82 운영자가 신고 문제 없음 처리', pg_temp.run('d', 'select admin_dismiss_reports(1, 2)'), 'ok:1');
call pg_temp.chk('83 신고자 C 에게 결과 알림', pg_temp.val('c', $$select count(*) from mod_notices where kind = 'report_dismissed'$$), '1');
select pg_temp.run('b', $$insert into comments (post_id, body, parent_id) values (1, '답글', 1)$$);
call pg_temp.chk('84 답글 달린 댓글 삭제는 자리 남김', pg_temp.run('d', $$select admin_delete(1, 1, '권리 침해')$$), 'ok:1');
call pg_temp.chk('85 자리 남은 댓글 문구', pg_temp.val('b', 'select body from comments where id = 1'), '삭제된 댓글입니다.');
call pg_temp.chk('86 운영자가 글 삭제', pg_temp.run('d', $$select admin_delete(1, null, '약관 위반')$$), 'ok:1');
call pg_temp.chk('87 삭제된 글 없음', pg_temp.val('d', 'select count(*) from posts where id = 1'), '0');
call pg_temp.chk('88 글쓴이에게 삭제 알림', pg_temp.val('a', $$select subject from mod_notices where kind = 'removed' and detail = '약관 위반'$$), '원래 제목');
call pg_temp.chk('89 운영자 회원 목록(이메일 칸 없음) 5명', pg_temp.val('d', 'select count(*) from admin_members()'), '5');
call pg_temp.chk('90 회원 목록 닉네임 찾기', pg_temp.val('d', $$select nickname from admin_members('신고')$$), '신고자');

-- 7. 탈퇴하면 기록도 삭제
select pg_temp.run('c', $$insert into reports (post_id, reason) values (4, 'ad')$$);
delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';
select count(*)::text as v from reports where reporter_id = '00000000-0000-0000-0000-00000000000c' \gset
call pg_temp.chk('91 탈퇴한 C 의 신고 삭제', :'v', '0');
select count(*)::text as v from mod_notices where user_id = '00000000-0000-0000-0000-00000000000c' \gset
call pg_temp.chk('92 탈퇴한 C 의 운영 알림 삭제', :'v', '0');
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select count(*)::text as v from member_sanctions \gset
call pg_temp.chk('93 탈퇴한 A 의 이용 제한 기록 삭제', :'v', '0');

select name from t_result where not ok order by n;
select '통과 ' || count(*) filter (where ok) || ' / 실패 ' || count(*) filter (where not ok) || ' / 전체 ' || count(*) from t_result;
