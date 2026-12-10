"use client";

import { useState } from "react";

/**
 * 임시 점검 화면: 이용자 브라우저에서 브이월드를 직접(JSONP) 부를 수 있는지 본다. 확인 뒤 지운다.
 * 인증키 값은 화면에 보이지 않는다. 응답의 모양(감싸는 이름·항목 이름·오류 문구)만 보인다.
 */
const KEY = process.env.NEXT_PUBLIC_VWORLD_KEY ?? "";
const DOMAIN = "https://www.semuin.co.kr";

function jsonp(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const name = `__vw${Math.random().toString(36).slice(2)}`;
    const el = document.createElement("script");
    const done = () => {
      delete (window as unknown as Record<string, unknown>)[name];
      el.remove();
    };
    const timer = setTimeout(() => {
      done();
      reject(new Error("시간 초과"));
    }, 10000);
    (window as unknown as Record<string, unknown>)[name] = (data: unknown) => {
      clearTimeout(timer);
      done();
      resolve(data);
    };
    el.src = `${url}&callback=${name}`;
    el.onerror = () => {
      clearTimeout(timer);
      done();
      reject(new Error("스크립트 오류(응답이 callback 으로 감싸지지 않았거나 접속 실패)"));
    };
    document.head.appendChild(el);
  });
}

/** 값은 버리고 모양만: 객체는 키 이름, 배열은 첫 줄의 키 이름과 줄 수 */
function shape(v: unknown, depth = 0): unknown {
  if (Array.isArray(v)) return { rows: v.length, first: v.length ? shape(v[0], depth + 1) : null };
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (depth >= 4) return Object.keys(o);
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x !== null && typeof x === "object" ? shape(x, depth + 1) : /code|msg|status|text|total|count/i.test(k) ? x : typeof x]));
  }
  return typeof v;
}

const PNU = "1168010600103160000";
const TESTS: [string, string][] = [
  ["search-parcel", `https://api.vworld.kr/req/search?service=search&request=search&version=2.0&type=ADDRESS&category=PARCEL&size=3&format=json&query=${encodeURIComponent("대치동 316")}`],
  ["search-road", `https://api.vworld.kr/req/search?service=search&request=search&version=2.0&type=ADDRESS&category=ROAD&size=3&format=json&query=${encodeURIComponent("삼성로 212")}`],
  ["land-price", `https://api.vworld.kr/ned/data/getIndvdLandPriceAttr?pnu=${PNU}&format=json&numOfRows=3&pageNo=1`],
  ["land-ledger", `https://api.vworld.kr/ned/data/ladfrlList?pnu=${PNU}&format=json&numOfRows=3&pageNo=1`],
  ["apt-price", `https://api.vworld.kr/ned/data/getApartHousingPriceAttr?pnu=${PNU}&format=json&numOfRows=3&pageNo=1&stdrYear=2026`],
  ["house-price", `https://api.vworld.kr/ned/data/getIndvdHousingPriceAttr?pnu=1168010100106350004&format=json&numOfRows=3&pageNo=1`],
];

export default function VworldTestPage() {
  const [out, setOut] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const res: Record<string, unknown> = { keyPresent: Boolean(KEY), origin: location.origin };
    for (const [name, url] of TESTS) {
      for (const withDomain of [true, false]) {
        const label = `${name}${withDomain ? "" : " (domain 없이)"}`;
        try {
          const data = await jsonp(`${url}&key=${encodeURIComponent(KEY)}${withDomain ? `&domain=${encodeURIComponent(DOMAIN)}` : ""}`);
          res[label] = shape(data);
        } catch (e) {
          res[label] = `실패: ${e instanceof Error ? e.message : ""}`;
        }
      }
    }
    setOut(res);
    setBusy(false);
  };
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-lg font-bold text-gray-900">브이월드 브라우저 직접 호출 점검 (임시)</h1>
      <button type="button" onClick={run} disabled={busy} className="mt-4 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {busy ? "확인 중…" : "점검 실행"}
      </button>
      <pre id="vw-out" className="mt-4 overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs text-gray-800">{JSON.stringify(out, null, 2)}</pre>
    </main>
  );
}
