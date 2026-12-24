-- 0026_board_grow.sql 권한·규칙 시험. 로컬 PostgreSQL 에 0001~0026(과 storage.buckets·storage.objects 표)과 회원 a 경리, b 사무소 직원,
-- d 운영자, e 확인된 세무사를 넣은 뒤 psql -f 로 돌린다(시험 글은 여기서 만든다). 운영 DB 에서 돌리지 않는다.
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
create or replace function pg_temp.post(who text, board text, tag text) returns bigint language sql as $$
  select pg_temp.val(who, format('insert into posts (board_id, tag, title, body, view_count, image_count) values (%L, %L, ''새 글'', ''본문'', 99, 9) returning id', board, tag))::bigint
$$;
-- 그림 파일 이름: 회원 폴더 + 번호
create or replace function pg_temp.img(who text, i int) returns text language sql as $$
  select '00000000-0000-0000-0000-00000000000' || who || '/00000000-0000-0000-0000-' || lpad(i::text, 12, '0') || '.jpg'
$$;
create or replace function pg_temp.up(who text, path text) returns text language sql as $$
  select pg_temp.val(who, format('insert into storage.objects (bucket_id, name) values (''post-images'', %L) returning ''ok''', path))
$$;
create or replace function pg_temp.attach(who text, p bigint, path text) returns text language sql as $$
  select pg_temp.val(who, format('insert into post_images (post_id, path, width, height) values (%s, %L, 10, 10) returning ''ok''', p, path))
$$;
create or replace function pg_temp.sees(who text, path text) returns text language sql as $$
  select pg_temp.val(who, format('select (select count(*) from storage.objects where name = %L) || ''/'' || (select count(*) from post_images where path = %L)', path, path))
$$;
create or replace function pg_temp.tags(who text) returns text language sql as $$
  select pg_temp.val(who, 'select count(*)::text from notifications where kind = ''tag''')
$$;

\o /dev/null
-- 1. 조회수
select pg_temp.post('a', 'free', '잡담') as f \gset
select pg_temp.chk('새 글 숫자 끼워 넣기 무시', (select view_count || '/' || image_count from posts where id = :f), '0/0');
select pg_temp.val('b', format('select add_post_view(%s)::text', :f));
select pg_temp.val('b', format('select add_post_view(%s)::text', :f));
select pg_temp.val('a', format('select add_post_view(%s)::text', :f));
select pg_temp.chk('남이 열면 늘고 글쓴이는 안 늘어남', (select view_count::text from posts where id = :f), '2');
select pg_temp.chk('조회수로 수정됨이 붙지 않음', (select (edited_at is null)::text from posts where id = :f), 'true');
select pg_temp.chk('로그아웃 조회수 더하기 거절', pg_temp.val('anon', format('select add_post_view(%s)::text', :f)), 'err:42501');
select pg_temp.chk('조회수 직접 고치기 거절', pg_temp.val('a', format('update posts set view_count = 100 where id = %s returning 1', :f)), 'err:42501');
select pg_temp.chk('로그아웃도 조회수 읽음', pg_temp.val('anon', format('select view_count::text from posts where id = %s', :f)), '2');
select pg_temp.post('e', 'semusa', '기타') as s \gset
select pg_temp.val('a', format('select add_post_view(%s)::text', :s));
select pg_temp.chk('못 보는 글은 안 늘어남', (select view_count::text from posts where id = :s), '0');
select pg_temp.val('d', format('select add_post_view(%s)::text', :s));
select pg_temp.chk('볼 수 있으면 늘어남', (select view_count::text from posts where id = :s), '1');

