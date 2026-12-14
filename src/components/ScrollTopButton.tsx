"use client";

import { useEffect, useState } from "react";

/** 스크롤을 멈추고 이 시간이 지나면 버튼을 숨긴다 (ms) */
const IDLE_HIDE_MS = 2500;
/** 이만큼 내려왔을 때만 보인다 (px) */
const MIN_SCROLL = 400;

/**
 * 맨 위로 가는 동그란 버튼. 가만히 있을 때는 안 보이고, 스크롤을 움직이면 나타났다가 멈추면 사라진다.
 * 폰: 하단 탭바 위 가운데 (오른쪽 아래는 커뮤니티 글쓰기 버튼 자리), PC: 오른쪽 아래.
 * 삼성 인터넷은 스크롤할 때 자체 맨 위로 버튼을 띄워 겹치므로, 그 브라우저(UA "SamsungBrowser")에서는 그리지 않는다.
 */
export default function ScrollTopButton() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (/SamsungBrowser/i.test(navigator.userAgent)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const far = window.scrollY > MIN_SCROLL;
      setShow(far);
      clearTimeout(timer);
      if (far) timer = setTimeout(() => setShow(false), IDLE_HIDE_MS);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);

  return (
    <button
      type="button"
      aria-label="맨 위로"
      tabIndex={show ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={`fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 z-40 inline-flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full border border-gray-200 bg-white/95 text-gray-600 shadow-lg shadow-gray-900/10 backdrop-blur transition-all duration-200 hover:text-brand-700 lg:bottom-10 lg:left-auto lg:right-10 lg:translate-x-0 ${
        show ? "opacity-100" : "pointer-events-none translate-y-2 opacity-0"
      }`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6">
        <path d="M6 5h12M7 15l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
