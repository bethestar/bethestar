"use client";

import { useState } from "react";
import BizStatusTool from "./BizStatusTool";
import NpsSearch from "./NpsSearch";

const TABS = [
  { id: "status", label: "상태 일괄조회" },
  { id: "nps", label: "국민연금 사업장 찾기" },
] as const;

export default function BizTabs() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("status");
  return (
    <div>
      <div role="tablist" aria-label="조회 종류" className="mb-5 flex gap-1 border-b border-gray-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tab === t.id ? "border-brand-600 text-brand-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* 두 탭 모두 그려 두고 숨겨서, 탭을 오가도 입력·결과가 남는다 */}
      <div role="tabpanel" id="panel-status" aria-labelledby="tab-status" hidden={tab !== "status"}>
        <BizStatusTool />
      </div>
      <div role="tabpanel" id="panel-nps" aria-labelledby="tab-nps" hidden={tab !== "nps"}>
        <NpsSearch />
      </div>
    </div>
  );
}
