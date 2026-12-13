-- 세무인 회원 프로필 사진
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run 한다(한 번만, 여러 번 돌려도 같은 결과).
-- 사진은 Storage 버킷 avatars 의 "<회원 id>/<파일>" 에 두고, profiles 에는 그 경로만 적는다.
-- 경로만 적게 해서, API 를 직접 불러도 다른 사이트 주소(추적용 이미지 등)를 넣을 수 없게 한다.
-- (0010 은 세무사 전용 게시판 PR 이 쓰므로 0012 로 둔다)

alter table public.profiles add column if not exists avatar_path text;
alter table public.profiles drop constraint if exists profiles_avatar_path_own;
alter table public.profiles add constraint profiles_avatar_path_own
  check (avatar_path is null or (avatar_path like id::text || '/%' and length(avatar_path) <= 200));

-- 공개 버킷: 사진 주소만 알면 누구나 볼 수 있다(프로필 사진이므로). 1MB, jpg·png·webp 만.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 본인 폴더(<회원 id>/)에만 올리고·바꾸고·지우고·목록을 볼 수 있다
drop policy if exists "avatars select own" on storage.objects;
create policy "avatars select own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars insert own" on storage.objects;
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars update own" on storage.objects;
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
