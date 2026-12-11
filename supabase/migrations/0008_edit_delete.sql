-- 세무인 커뮤니티: 글·댓글 수정·삭제
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0007 다음).
-- - 글·댓글을 고치면 edited_at 에 시각을 남겨 "(수정됨)"으로 보인다.
-- - 답글이 달린 댓글을 지우면 답글은 남기고 "삭제된 댓글입니다."로 바꾼다(deleted = true, 본문도 지움).
--   답글이 없는 댓글은 그대로 지운다(화면 쪽에서 고른다).

alter table public.posts add column if not exists edited_at timestamptz;
alter table public.comments add column if not exists edited_at timestamptz;
alter table public.comments add column if not exists deleted boolean not null default false;

-- 글 고침 표시
create or replace function public.on_post_update()
returns trigger
language plpgsql
as $$
begin
  if new.title is distinct from old.title or new.body is distinct from old.body or new.tag is distinct from old.tag then
    new.edited_at := now();
  end if;
  if new.board_id <> 'qna' then new.tag := null; end if;
  return new;
end;
$$;
drop trigger if exists posts_before_update on public.posts;
create trigger posts_before_update before update on public.posts
  for each row execute function public.on_post_update();

-- 댓글 고침·삭제 표시
create or replace function public.on_comment_update()
returns trigger
language plpgsql
as $$
begin
  if old.deleted then
    raise exception 'comment already deleted';
  end if;
  if new.deleted then
    new.body := '삭제된 댓글입니다.';
    return new;
  end if;
  if new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists comments_before_update on public.comments;
create trigger comments_before_update before update on public.comments
  for each row execute function public.on_comment_update();

-- 댓글 수정은 본인만, 본문·삭제 표시만
revoke update on public.comments from anon, authenticated;
grant update (body, deleted) on public.comments to authenticated;
drop policy if exists "comments update own" on public.comments;
create policy "comments update own" on public.comments for update to authenticated
  using (auth.uid() = author_id) with check (auth.uid() = author_id);
