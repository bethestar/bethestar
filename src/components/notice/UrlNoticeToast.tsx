"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Toast from "./Toast";

/**
 * 주소의 ?notice= 값을 보고 한 번만 안내를 띄운다.
 * 가입 인증(/auth/confirm)·카카오 첫 로그인(/auth/callback)·탈퇴가 이 값을 붙여 보낸다.
 * 띄운 뒤에는 주소에서 notice를 지워 새로고침해도 다시 뜨지 않게 한다.
 */
const MESSAGES: Record<string, string> = {
  joined: "가입이 완료되었습니다. 자동로그인 되었습니다.",
  bye: "탈퇴가 끝났어요. 그동안 이용해 주셔서 고맙습니다.",
  password: "비밀번호가 변경되었습니다.",
};

export default function UrlNoticeToast() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const key = params.get("notice") ?? (params.get("bye") === "1" ? "bye" : null);
  const [message, setMessage] = useState<string | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  // 주소에 새 notice가 붙으면 그때 한 번 안내를 띄운다(렌더 중 상태 갱신: 효과 안 setState 피함)
  if (key !== seen) {
    setSeen(key);
    if (key && MESSAGES[key]) setMessage(MESSAGES[key]);
  }

  useEffect(() => {
    if (!key || !MESSAGES[key]) return;
    const rest = new URLSearchParams(params.toString());
    rest.delete("notice");
    rest.delete("bye");
    const qs = rest.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [key, params, pathname, router]);

  const close = useCallback(() => setMessage(null), []);
  return message ? <Toast message={message} onClose={close} /> : null;
}
