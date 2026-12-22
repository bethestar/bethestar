import type { LawDocument } from "@/lib/lawGoKr";
import { addendumDate, addendumTag, type AddendumRow } from "@/lib/lawAddenda";
import AddendumLines from "./AddendumLines";
import AddendaMore from "./AddendaMore";

/** 본문 끝 부칙 묶음의 앵커 (목차 맨 아래 "부칙" 줄이 여기로 온다). */
export const ADDENDA_ANCHOR = "addenda";

/** 펼쳐 둘 부칙: 지금 보는 판의 공포번호와 같은 부칙, 없으면 가장 최근 공포. */
export function pickCurrentAddendum(doc: Pick<LawDocument, "addenda" | "promulgationNo">) {
  const list = doc.addenda ?? [];
  const no = doc.promulgationNo.replace(/\D/g, "").replace(/^0+/, "");
  return list.find((a) => no && a.no === no) ?? list[0];
}

/**
 * 법령 본문 끝의 부칙. 지금 판의 부칙 하나만 펼쳐 보이고, 나머지는 한 줄 목록(누를 때 받기).
 * 부칙 전체를 페이지에 넣으면 소득세법은 5만 자가 넘어 화면이 무거워진다.
 */
export default function LawAddenda({ doc }: { doc: Pick<LawDocument, "id" | "addenda" | "promulgationNo"> }) {
  const list = doc.addenda ?? [];
  if (!list.length) return null;
  const current = pickCurrentAddendum(doc)!;
  const rows: AddendumRow[] = list
    .filter((a) => a !== current)
    .map((a) => ({ key: a.key, no: a.no, date: a.date, tag: addendumTag(a) }));
  return (
    <section
      id={ADDENDA_ANCHOR}
      className="mt-12 scroll-mt-[calc(var(--law-sticky-bottom,8rem)+3.5rem)] lg:scroll-mt-[calc(var(--law-sticky-bottom,8rem)+1rem)]"
    >
      <h2 className="mb-1 text-lg font-bold text-brand-900">부칙</h2>
      <p className="mb-4 text-xs text-gray-400">공포 {list.length}건 · 최근 공포부터</p>
      <div className="mb-4 rounded-xl border border-gray-200 px-4 py-4">
        <p className="mb-3 flex items-center gap-2 text-sm">
          <span className="font-semibold text-gray-900">{current.no ? `제${current.no}호` : "부칙"}</span>
          <span className="tabular-nums text-gray-500">{addendumDate(current.date)}</span>
          <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">현행 판</span>
          {addendumTag(current) && (
            <span className="ml-auto truncate rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500">{addendumTag(current)}</span>
          )}
        </p>
        <AddendumLines lines={current.lines} />
      </div>
      {rows.length > 0 &&
        (/^\d+$/.test(doc.id) ? (
          <AddendaMore lawId={doc.id} rows={rows} />
        ) : (
          // 행정규칙(고시)은 부칙이 몇 건뿐이고 /api/law-addenda(법령 API)로 다시 받을 수 없어 모두 펼쳐 둔다.
          <div className="space-y-4">
            {list
              .filter((a) => a !== current)
              .map((a) => (
                <div key={a.key} className="rounded-xl border border-gray-200 px-4 py-4">
                  <p className="mb-3 flex items-center gap-2 text-sm">
                    <span className="font-semibold text-gray-900">{a.no ? `제${a.no}호` : "부칙"}</span>
                    <span className="tabular-nums text-gray-500">{addendumDate(a.date)}</span>
                  </p>
                  <AddendumLines lines={a.lines} />
                </div>
              ))}
          </div>
        ))}
    </section>
  );
}
