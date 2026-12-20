"use client";

import FirstVisitGuide from "@/components/guide/FirstVisitGuide";
import { YEAREND_CHAPTERS } from "./YearendScenes";

/** 연말정산 도우미에 처음 온 브라우저에만 한 줄 안내, 끈 뒤에는 작은 "사용법 다시 보기" 버튼. 시연은 홈 첫 방문 시연과 같은 창. */
export default function YearendGuide() {
  return (
    <FirstVisitGuide
      storageKey="semuin-yearend-guide-seen-v1"
      lead="처음이세요?"
      textPc="일정 보기부터 직원 체크·안내 문구 복사까지 "
      text="사용법을 시연으로 보여 드려요."
      replayLabel="사용법 다시 보기"
      dialogTitle="연말정산 도우미 사용법"
      chapters={YEAREND_CHAPTERS}
    />
  );
}
