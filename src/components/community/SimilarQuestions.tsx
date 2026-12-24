"use client";

import { useEffect, useState } from "react";
import type { SimilarQuestion } from "@/app/api/similar-questions/route";
import { ANSWER_LABEL } from "@/lib/communityShared";
import { questionKeywords } from "@/lib/similarQuestions";

/** 질문 제목을 쓰는 동안 비슷한 기존 질문을 제목 칸 아래에 보인다. 쓰던 글이 남도록 새 탭으로 연다. 찾지 못하면 아무것도 보이지 않는다 */
export default function SimilarQuestions({ title }: { title: string }) {
  const key = questionKeywords(title).join(" ");
  const [found, setFound] = useState<{ key: string; items: SimilarQuestion[] }>({ key: "", items: [] });

  useEffect(() => {
    if (!key) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/similar-questions?q=${encodeURIComponent(key)}`, { signal: ctl.signal });
        if (res.ok) setFound({ key, items: (await res.json()).items ?? [] });
      } catch {
        // 못 찾아도 질문은 그대로 쓸 수 있다
      }
    }, 500);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [key]);

  // 다음 결과가 올 때까지 앞 결과를 그대로 두어 화면이 깜빡이지 않게 한다
  if (!key || !found.items.length) return null;
  return (
    <div className="mt-2 rounded-lg bg-gray-50 px-4 py-3" role="status">
      <p className="text-[13px] font-semibold text-gray-700">비슷한 질문이 있어요</p>
      <ul className="mt-1">
        {found.items.map((p) => (
          <li key={p.id}>
            <a href={`/community/qna/${p.id}`} target="_blank" rel="noopener" className="flex items-baseline gap-2 py-1 text-sm text-gray-900 hover:text-brand-700">
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              {p.answer && <span className={`shrink-0 text-xs ${p.answer === "accepted" ? "font-semibold text-brand-700" : "text-gray-500"}`}>{ANSWER_LABEL[p.answer]}</span>}
              <span className="sr-only">(새 탭)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
