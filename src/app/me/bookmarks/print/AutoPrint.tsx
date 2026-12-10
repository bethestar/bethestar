"use client";

import { useEffect } from "react";

/** 즐겨찾기에서 "선택한 조문 인쇄"로 들어오면 화면이 그려진 뒤 인쇄 창을 한 번 연다. */
export default function AutoPrint() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return null;
}
