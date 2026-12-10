-- 법령 본문 영구 저장소 (src/lib/lawStore.ts).
-- 비공개 버킷이라 공개 키로는 읽거나 쓸 수 없다. 서버만 SUPABASE_SECRET_KEY 로 접근한다(정책 불필요).
insert into storage.buckets (id, name, public)
values ('law-docs', 'law-docs', false)
on conflict (id) do nothing;
