"use client";

import { useEffect } from "react";
import { markAllRead } from "./actions";

/** 알림 화면을 열면 모두 읽음으로 바꾸고, 상단 종 숫자를 바로 다시 세게 한다 */
export default function MarkSeen() {
  useEffect(() => {
    markAllRead().then(() => window.dispatchEvent(new Event("semuin:notifications")));
  }, []);
  return null;
}
