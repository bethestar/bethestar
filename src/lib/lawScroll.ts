/**
 * 법령 본문의 화면 밖 조문은 content-visibility:auto 로 그리기를 건너뛰고 추정 높이로만 자리를 잡는다(globals.css .law-article).
 * 그래서 먼 조문으로 한 번에 옮기면, 옮긴 뒤 주변 조문이 실제 높이로 그려지며 목표 조문이 수백 px 밀린다
 * (2026-12-20 실측: 폰 목차 −204px, PC 목차 −461px).
 * 옮긴 뒤 목표 조문이 제자리(scroll-margin-top)에 올 때까지 몇 프레임 동안 다시 맞춘다. 사용자가 손으로 스크롤하면 바로 멈춘다.
 */
export function settleAnchor(el: HTMLElement, opts: { smooth?: boolean; holdMs?: number } = {}) {
  // holdMs: 이 시간 동안은 제자리여도 계속 지켜본다. 새로 연 화면은 위쪽 내용(부칙·칩·글꼴)이 늦게 붙어,
  // 한 번 맞춘 뒤에도 수천 px 밀린다(2026-12-23 실측: 법인세법 시행규칙 제48조 +3,200px).
  const until = opts.holdMs ? performance.now() + opts.holdMs : 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const t of ["wheel", "touchstart", "keydown", "mousedown"]) window.removeEventListener(t, stop, true);
  };
  for (const t of ["wheel", "touchstart", "keydown", "mousedown"]) window.addEventListener(t, stop, { capture: true, passive: true });

  let frames = 0;
  let still = 0;
  const tick = () => {
    if (stopped) return;
    const want = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    const off = el.getBoundingClientRect().top - want;
    if (Math.abs(off) > 2) {
      still = 0;
      el.scrollIntoView({ block: "start" });
    } else still++;
    // 두 프레임 연속 제자리면 끝. 아무리 길어도 40프레임(약 0.7초)에서 멈춘다.
    if (until ? performance.now() >= until : still >= 2 || ++frames >= 40) return stop();
    requestAnimationFrame(tick);
  };

  if (!opts.smooth) {
    requestAnimationFrame(tick);
    return;
  }
  // 부드러운 스크롤은 끝난 뒤 맞춘다. scrollend 를 모르는 브라우저는 시간으로 기다린다.
  let started = false;
  const go = () => {
    if (started) return;
    started = true;
    window.removeEventListener("scrollend", go);
    requestAnimationFrame(tick);
  };
  window.addEventListener("scrollend", go, { once: true });
  setTimeout(go, 1200);
}
