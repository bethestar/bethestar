#!/usr/bin/env node
// 머지된 브랜치 정리: "삭제해도 되는 순간(PR 머지)"부터 N일(기본 14일)이 지난 브랜치만
// 후보로 보여 주고, 사용자가 승인한 뒤에만 지운다. GitHub 자동 삭제는 쓰지 않는다.
//
// 1) 목록:  node scripts/branch-cleanup.mjs [--days 14]
//    → 후보를 표로 출력하고 .claude/branch-cleanup.json 에 저장 (삭제 안 함)
// 2) 삭제:  node scripts/branch-cleanup.mjs --delete
//    → 사용자 승인 뒤에만 실행. 저장된 목록만 다시 확인(브랜치 끝 커밋이 그대로인지)하고 지운다.
//
// 후보 조건: 열린 PR 없음 + 마지막 PR이 머지됨 + 브랜치 끝 커밋 = 그 PR의 마지막 커밋(머지 뒤 새 커밋 없음)
//            + 머지 시각이 N일 이상 지남 + 보존 목록(KEEP)에 없음
// 머지 안 된 채 닫힌 브랜치, PR 없는 브랜치는 지우지 않고 개수만 알린다.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "bethestar/bethestar";
const KEEP = new Set(["main", "claude/korean-tax-office-platform-kyywry"]); // TaxDesk: main과 별개 이력
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const saveFile = join(root, ".claude", "branch-cleanup.json");
const args = process.argv.slice(2);
const dIdx = args.indexOf("--days");
const days = dIdx >= 0 && /^\d+$/.test(args[dIdx + 1] ?? "") ? Number(args[dIdx + 1]) : 14;
const win = process.platform === "win32";

const run = (cmd, a) => {
  const r = spawnSync(cmd, a, { cwd: root, encoding: "utf8", shell: win, maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`${cmd} ${a.join(" ")} 실패: ${(r.stderr || "").trim()}`);
  return r.stdout;
};

function remoteHeads() {
  const map = new Map();
  for (const line of run("git", ["ls-remote", "--heads", "origin"]).split("\n")) {
    const [sha, ref] = line.trim().split(/\s+/);
    if (ref?.startsWith("refs/heads/")) map.set(ref.slice(11), sha);
  }
  return map;
}

function allPulls() {
  const out = [];
  for (let page = 1; ; page++) {
    const rows = JSON.parse(
      run("gh", ["api", `repos/${REPO}/pulls?state=all&per_page=100&page=${page}`, "--jq",
        "[.[] | {n: .number, state, merged_at, closed_at, ref: .head.ref, sha: .head.sha, repo: .head.repo.full_name, title}]"]),
    );
    out.push(...rows);
    if (rows.length < 100) return out;
  }
}

function classify() {
  const heads = remoteHeads();
  const byRef = new Map();
  for (const p of allPulls()) {
    if (p.repo !== REPO) continue;
    if (!byRef.has(p.ref)) byRef.set(p.ref, []);
    byRef.get(p.ref).push(p);
  }
  const now = Date.now();
  const res = { candidates: [], waiting: [], kept: { openPr: 0, keepList: 0, newCommits: 0, closedUnmerged: 0, noPr: 0 } };
  for (const [ref, sha] of heads) {
    if (KEEP.has(ref)) { res.kept.keepList++; continue; }
    const prs = (byRef.get(ref) || []).sort((a, b) => b.n - a.n);
    if (!prs.length) { res.kept.noPr++; continue; }
    if (prs.some((p) => p.state === "open")) { res.kept.openPr++; continue; }
    const last = prs[0];
    if (!last.merged_at) { res.kept.closedUnmerged++; continue; }
    if (last.sha !== sha) { res.kept.newCommits++; continue; }
    const age = Math.floor((now - Date.parse(last.merged_at)) / 86400000);
    const row = { ref, sha, pr: last.n, mergedAt: last.merged_at.slice(0, 10), age, title: last.title };
    (age >= days ? res.candidates : res.waiting).push(row);
  }
  res.candidates.sort((a, b) => b.age - a.age);
  return res;
}

if (args.includes("--delete")) {
  if (!existsSync(saveFile)) {
    console.error("[branch-cleanup] 저장된 목록이 없습니다. 먼저 목록을 만들어 사용자 승인을 받으세요.");
    process.exit(1);
  }
  const saved = JSON.parse(readFileSync(saveFile, "utf8"));
  const heads = remoteHeads();
  const ok = saved.candidates.filter((c) => heads.get(c.ref) === c.sha && !KEEP.has(c.ref));
  const skipped = saved.candidates.length - ok.length;
  try {
    for (let i = 0; i < ok.length; i += 20) {
      run("git", ["push", "origin", "--delete", ...ok.slice(i, i + 20).map((c) => c.ref)]);
    }
  } catch (e) {
    console.error("[branch-cleanup] 삭제 실패. 클라우드 세션은 자기 브랜치 말고는 쓸 수 없어 막힙니다(403).");
    console.error("사용자 PC(C:\\dev\\bethestar)에서 `node scripts/branch-cleanup.mjs` → `node scripts/branch-cleanup.mjs --delete`로 하거나, GitHub 브랜치 화면에서 지우세요.");
    console.error(String(e.message).split("\n")[0]);
    process.exit(1);
  }
  writeFileSync(saveFile, JSON.stringify({ ...saved, deletedAt: new Date().toISOString(), candidates: [] }, null, 2));
  console.log(`[branch-cleanup] ${ok.length}개 삭제${skipped ? `, ${skipped}개는 그사이 바뀌었거나 이미 없어 건너뜀` : ""}.`);
  process.exit(0);
}

const r = classify();
mkdirSync(dirname(saveFile), { recursive: true });
writeFileSync(saveFile, JSON.stringify({ createdAt: new Date().toISOString(), days, candidates: r.candidates }, null, 2));
console.log(`[branch-cleanup] 머지 후 ${days}일 지난 삭제 후보 ${r.candidates.length}개 (아직 ${days}일 안 됨 ${r.waiting.length}개)`);
if (r.candidates.length) {
  console.log("| 브랜치 | PR | 머지일 | 경과일 |\n|---|---|---|---|");
  for (const c of r.candidates) console.log(`| ${c.ref} | #${c.pr} | ${c.mergedAt} | ${c.age} |`);
}
const k = r.kept;
console.log(`보존: 열린 PR ${k.openPr} · 보존 목록 ${k.keepList} · 머지 뒤 새 커밋 ${k.newCommits} · 머지 안 된 채 닫힘 ${k.closedUnmerged} · PR 없음 ${k.noPr}`);
if (r.candidates.length) {
  console.log("삭제는 사용자 승인 뒤에만 한다. 클라우드 세션에서는 막히므로 사용자 PC에서 아래 중 하나:");
  console.log("  node scripts/branch-cleanup.mjs --delete   (목록을 다시 만든 PC에서)");
  console.log(`  git push origin --delete ${r.candidates.map((c) => c.ref).join(" ")}`);
  console.log(`  GitHub: https://github.com/${REPO}/branches/all`);
}
