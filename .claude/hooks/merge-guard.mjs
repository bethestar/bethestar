#!/usr/bin/env node
// PreToolUse(Bash) 훅. 막는 것 두 가지:
// 1) 기본 브랜치(main/master)에 직접 푸시
// 2) `npm run verify`를 통과하지 않은 커밋의 PR 머지(gh api .../pulls/N/merge, .../ccr/auto_merge)
// 막을 때는 exit 2 + stderr 로 Claude 에게 이유를 알린다.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

let input = "";
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = JSON.parse(input)?.tool_input?.command ?? "";
  } catch {
    process.exit(0);
  }
  const block = (msg) => {
    process.stderr.write(`[merge-guard] ${msg}\n`);
    process.exit(2);
  };

  // heredoc 본문과 따옴표 안 문자열은 실행 명령이 아니므로 빼고, 명령 단위로 나눠 맨 앞 명령만 본다.
  const body = cmd
    .replace(/<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?\n\s*\1\s*(\n|$)/g, "\n")
    .replace(/'[^'\n]*'|"[^"\n]*"/g, (q) => (/\/pulls\/\d+\//.test(q) ? q.slice(1, -1) : "''"));
  const segs = body.split(/&&|\|\||[;|\n]/).map((s) => s.trim().replace(/^(sudo|env\s+\S+=\S+)\s+/, ""));

  if (segs.some((s) => /^git\s+push\b/.test(s) && /(\s|:)(refs\/heads\/)?(main|master)(\s|$)/.test(s))) {
    block("기본 브랜치(main)에 직접 푸시하지 않습니다. 작업 브랜치에 푸시하고 PR로 올리세요.");
  }

  let m = null;
  for (const s of segs) {
    if (!/^gh\s+api\b/.test(s)) continue;
    m = s.match(/repos\/([\w.-]+)\/([\w.-]+)\/pulls\/(\d+)\/(merge|ccr\/auto_merge)\b/);
    if (m) break;
  }
  if (!m) process.exit(0);
  const [, owner, repo, num] = m;

  const r = spawnSync("gh", ["api", `repos/${owner}/${repo}/pulls/${num}`, "--jq", ".head.sha"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const sha = (r.stdout || "").trim();
  if (r.status !== 0 || !/^[0-9a-f]{40}$/.test(sha)) {
    block(`PR #${num}의 최신 커밋을 확인하지 못했습니다. 확인 뒤 다시 시도하세요.`);
  }

  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const file = join(root, ".claude", "verified.txt");
  const ok = existsSync(file) && readFileSync(file, "utf8").split("\n").some((l) => l.startsWith(sha));
  if (!ok) {
    block(
      `PR #${num}의 최신 커밋 ${sha.slice(0, 7)}이 검증 기록에 없습니다. ` +
        "그 커밋을 받아 `npm run verify`(tsc·lint·build)를 통과시킨 뒤 머지하세요.",
    );
  }
  process.exit(0);
});