-- 2. 관심 말머리
select pg_temp.chk('고르기', pg_temp.val('b', $$insert into tag_follows (board_id, tag) values ('qna', '양도') returning tag$$), '양도');
select pg_temp.chk('두 번 고르기 거절', pg_temp.val('b', $$insert into tag_follows (board_id, tag) values ('qna', '양도') returning tag$$), 'err:23505');
select pg_temp.chk('남의 이름으로 고르기 거절', pg_temp.val('b', $$insert into tag_follows (user_id, board_id, tag) values ('00000000-0000-0000-0000-00000000000a', 'qna', '양도') returning tag$$), 'err:42501');
select pg_temp.chk('로그아웃 고르기 거절', pg_temp.val('anon', $$insert into tag_follows (board_id, tag) values ('qna', '양도') returning tag$$), 'err:42501');
select pg_temp.chk('없는 게시판 거절', pg_temp.val('b', $$insert into tag_follows (board_id, tag) values ('nope', '양도') returning tag$$), 'err:23514');
select pg_temp.chk('남이 고른 것은 안 보임', pg_temp.val('a', 'select count(*)::text from tag_follows'), '0');
select pg_temp.val('a', $$insert into tag_follows (board_id, tag) values ('qna', '양도'), ('semusa', '기타') returning tag$$);
select pg_temp.val('d', $$insert into tag_follows (board_id, tag) values ('semusa', '기타') returning tag$$);
select pg_temp.val('e', $$insert into tag_follows (board_id, tag) values ('semusa', '기타') returning tag$$);
select pg_temp.post('a', 'qna', '양도') as q \gset
select pg_temp.chk('고른 말머리 새 글 알림', pg_temp.tags('b'), '1');
select pg_temp.chk('내 글은 알림 없음', pg_temp.tags('a'), '0');
select pg_temp.post('a', 'qna', '부가') as q2 \gset
select pg_temp.chk('다른 말머리는 알림 없음', pg_temp.tags('b'), '1');
select pg_temp.post('e', 'semusa', '기타') as s2 \gset
select pg_temp.chk('세무사 전용: 못 보는 회원은 알림 없음', pg_temp.tags('a'), '0');
select pg_temp.chk('세무사 전용: 운영자는 알림', pg_temp.tags('d'), '1');
select pg_temp.chk('세무사 전용: 쓴 사람은 알림 없음', pg_temp.tags('e'), '0');
select pg_temp.val('b', $$insert into user_blocks (blocked_id) values ('00000000-0000-0000-0000-00000000000a') returning 1$$);
select pg_temp.post('a', 'qna', '양도') as q3 \gset
select pg_temp.chk('차단한 회원 글은 알림 없음', pg_temp.tags('b'), '1');
delete from user_blocks;
select pg_temp.val('b', $$delete from tag_follows where tag = '양도' returning 1$$);
select pg_temp.post('a', 'qna', '양도') as q4 \gset
select pg_temp.chk('풀면 알림 없음', pg_temp.tags('b'), '1');
select pg_temp.chk('댓글 알림은 그대로(옛 글 1건 + 지금 1건)', pg_temp.val('b', format('insert into comments (post_id, body) values (%s, ''답'') returning ''ok''', :q)) || '/' || pg_temp.val('a', $$select count(*)::text from notifications where kind = 'comment' and comment_id is not null$$), 'ok/2');
select pg_temp.chk('채택 알림도 그대로', pg_temp.val('a', format('select accept_answer(max(id))::text from comments where post_id = %s', :q)) || '/' || pg_temp.val('b', $$select count(*)::text from notifications where kind = 'accepted'$$), '/1');
do $$ begin
  for i in 1..58 loop insert into tag_follows (user_id, board_id, tag) values ('00000000-0000-0000-0000-00000000000a', 'free', 't' || i); end loop;
end $$;
select pg_temp.chk('60개 넘으면 거절', pg_temp.val('a', $$insert into tag_follows (board_id, tag) values ('ai', '소식') returning tag$$), 'err:P0001');
select pg_temp.val('a', format('delete from posts where id = %s returning 1', :q));
select pg_temp.chk('글을 지우면 알림도 지움', pg_temp.tags('b'), '0');

