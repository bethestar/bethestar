// 로고·하단 "홈"을 누르면 화면에 남은 상태(검색창 검색어·분야, 홈 게시판 탭 등)를 처음으로 되돌린다.
// 이미 홈(/)에 있어 주소가 그대로여도 되돌리도록, 주소 변화 대신 이 신호를 보낸다.
export const HOME_RESET_EVENT = "semuin:home-reset";

export function resetHome() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(HOME_RESET_EVENT));
  // 이미 홈에 있으면 Next.js가 화면을 다시 그리지 않으므로 맨 위로 직접 올린다.
  if (window.location.pathname === "/") window.scrollTo({ top: 0 });
}
