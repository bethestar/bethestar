// 국세청 누리집 보도자료 게시판 목록 읽기 (다른 모듈을 import 하지 않아 node 스크립트에서도 바로 쓸 수 있다).

export const NTS_PRESS_LIST_URL = "https://www.nts.go.kr/nts/na/ntt/selectNttList.do?mi=2201&bbsId=1028";
const NTS_PRESS_VIEW_URL = "https://www.nts.go.kr/nts/na/ntt/selectNttInfo.do?mi=2201&nttSn=";

export interface PressItem {
  id: string;
  title: string;
  dept: string;
  date: string; // YYYY-MM-DD
  url: string;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };
function decode(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 보도자료 목록 HTML → 글 목록. 표 한 줄(<tr>)에 제목 링크(data-id·title), 담당부서, 작성일자 칸이 있다. */
export function parseNtsPressList(html: string): PressItem[] {
  const items: PressItem[] = [];
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const a = row.match(/<a[^>]*data-id="(\d+)"[^>]*class="nttInfoBtn"[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    const titleAttr = a[0].match(/title="([^"]*)"/i)?.[1];
    const title = decode(titleAttr || a[2]);
    const cells = [...row.matchAll(/<td[^>]*data-table="(\w+)"[^>]*>([\s\S]*?)<\/td>/gi)];
    const date = cells.find((c) => c[1] === "date")?.[2] ?? "";
    const m = decode(date).match(/(\d{4})\.(\d{2})\.(\d{2})/);
    // 담당부서는 제목 칸 바로 뒤 "write" 칸(첨부파일 칸도 "write"라 첫 번째만)
    const dept = decode(cells.find((c) => c[1] === "write")?.[2] ?? "");
    if (!title || !m) continue;
    items.push({ id: a[1], title, dept, date: `${m[1]}-${m[2]}-${m[3]}`, url: NTS_PRESS_VIEW_URL + a[1] });
  }
  return items;
}

