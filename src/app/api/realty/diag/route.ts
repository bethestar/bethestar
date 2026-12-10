import { NextResponse } from "next/server";

/** 임시 점검: 서버에서 브이월드·공공데이터포털에 닿는지만 본다(인증키를 쓰지 않는다). 확인 뒤 지운다. */
export const dynamic = "force-dynamic";

export async function GET() {
  const targets: [string, string][] = [
    ["vworld-https-search", "https://api.vworld.kr/req/search?service=search&request=search&version=2.0&type=ADDRESS&category=PARCEL&query=test&key=none"],
    ["vworld-http-search", "http://api.vworld.kr/req/search?service=search&request=search&version=2.0&type=ADDRESS&category=PARCEL&query=test&key=none"],
    ["vworld-https-ned", "https://api.vworld.kr/ned/data/getIndvdLandPriceAttr?pnu=1168010600103160000&format=json&numOfRows=1&pageNo=1&key=none"],
    ["vworld-http-ned", "http://api.vworld.kr/ned/data/getIndvdLandPriceAttr?pnu=1168010600103160000&format=json&numOfRows=1&pageNo=1&key=none"],
    ["vworld-www", "https://www.vworld.kr/"],
    ["datagokr-hub", "https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo?serviceKey=none&sigunguCd=11680&bjdongCd=10600&bun=0316&ji=0000&_type=json"],
  ];
  const out: Record<string, string> = { region: process.env.VERCEL_REGION ?? "" };
  await Promise.all(
    targets.map(async ([name, url]) => {
      try {
        const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        out[name] = `${r.status} ${(await r.text()).slice(0, 120)}`;
      } catch (e) {
        const c = e instanceof Error && e.cause && typeof e.cause === "object" ? String((e.cause as { code?: unknown }).code ?? "") : "";
        out[name] = `ERR ${e instanceof Error ? e.message : ""} ${c}`;
      }
    }),
  );
  return NextResponse.json(out);
}
