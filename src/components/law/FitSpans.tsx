"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * 선을 그리는 상자 안 글자 조각(data-fw: 원문 조각 폭 px)이 화면 글꼴 때문에 원문보다 넓으면
 * 그 폭에 맞게 가로로 줄인다 — 글자가 칸 선을 넘거나 옆 글자와 겹치지 않게.
 * 많이 좁으면 글자 사이를 조금 띄워(글자 크기의 15%까지) 원문 폭에 가깝게 한다 — 다음 조각과 사이가 벌어져 보이지 않게.
 */
export default function FitSpans({ className, style, children }: { className?: string; style?: React.CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      for (const span of el.querySelectorAll<HTMLElement>("[data-fw]")) {
        span.style.transform = "";
        span.style.letterSpacing = "";
        const want = Number(span.dataset.fw);
        const have = span.getBoundingClientRect().width;
        if (want > 0 && have > want * 1.03) {
          span.style.transformOrigin = "left center";
          span.style.transform = `scaleX(${Math.max(0.6, want / have).toFixed(3)})`;
        } else if (want > 0 && have < want * 0.95) {
          const n = (span.textContent ?? "").length;
          const size = parseFloat(getComputedStyle(span).fontSize) || 13;
          if (n >= 3) span.style.letterSpacing = `${Math.min((want - have) / n, size * 0.15).toFixed(2)}px`;
        }
      }
    };
    fit();
    // 웹 글꼴이 늦게 들어오면 폭이 바뀐다
    document.fonts?.ready.then(fit).catch(() => {});
  }, []);
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}
