"use client";

import { useEffect, useState, type ReactNode } from "react";
import { HOME_RESET_EVENT } from "@/lib/homeReset";

/** 홈 "세무 소식" 탭. 탭 내용은 서버에서 모두 만들어 두고(각자 불러오는 중 표시), 고른 탭만 보인다. */
export default function NewsTabs({ tabs }: { tabs: { label: string; panel: ReactNode }[] }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const reset = () => setActive(0);
    window.addEventListener(HOME_RESET_EVENT, reset);
    return () => window.removeEventListener(HOME_RESET_EVENT, reset);
  }, []);
  return (
    <div>
      <div role="tablist" aria-label="세무 소식" className="mt-3 flex gap-4 border-b border-gray-100">
        {tabs.map((t, i) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={`-mb-px border-b-2 pb-2 text-[15px] font-bold ${
              i === active ? "border-brand-600 text-brand-600" : "border-transparent text-gray-500 hover:text-gray-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={t.label} role="tabpanel" hidden={i !== active}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
