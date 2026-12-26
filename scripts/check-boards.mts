/** 게시판 말머리(communityShared BOARD_TAGS)와 DB 규칙(가장 나중 마이그레이션의 posts_tag_check·posts_board_id_check)이 같은지 본다: npm run boards:check */
import { readdirSync, readFileSync } from "node:fs";
import { BOARD_TAGS } from "../src/lib/communityShared.ts";

const dir = new URL("../supabase/migrations/", import.meta.url);
const file = readdirSync(dir).sort().reverse().find((f) => /add constraint posts_tag_check/.test(readFileSync(new URL(f, dir), "utf8")));
if (!file) throw new Error("posts_tag_check 가 있는 마이그레이션이 없습니다");
const sql = readFileSync(new URL(file, dir), "utf8");
const quoted = (s: string) => [...s.matchAll(/'([^']+)'/g)].map((m) => m[1]);
const db = Object.fromEntries([...sql.matchAll(/when '([a-z]+)' then tag in \(([^)]*)\)/g)].map((m) => [m[1], quoted(m[2])]));
const boards = quoted(sql.match(/check \(board_id in \(([^)]*)\)\)/)?.[1] ?? "");
const menu = readFileSync(new URL("../src/lib/menuData.ts", import.meta.url), "utf8");
const idsOf = (name: string) => [...(menu.match(new RegExp(`const ${name}: CommunityCategory\\[\\] = \\[([\\s\\S]*?)\\];`))?.[1] ?? "").matchAll(/id: "([a-z]+)"/g)].map((m) => m[1]);
// 숨긴 게시판(hiddenCommunityCategories)도 DB에는 그대로 있다
const menuIds = [...idsOf("communityCategories"), ...idsOf("hiddenCommunityCategories")];

let bad = 0;
let n = 0;
const same = (name: string, a: string[], b: string[]) => {
  n++;
  if ([...a].sort().join("|") === [...b].sort().join("|")) return;
  bad++;
  console.error(`다름 ${name}\n  화면: ${a.join(", ")}\n  DB:   ${b.join(", ")}`);
};
same("게시판(메뉴·숨김)", menuIds, boards);
same("게시판(말머리)", Object.keys(BOARD_TAGS), boards);
for (const [id, groups] of Object.entries(BOARD_TAGS)) same(id, groups.flatMap((g) => [...g.tags]), db[id] ?? []);
console.log(`${file}: ${n}건 비교, 다름 ${bad}건`);
if (bad) process.exit(1);