-- 3. 세무사 표시
select pg_temp.chk('확인 안 된 회원이 켜도 꺼짐', pg_temp.val('b', $$update profiles set semusa_badge = true where id = auth.uid() returning semusa_badge::text$$), 'false');
select pg_temp.chk('하시는 일만 세무사로 바꿔 켜도 꺼짐', pg_temp.val('b', $$update profiles set role = '세무사', semusa_badge = true where id = auth.uid() returning semusa_badge::text$$), 'false');
select pg_temp.chk('확인된 세무사는 처음에 꺼짐', pg_temp.val('a', $$select semusa_badge::text from profiles where nickname = '세무사회원'$$), 'false');
select pg_temp.chk('확인된 세무사가 켬', pg_temp.val('e', $$update profiles set semusa_badge = true where id = auth.uid() returning semusa_badge::text$$), 'true');
select pg_temp.chk('남의 표시 못 끔', pg_temp.val('b', $$update profiles set semusa_badge = false where nickname = '세무사회원' returning 1$$), 'null');
select pg_temp.chk('닉네임을 바꿔도 남음', pg_temp.val('e', $$update profiles set nickname = '세무사님' where id = auth.uid() returning semusa_badge::text$$), 'true');
select pg_temp.val('d', $$select admin_semusa_decide('00000000-0000-0000-0000-00000000000e', false, '다시 확인')::text$$);
select pg_temp.chk('확인이 취소되면 꺼짐', (select semusa_badge::text from profiles where nickname = '세무사님'), 'false');
select pg_temp.val('d', $$select admin_semusa_decide('00000000-0000-0000-0000-00000000000e', true, '')::text$$);
select pg_temp.val('e', $$update profiles set semusa_badge = true where id = auth.uid() returning 1$$);
select pg_temp.chk('다시 확인되면 켤 수 있음', (select semusa_badge::text from profiles where nickname = '세무사님'), 'true');
select pg_temp.chk('하시는 일을 바꾸면 꺼짐', pg_temp.val('e', $$update profiles set role = '기타' where id = auth.uid() returning semusa_badge::text$$), 'false');
select pg_temp.chk('확인 기록도 지워짐', (select count(*)::text from semusa_checks where user_id = '00000000-0000-0000-0000-00000000000e'), '0');
update profiles set role = '세무사' where id = '00000000-0000-0000-0000-00000000000e';
insert into semusa_checks (user_id, status) values ('00000000-0000-0000-0000-00000000000e', 'verified');
update profiles set semusa_badge = true where id = '00000000-0000-0000-0000-00000000000e';

