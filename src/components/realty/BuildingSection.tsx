import Link from "next/link";
import type { AttachedLot, BuildingInfo, BuildingRecap } from "@/lib/realty/types";

const num = (v: number | null) => (v === null ? "-" : v.toLocaleString("ko-KR", { maximumFractionDigits: 2 }));
/** 대지면적: 단지형 건물은 동별 대장에 0으로 적혀 있다(단지 전체 값은 총괄표제부에 있다). 0은 값 없음으로 보인다. */
const plat = (v: number | null) => (v === null || v === 0 ? "-" : num(v));
/** 건물 이름에 동이 이미 들어 있으면(예: "은마아파트17동" + "17") 동을 다시 붙이지 않는다. */
const title = (b: BuildingInfo) => {
  const dong = b.dong.replace(/동$/, "");
  if (!b.name) return b.dong || "-";
  if (!dong || b.name.replace(/\s/g, "").includes(`${dong}동`) || b.name.includes(b.dong)) return b.name;
  return `${b.name} ${b.dong}${/동$/.test(b.dong) || !/^\d+$/.test(b.dong) ? "" : "동"}`;
};
const day = (v: string) => (v ? v.replace(/-/g, ".") : "-");
const floors = (b: BuildingInfo) => {
  if (b.floorsUp === null && b.floorsDown === null) return "-";
  return [b.floorsUp ? `지상 ${b.floorsUp}` : "", b.floorsDown ? `지하 ${b.floorsDown}` : ""].filter(Boolean).join(" / ") || "-";
};

/**
 * 부수토지 목록은 대부분 같은 시군구라, 앞의 시·도·시군구(·읍면)는 제목 옆에 한 번만 적고 줄에서는 동·리부터 보인다.
 * 대표 주소에서 마지막 동·리·가 낱말 앞까지를 지역으로 본다(예: "경기도 용인시 수지구 풍덕천동 239-3" → "경기도 용인시 수지구").
 * 지역이 다른 필지는 전체 주소를 그대로 보인다.
 */
function regionOf(address: string) {
  const words = address.trim().split(/\s+/);
  for (let i = words.length - 2; i > 0; i--) if (/(동|리|가)$/.test(words[i])) return words.slice(0, i).join(" ");
  return "";
}
const shortLot = (jibun: string, region: string) => (region && jibun.startsWith(`${region} `) ? jibun.slice(region.length + 1) : jibun);

function More({ href, rest, unit }: { href?: string; rest: number; unit: string }) {
  if (rest <= 0 || !href) return null;
  return (
    <p className="mt-2 text-sm print:hidden">
      <Link href={href} className="text-brand-700 underline underline-offset-2">
        나머지 {rest}
        {unit} 더보기 ›
      </Link>
    </p>
  );
}

