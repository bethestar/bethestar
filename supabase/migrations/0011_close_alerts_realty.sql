-- 세무인: 기한 알림 대상에 "부동산 보유"(realty) 추가 — 재산세(지방세법 제115조 제1항)·종합부동산세(종합부동산세법 제16조)
-- Supabase 대시보드 > SQL Editor 에 붙여 넣고 Run 한다(한 번만, 0009 다음. 0010은 회원 전용 글 PR #120 몫).
alter table public.close_alert_subs drop constraint if exists close_alert_subs_who_check;
alter table public.close_alert_subs
  add constraint close_alert_subs_who_check
  check (who <@ array['employer', 'corp', 'individual', 'realty']::text[]);
