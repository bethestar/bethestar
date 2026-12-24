import "server-only";
import { gzipSync, gunzipSync } from "node:zlib";
import { AsyncResource } from "node:async_hooks";
import { after } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// 법령 본문 영구 저장소 (Supabase Storage, 서울 리전).
// 법제처에서 받아 파싱한 결과를 법령마다 파일 하나(gzip JSON)로 둔다.
// Next.js 데이터 캐시는 배포할 때마다 비어서 배포 직후 첫 방문이 느렸다(2026-12-10 실측: 법령 펼침 첫 요청 1.4~2.4초).
// 이 저장소는 배포와 상관없이 남으므로, 법제처는 하루 한 번 새 판을 받을 때만 부른다.
//
// 설정: Vercel 서버 전용 환경변수 SUPABASE_SECRET_KEY (Supabase → Project Settings → API Keys 의 secret key).
// 브라우저에 보내면 안 되는 값이라 NEXT_PUBLIC_ 을 붙이지 않는다. 없으면 이 저장소를 건너뛰고 예전 방식대로 동작한다.
// 버킷: supabase/migrations/0003_law_store.sql 의 비공개 버킷 law-docs.

const BUCKET = "law-docs";
/** 저장 형식이 바뀌면 올린다 (옛 파일은 자연히 무시되고 새로 저장된다). */
const FORMAT = "v1";

let client: SupabaseClient | null | undefined;
function storage() {
  if (client === undefined) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    // 붙여넣다 줄바꿈·공백이 섞이면 요청 헤더가 깨진다(2026-12-10 운영에서 발생). 키에는 공백이 없으므로 모두 뺀다.
    const key = (process.env.SUPABASE_SECRET_KEY ?? "").replace(/\s+/g, "");
    client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  }
  return client?.storage.from(BUCKET) ?? null;
}

export function lawStoreConfigured(): boolean {
  return storage() !== null;
}

const path = (key: string) => `${FORMAT}/${key}.json.gz`;

/** 오류 문구에 키 값이 섞여 나오는 경우가 있어(헤더 오류 등) 로그에 남기기 전에 가린다. */
function safeMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/sb_secret_[A-Za-z0-9_\-\s]*/g, "sb_secret_***").replace(/eyJ[A-Za-z0-9_\-.]+/g, "***");
}

/** 저장된 값과 저장 시각. 없거나 읽지 못하면 null. */
export async function readStored<T>(key: string): Promise<{ savedAt: number; value: T } | null> {
  const s = storage();
  if (!s) return null;
  try {
    const { data, error } = await s.download(path(key));
    if (error || !data) return null;
    const parsed = JSON.parse(gunzipSync(Buffer.from(await data.arrayBuffer())).toString("utf8")) as { savedAt: number; value: T };
    return typeof parsed?.savedAt === "number" ? parsed : null;
  } catch (err) {
    console.error("[lawStore] read failed:", key, safeMessage(err));
    return null;
  }
}

export async function writeStored<T>(key: string, value: T): Promise<void> {
  const s = storage();
  if (!s) return;
  try {
    await upload(s, key, value);
  } catch (err) {
    console.error("[lawStore] write failed:", key, safeMessage(err));
  }
}

/** 저장한 파일을 지운다 (없는 이름은 지나간다). */
export async function removeStored(keys: string[]): Promise<void> {
  const s = storage();
  if (!s) return;
  for (let i = 0; i < keys.length; i += 100) {
    const { error } = await s.remove(keys.slice(i, i + 100).map(path));
    if (error) console.error("[lawStore] remove failed:", safeMessage(error));
  }
}

async function upload<T>(s: NonNullable<ReturnType<typeof storage>>, key: string, value: T): Promise<void> {
  const body = gzipSync(Buffer.from(JSON.stringify({ savedAt: Date.now(), value }), "utf8"));
  const { error } = await s.upload(path(key), body, { upsert: true, contentType: "application/gzip" });
  if (error) console.error("[lawStore] write failed:", key, safeMessage(error));
}

/**
 * 요청·페이지 그리기와 분리된 실행. 모듈을 읽을 때(어느 요청에도 속하지 않은 때)의 실행 문맥에 묶어 둔다.
 * 페이지를 미리 만드는(ISR) 중에 저장용 fetch 가 그 페이지 문맥에서 돌면 Next.js 가 페이지를 동적으로 바꿔 버린다
 * (2026-12-10 운영: /tax/corporate-tax/law 만 cache-control private·no-store 로 매번 새로 그려짐).
 */
const detached = AsyncResource.bind((fn: () => void) => fn());

/** 응답을 보낸 뒤에 할 일. 요청 밖(빌드·데이터 캐시 함수 안)이라 after 를 못 쓰면 요청과 분리해 뒤에서 돌린다. */
export function later(task: () => Promise<unknown>): void {
  const run = () => task().catch((err) => console.error("[lawStore] background task failed:", safeMessage(err)));
  try {
    after(run);
  } catch {
    let done: Promise<unknown> = Promise.resolve();
    detached(() => {
      done = new Promise((resolve) => setTimeout(() => void run().then(resolve), 0));
    });
    // Vercel 에서는 응답을 보낸 뒤 함수가 멈출 수 있어 끝날 때까지 기다려 달라고 알린다(@vercel/functions 의 waitUntil 과 같은 경로).
    type Ctx = { get?: () => { waitUntil?: (p: Promise<unknown>) => void } | undefined } | undefined;
    const g = globalThis as unknown as Record<symbol, Ctx>;
    const ctx = (g[Symbol.for("@next/request-context")] ?? g[Symbol.for("@vercel/request-context")])?.get?.();
    ctx?.waitUntil?.(done);
  }
}
