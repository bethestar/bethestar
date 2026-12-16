// lawGoKr.ts 같은 서버 코드를 Next.js 밖(node 스크립트)에서 불러올 때 쓰는 모듈 해석 보정.
// - "next/cache" 는 ESM 에서 확장자 없이 못 찾으므로 next/cache.js 로
// - "next/server" 도 같은 이유로 next/server.js 로
// - 확장자 없는 상대 경로("./lawStore")는 .ts 를 붙여서
// - "server-only" 는 빈 모듈로 (스크립트는 서버에서만 돈다)
// 사용: node --import ./scripts/lib/next-node-hooks.mjs --experimental-strip-types 스크립트.mts
import { register } from "node:module";

register(
  "data:text/javascript," +
    encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec === "next/cache") return next("next/cache.js", ctx);
  if (spec === "next/server") return next("next/server.js", ctx);
  const rel = spec.startsWith("./") || spec.startsWith("../");
  if (rel && !spec.split("/").pop().includes(".") && ctx.parentURL && ctx.parentURL.endsWith(".ts")) {
    try {
      return await next(spec + ".ts", ctx);
    } catch {}
  }
  if (spec === "server-only") return { url: "data:text/javascript,export{}", shortCircuit: true };
  return next(spec, ctx);
}`),
  import.meta.url,
);
