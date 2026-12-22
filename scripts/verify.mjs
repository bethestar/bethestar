#!/usr/bin/env node
// 머지 전 검증: tsc → lint → build 를 차례로 돌리고, 모두 통과하면
// 현재 커밋(HEAD)을 .claude/verified.txt 에 적는다.
// .claude/hooks/merge-guard.mjs 가 PR 머지 직전에 이 기록을 확인한다.
// 사용: npm run verify   (Windows PowerShell: npm.cmd run verify)
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd) =>
  spawnSync(cmd, { cwd: root, stdio: "inherit", shell: true }).status === 0;
const out = (cmd) =>
  spawnSync(cmd, { cwd: root, encoding: "utf8", shell: true }).stdout.trim();

const dirty = out("git status --porcelain --untracked-files=no");
if (dirty) {
  console.error("[verify] 커밋하지 않은 변경이 있습니다. 커밋한 뒤 다시 실행하세요.\n" + dirty);
  process.exit(1);
}

const steps = [
  ["타입 검사", "npx tsc --noEmit"],
  ["린트", "npm run lint"],
  ["빌드", "npm run build"],
];
for (const [name, cmd] of steps) {
  console.log(`\n[verify] ${name}: ${cmd}`);
  if (!run(cmd)) {
    console.error(`[verify] ${name} 실패. 기록하지 않습니다.`);
    process.exit(1);
  }
}

const sha = out("git rev-parse HEAD");
const file = join(root, ".claude", "verified.txt");
mkdirSync(dirname(file), { recursive: true });
appendFileSync(file, `${sha} ${new Date().toISOString()}\n`);
console.log(`\n[verify] 통과. ${sha.slice(0, 7)} 기록 → .claude/verified.txt`);
