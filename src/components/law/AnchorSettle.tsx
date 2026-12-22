"use client";

import { useEffect } from "react";
import { settleAnchor } from "@/lib/lawScroll";

/**
 * 본문 안 "#조문" 링크(PC 목차, 조문 제목, 펼친 상자의 "이 조문으로 이동" 등)를 누른 뒤
 * 목표 조문이 제자리에 오게 다시 맞춘다. 화면 밖 조문을 추정 높이로 두기 때문이다(lib/lawScroll.ts).
 * 주소에 #조문이 붙은 채 새로 열었을 때도 그 조문으로 옮긴다. 본문이 늦게 도착해(스트리밍) 브라우저가 조문을 못 찾고 맨 위에 멈추기 때문이다.
 */
export default function AnchorSettle() {
  useEffect(() => {
    let id = "";
    try {
      id = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return; // 깨진 주소
    }
    if (!id) return;
    let tries = 0;
    let timer = 0;
    const go = () => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ block: "start" });
        settleAnchor(el, { holdMs: 5000 });
      } else if (tries++ < 40) timer = window.setTimeout(go, 100);
    };
    // 상단 고정 영역 높이(--law-sticky-bottom)가 잡힌 뒤 옮긴다
    timer = window.setTimeout(go, 50);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href^='#']");
      const id = a ? decodeURIComponent(a.getAttribute("href")!.slice(1)) : "";
      if (!id) return;
      // 브라우저 기본 이동이 끝난 다음 프레임에 맞춘다
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) settleAnchor(el);
      });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
