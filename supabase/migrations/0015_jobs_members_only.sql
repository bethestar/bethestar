-- 세무인 커뮤니티: 구인·구직 게시판은 글 목록(제목)까지 회원만
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0010 다음. 다시 돌려도 결과는 같다).
--
-- 0010 에서는 모든 게시판의 글 목록(제목·글쓴이·숫자)을 로그아웃(anon)도 읽었다.
-- 이제 board_id 'jobs' 글은 로그인한 회원만 읽는다. 로그아웃이면 목록·인기글·검색·조문별 Q&A 어디에도 나오지 않는다.
-- 댓글·추천은 0010 에서 이미 회원만이고, post_refs 읽기는 posts 읽기 규칙을 따르므로 함께 막힌다.
-- 쟁점: 「직업안정법」 제2조의2제8호·제23조(직업정보제공사업 신고), 고용노동부 해석 노동시장기구과-157(2004.2.18).

drop policy if exists "posts read" on public.posts;
create policy "posts read" on public.posts for select
  using (
    (board_id <> 'semusa' or public.is_semusa())
    and (board_id <> 'jobs' or auth.uid() is not null)
  );