-- 4. 그림
select pg_temp.chk('버킷은 비공개·1MB·jpg', (select public::text || '/' || file_size_limit || '/' || allowed_mime_types[1] from storage.buckets where id = 'post-images'), 'false/1048576/image/jpeg');
select pg_temp.chk('내 폴더에 올리기', pg_temp.up('a', pg_temp.img('a', 1)), 'ok');
select pg_temp.chk('남의 폴더 거절', pg_temp.up('a', pg_temp.img('b', 1)), 'err:42501');
select pg_temp.chk('이상한 이름 거절', pg_temp.up('a', '00000000-0000-0000-0000-00000000000a/x.svg'), 'err:42501');
select pg_temp.chk('로그아웃 올리기 거절', pg_temp.up('anon', pg_temp.img('a', 2)), 'err:42501');
select pg_temp.chk('다른 버킷 거절', pg_temp.val('a', format('insert into storage.objects (bucket_id, name) values (null, %L) returning 1', pg_temp.img('a', 3))), 'err:42501');
select pg_temp.chk('붙이기 전에는 남이 못 봄', pg_temp.sees('b', pg_temp.img('a', 1)), '0/0');
select pg_temp.chk('내 글에 붙이기', pg_temp.attach('a', :f, pg_temp.img('a', 1)), 'ok');
select pg_temp.chk('글에 그림 수', (select image_count || '/' || (edited_at is null)::text from posts where id = :f), '1/true');
select pg_temp.chk('회원은 봄', pg_temp.sees('b', pg_temp.img('a', 1)), '1/1');
select pg_temp.chk('로그아웃은 표 거절', pg_temp.val('anon', 'select count(*)::text from post_images'), 'err:42501');
select pg_temp.chk('로그아웃은 파일 없음', pg_temp.val('anon', 'select count(*)::text from storage.objects'), '0');
select pg_temp.chk('같은 그림 두 번 거절', pg_temp.attach('a', :q2, pg_temp.img('a', 1)), 'err:23505');
select pg_temp.chk('남의 글에 붙이기 거절', pg_temp.attach('b', :f, pg_temp.img('b', 1)), 'err:42501');
select pg_temp.chk('남의 그림을 내 글에 붙이기 거절', pg_temp.attach('e', :s, pg_temp.img('a', 9)), 'err:42501');
select pg_temp.up('e', pg_temp.img('e', 1)); select pg_temp.attach('e', :s, pg_temp.img('e', 1));
select pg_temp.chk('세무사 전용 그림은 회원이 못 봄', pg_temp.sees('a', pg_temp.img('e', 1)), '0/0');
select pg_temp.chk('세무사 전용 그림을 운영자는 봄', pg_temp.sees('d', pg_temp.img('e', 1)), '1/1');
select pg_temp.attach('a', :f, pg_temp.img('a', i)) from generate_series(12, 14) i;
select pg_temp.chk('다섯째 그림 거절', pg_temp.attach('a', :f, pg_temp.img('a', 15)) || '/' || (select image_count from posts where id = :f), 'err:P0001/4');
select pg_temp.chk('경로 고치기 거절', pg_temp.val('a', format('update post_images set path = %L where post_id = %s returning 1', pg_temp.img('b', 1), :f)), 'err:42501');
select pg_temp.chk('순서 고치기', pg_temp.val('a', format('update post_images set position = 3 where path = %L returning position::text', pg_temp.img('a', 1))), '3');
select pg_temp.chk('남은 그림 못 지움', pg_temp.val('b', format('delete from post_images where post_id = %s returning 1', :f)) || '/' || pg_temp.val('b', format('delete from storage.objects where name = %L returning 1', pg_temp.img('a', 1))), 'null/null');
select pg_temp.chk('내 그림 빼기', pg_temp.val('a', format('delete from post_images where path = %L returning ''ok''', pg_temp.img('a', 14))), 'ok');
select pg_temp.chk('뺀 뒤 그림 수', (select image_count::text from posts where id = :f), '3');
select pg_temp.val('d', format('select admin_hide(%s, null, ''시험'')::text', :f));
select pg_temp.chk('가려진 글 그림: 남은 못 봄', pg_temp.sees('b', pg_temp.img('a', 1)), '0/0');
select pg_temp.chk('가려진 글 그림: 운영자는 봄', pg_temp.sees('d', pg_temp.img('a', 1)), '1/1');
select pg_temp.chk('가려진 글에는 못 붙임', pg_temp.attach('a', :f, pg_temp.img('a', 16)), 'err:42501');
select pg_temp.val('b', format('select add_post_view(%s)::text', :f));
select pg_temp.chk('가려진 글 조회수 그대로', (select view_count::text from posts where id = :f), '2');
select pg_temp.val('d', format('select admin_restore(%s, null)::text', :f));
select pg_temp.chk('되살리면 다시 보임', pg_temp.sees('b', pg_temp.img('a', 1)), '1/1');
select pg_temp.val('d', $$select admin_sanction('00000000-0000-0000-0000-00000000000b', 'write_ban', 1, '시험')::text$$);
select pg_temp.chk('글쓰기 제한 중 올리기 거절', pg_temp.up('b', pg_temp.img('b', 1)), 'err:42501');
insert into storage.objects (bucket_id, name) select 'post-images', pg_temp.img('a', i) from generate_series(100, 138) i;
select pg_temp.chk('하루 40장 넘으면 거절', pg_temp.up('a', pg_temp.img('a', 200)), 'err:42501');
select pg_temp.chk('내 파일 지우기', pg_temp.val('a', format('delete from storage.objects where name = %L returning ''ok''', pg_temp.img('a', 138))), 'ok');
select pg_temp.chk('운영자는 남의 파일 지움', pg_temp.val('d', format('delete from storage.objects where name = %L returning ''ok''', pg_temp.img('a', 137))), 'ok');
select pg_temp.val('a', format('delete from posts where id = %s returning 1', :f));
select pg_temp.chk('글을 지우면 그림 줄도 지움', (select count(*)::text from post_images where post_id = :f), '0');

-- 5. 탈퇴: 표시·고른 말머리·그림 줄이 함께 지워진다
select pg_temp.chk('세무사 회원 탈퇴', pg_temp.val('e', 'select delete_my_account()::text'), '');
select pg_temp.chk('탈퇴 뒤 남은 것 없음', (select (select count(*) from profiles where id::text like '%e') || '/' || (select count(*) from tag_follows where user_id::text like '%e') || '/' || (select count(*) from post_images)), '0/0/0');

\o
select ok, name from t_result where not ok;
select '통과 ' || count(*) filter (where ok) || ' / 실패 ' || count(*) filter (where not ok) from t_result;
