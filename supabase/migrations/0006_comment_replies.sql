-- 세무인 커뮤니티: 댓글에 답글(한 단)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 0001 다음).
-- 이미 있는 댓글은 parent_id 가 비어 있어 그대로 "댓글"로 남는다.

alter table public.comments
  add column if not exists parent_id bigint references public.comments (id) on delete cascade;
create index if not exists comments_parent on public.comments (parent_id);

-- 답글은 한 단까지만: 답글에 답글을 달면 그 답글이 달린 댓글 아래로 붙인다.
-- 다른 글의 댓글을 부모로 고르면 거절한다.
create or replace function public.on_comment_before_insert()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  p_post bigint;
  p_parent bigint;
begin
  if new.parent_id is null then
    return new;
  end if;
  select c.post_id, c.parent_id into p_post, p_parent
    from public.comments c where c.id = new.parent_id;
  if not found or p_post <> new.post_id then
    raise exception 'parent comment not in this post';
  end if;
  if p_parent is not null then
    new.parent_id := p_parent;
  end if;
  return new;
end;
$$;
drop trigger if exists comments_before_insert on public.comments;
create trigger comments_before_insert before insert on public.comments
  for each row execute function public.on_comment_before_insert();