/** 건물 정보(건축물대장 표제부) 표와 부수토지 지번 목록. 통합검색·상세 화면이 함께 쓴다. */
export default function BuildingSection({
  address,
  buildings,
  buildingsMessage,
  recap,
  lots,
  lotsMessage,
  limit,
  moreHref,
  pnu,
}: {
  address: string;
  /** 대표 지번의 PNU. 있으면 대표 지번 줄에도 토지정보 링크를 단다 */
  pnu?: string;
  buildings: BuildingInfo[];
  buildingsMessage: string;
  /** 총괄표제부(단지 전체). 있으면 건물 표 위에 단지 대지면적 등을 한 줄로 보인다 */
  recap?: BuildingRecap | null;
  lots: AttachedLot[];
  lotsMessage: string;
  /** 통합검색: 앞에서 이만큼만 보이고 나머지는 moreHref(상세 화면)로 보낸다. 없으면 전부 보인다. */
  limit?: number;
  moreHref?: string;
}) {
  const shownBuildings = limit ? buildings.slice(0, limit) : buildings;
  const shownLots = limit ? lots.slice(0, Math.max(limit - 1, 0)) : lots; // 대표 지번까지 합쳐 limit 줄
  const region = regionOf(address);
  const head = shortLot(address, region);
  return (
    <>
      <h3 className="text-[15px] font-bold text-gray-900">
        건물 정보 <span className="font-normal text-gray-500">{buildings.length}동</span>
      </h3>
      {recap && (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm sm:grid-cols-4 print:rounded-none">
          {[
            ["단지 대지면적(㎡)", plat(recap.platArea)],
            ["단지 연면적(㎡)", plat(recap.totalArea)],
            ["세대수", recap.households ? recap.households.toLocaleString("ko-KR") : "-"],
            ["건폐율·용적률(%)", !recap.bcRat && !recap.vlRat ? "-" : `${plat(recap.bcRat)} · ${plat(recap.vlRat)}`],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[12px] text-gray-500">{k}</dt>
              <dd className="tabular-nums text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {buildings.length ? (
        <div className="mt-2 overflow-x-auto rounded-xl border border-gray-200 bg-white print:rounded-none">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-gray-700">
                {["건물·동", "주용도", "연면적(㎡)", "건축면적(㎡)", "대지면적(㎡)", "층수", "사용승인일"].map((h, i) => (
                  <th key={h} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-semibold text-center`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shownBuildings.map((b, i) => (
                <tr key={i} className="border-b border-gray-100 last:border-0">
                  <td className="whitespace-nowrap px-3 py-2 text-center text-gray-900">
                    {title(b)}
                    {b.mainOrSub && !b.mainOrSub.startsWith("주") && <span className="ml-1.5 text-xs text-gray-500">{b.mainOrSub}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center text-gray-900">{b.purpose || "-"}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{num(b.totalArea)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{num(b.archArea)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{plat(b.platArea)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-center text-gray-900">{floors(b)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-gray-900">{day(b.approvalDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 rounded-xl border border-gray-200 bg-white px-3 py-3 text-sm text-gray-600">{buildingsMessage || "건축물대장에 등록된 건물이 없습니다."}</p>
      )}
      <More href={moreHref} rest={buildings.length - shownBuildings.length} unit="동" />
      <p className="mt-2 text-[13px] text-gray-500">{(buildings.length && buildingsMessage) || (recap ? "건축물대장 기준입니다. 단지 대지면적 등 위 칸은 총괄표제부, 아래 표는 동별 표제부입니다. 동별 대장에는 대지면적이 없어 - 로 보입니다." : "건축물대장 표제부 기준입니다. 여러 동으로 된 단지는 동별 대장에 대지면적이 없어 - 로 보입니다.")}</p>

      <h3 className="mt-6 text-[15px] font-bold text-gray-900">
        부수토지 지번 <span className="font-normal text-gray-500">{lots.length + 1}필지</span>
        {region && <span className="ml-1.5 text-[13px] font-normal text-gray-500">· {region}</span>}
      </h3>
      <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm print:rounded-none">
        <li className="flex items-center justify-between gap-3 px-3 py-2">
          <span className="min-w-0 text-gray-900">
            {/* 좁은 화면에서 칩만 다음 줄로 떨어지지 않게 마지막 낱말(번지)과 칩을 붙여 둔다 */}
            {head.slice(0, head.lastIndexOf(" ") + 1)}
            <span className="whitespace-nowrap">
              {head.slice(head.lastIndexOf(" ") + 1)}
              <span className="ml-1.5 inline-flex h-5 items-center rounded-full border border-brand-300 bg-brand-50 px-2 align-[1px] text-[11px] font-semibold text-brand-700">
                대표
              </span>
            </span>
          </span>
          {pnu && (
            <Link href={`/realty/land?pnu=${pnu}`} className="shrink-0 text-xs text-brand-700 underline underline-offset-2 print:hidden">
              토지정보
            </Link>
          )}
        </li>
        {shownLots.map((l) => (
          <li key={l.pnu} className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="min-w-0 text-gray-900">{shortLot(l.jibun, region)}</span>
            <Link href={`/realty/land?pnu=${l.pnu}`} className="shrink-0 text-xs text-brand-700 underline underline-offset-2 print:hidden">
              토지정보
            </Link>
          </li>
        ))}
      </ul>
      <More href={moreHref} rest={lots.length - shownLots.length} unit="필지" />
      <p className="mt-2 text-[13px] text-gray-500">{lotsMessage || "건축물대장의 부속지번 기준입니다. 대지권이 등록된 필지와 다를 수 있습니다."}</p>
    </>
  );
}
