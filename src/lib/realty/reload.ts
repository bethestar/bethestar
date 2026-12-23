"use client";

import { useSyncExternalStore } from "react";
import { clearRemoteCache } from "./remote";
import { clearVworldCache } from "./vworld";

/**
 * 주소 검색창의 "조회" 단추·Enter. 누를 때마다 브라우저에 기억해 둔 응답(공시가격·건축물대장·실거래가)을 버리고
 * 번호를 하나 올린다. 이 번호를 쓰는 화면(useDetail 등)은 같은 필지라도 처음부터 다시 받는다.
 */
let version = 0;
const listeners = new Set<() => void>();

export function refreshRealty() {
  clearRemoteCache();
  clearVworldCache();
  version++;
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** 조회를 누른 횟수. 불러오는 effect 의 의존값에 넣는다. */
export function useRealtyReload(): number {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
