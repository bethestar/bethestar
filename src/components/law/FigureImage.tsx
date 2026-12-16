"use client";

import { useState } from "react";

/**
 * 법제처 원본 산식 이미지. 이미지 속 글자는 분수선이 빠지고 순서가 바뀌어 오므로(법인세법 시행규칙 제45조 등) 글로 풀지 않고 이미지를 그대로 보여 준다.
 * API 는 http://www.law.go.kr/flDownload.do 를 주지만 https …/LSW/flDownload.do 가 리다이렉트 없이 바로 온다
 * (2026-12 노트북 확인: GIF, 다른 사이트에서 불러도 200, 차단 헤더 없음).
 * 폰에서는 폭에 맞춰 줄어 큰 식(법인세법 시행규칙 제66조, 부가가치세법 시행령 제8조 표)은 글자가 작아지므로
 * 누르면 원래 크기로 바꿔 옆으로 밀어 볼 수 있게 한다. 새 탭으로 열면 법제처가 파일 내려받기로 보내서 그렇게 하지 않는다.
 */
export default function FigureImage({ seq, alt }: { seq: string; alt: string }) {
  const [full, setFull] = useState(false);
  return (
    <figure className="my-3 rounded-xl border border-brand-100 bg-brand-50/60 px-3 py-3 sm:px-4">
      <figcaption className="mb-2 text-[11px] font-semibold tracking-wide text-brand-700">계산식</figcaption>
      <div className="overflow-x-auto rounded-md bg-white p-2 ring-1 ring-gray-200">
        <button
          type="button"
          onClick={() => setFull((v) => !v)}
          className={`block ${full ? "w-max cursor-zoom-out" : "mx-auto w-full cursor-zoom-in"}`}
          aria-label={full ? "화면 폭에 맞춰 보기" : "원래 크기로 보기"}
        >
          {/* 법제처 원본 이미지 크기 그대로(작은 GIF)라 next/image 최적화가 필요 없다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://www.law.go.kr/LSW/flDownload.do?flSeq=${encodeURIComponent(seq)}`}
            alt={alt}
            loading="lazy"
            className={full ? "h-auto max-w-none" : "mx-auto h-auto max-w-full"}
          />
        </button>
      </div>
      <p className="mt-1.5 text-[11px] text-gray-400">
        국가법령정보센터 원문 이미지<span className="print:hidden"> · 눌러서 {full ? "화면에 맞추기" : "크게 보기"}</span>
      </p>
    </figure>
  );
}
