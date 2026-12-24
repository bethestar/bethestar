import { AsyncLocalStorage } from "node:async_hooks";

// 법제처(law.go.kr) 호출 대기줄. 서버 인스턴스마다 동시에 MAX_CONCURRENT 건만 보내고, 급한 순서대로 꺼낸다.
//   user    : 사용자가 화면에서 기다리는 호출 (기본값)
//   scan    : 조세심판원 여러 낱말 검색의 본문 확인(최대 200건). 다른 칸이 먼저 나오게 뒤로 보낸다.
//   refresh : 하루 지난 저장본을 뒤에서 새로 받는 일. 한꺼번에 수백 건이 쌓인다.
// 예전에는 온 순서대로 한 줄에 세워, 법령 187개 갱신이 앞에 쌓이면 검색이 1분 가까이 멈췄다 (2026-12-24 운영 실측·재현).

export type DrfLane = "user" | "scan" | "refresh";

const LANES: readonly DrfLane[] = ["user", "scan", "refresh"];
const MAX_CONCURRENT = 3;
/** 줄마다 동시에 쓸 수 있는 자리. 보낸 호출은 되돌릴 수 없으므로 뒤쪽 줄이 자리를 다 차지하지 못하게 남겨 둔다. */
const LANE_MAX: Record<DrfLane, number> = { user: MAX_CONCURRENT, scan: MAX_CONCURRENT, refresh: 2 };

const lane = new AsyncLocalStorage<DrfLane>();
const waiting: Record<DrfLane, (() => void)[]> = { user: [], scan: [], refresh: [] };
const active: Record<DrfLane, number> = { user: 0, scan: 0, refresh: 0 };

/** run 안에서 부르는 법제처 호출을 모두 이 줄에 세운다. */
export function inLane<T>(name: DrfLane, run: () => Promise<T>): Promise<T> {
  return lane.run(name, run);
}

function pump(): void {
  for (const name of LANES) {
    while (waiting[name].length && active.user + active.scan + active.refresh < MAX_CONCURRENT && active[name] < LANE_MAX[name]) {
      active[name]++;
      waiting[name].shift()!();
    }
  }
}

/** 자리가 나면 run 을 실행한다. */
export async function withSlot<T>(run: () => Promise<T>): Promise<T> {
  const name = lane.getStore() ?? "user";
  await new Promise<void>((start) => {
    waiting[name].push(start);
    pump();
  });
  try {
    return await run();
  } finally {
    active[name]--;
    pump();
  }
}
