#!/usr/bin/env node
// SessionStart 훅. 세션을 시작할 때 레포 현황을 Claude 맥락에 넣는다.
// - CLAUDE.md "현황" 날짜와 main 마지막 커밋 날짜를 비교해 낡았으면 알림
// - 열린 PR, 원격 claude/ 브랜치 수
// 네트워크가 안 되면 해당 줄만 건너뛴다. 실패해도 세션은 막지 않는다.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const sh = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", timeout: 15000, shell: process.platform === "win32" });
  return r.status === 0 ? r.stdout.replace(/\s+$/, "") : null;
};
const lines = ["[세션 현황 자동 점검]"];

let statusDate = null;
try {
  const md = readFileSync(join(root, "CLAUDE.md"), "utf8");
  statusDate = md.match(/## 현황 \((\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
} catch {}

sh("git", ["fetch", "-q", "origin", "main"]);
const mainDate = sh("git", ["log", "-1", "--format=%cs", "FETCH_HEAD"]);
if (statusDate && mainDate) {
  const days = (Date.parse(mainDate) - Date.parse(statusDate)) / 86400000;
  lines.push(
    days > 7
      ? `- 경고: CLAUDE.md 현황(${statusDate})이 main 마지막 커밋(${mainDate})보다 ${days}일 늦습니다. 작업을 마칠 때 현황 절을 고칠지 사용자에게 물어보세요.`
      : `- CLAUDE.md 현황 ${statusDate}, main 마지막 커밋 ${mainDate}`,
  );
}

const repo = sh("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]) || "bethestar/bethestar";
const prs = sh("gh", ["api", `repos/${repo}/pulls?state=open&per_page=50`, "--jq", '.[] | "  #\\(.number) \\(.title)"']);
if (prs !== null) lines.push(prs ? `- 열린 PR:\n${prs}` : "- 열린 PR 없음");

const heads = sh("git", ["ls-remote", "--heads", "origin"]);
if (heads !== null) {
  const n = heads.split("\n").filter((l) => l.includes("refs/heads/claude/")).length;
  lines.push(`- 원격 claude/ 브랜치 ${n}개 (정리는 `node scripts/branch-cleanup.mjs`: 머지 후 14일 지난 것만 목록을 보여 주고 승인받아 삭제)`);
}

console.log(lines.join("\n"));
