-- 회원 탈퇴: 로그인한 본인 계정을 지운다.
-- auth.users 를 지우면 profiles → posts·comments·post_likes 가 on delete cascade 로 함께 지워진다.
-- (개인정보 처리방침 "파기" 항목: 탈퇴 즉시 삭제)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
