"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 소재지 주소 옆 "지도" 버튼과, 누르면 주소 줄 아래에 펼쳐지는 지도 패널.
 * - 화면 안 지도: 카카오맵 JavaScript SDK(키: NEXT_PUBLIC_KAKAO_MAP_KEY, 카카오 앱의 JavaScript 키 + JavaScript SDK 도메인 등록 필요).
 *   좌표는 services 라이브러리 Geocoder.addressSearch 로 지번 주소에서 얻는다.
 *   SDK 는 처음 열 때만 불러온다.
 * - 키가 없거나 SDK·주소 찾기에 실패하면 지도 자리 대신 바깥 링크(카카오맵·네이버지도)만 보여 준다.
 * - 바깥 링크 형식: 카카오맵 지도 URL(https://apis.map.kakao.com/web/guide/ "지도 URL" 표, 2026-12-16 확인)
 *   /link/map/이름,위도,경도 · /link/roadview/위도,경도 · /link/search/검색어.
 * 닫기: 같은 버튼, 패널의 ✕, Esc.
 * 설정: 카카오디벨로퍼스 앱 > 플랫폼 키 > JavaScript 키의 "JavaScript SDK 도메인"에 사이트 주소(운영·미리보기)를 넣고,
 *       Vercel 환경변수 NEXT_PUBLIC_KAKAO_MAP_KEY(Production·Preview)에 그 키를 넣은 뒤 다시 배포해야 반영된다.
 */

const KEY = (process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? "").trim();

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    kakao?: any;
  }
}

let sdk: Promise<any> | null = null;
function loadKakao(): Promise<any> {
  if (!KEY) return Promise.reject(new Error("no key"));
  if (window.kakao?.maps?.services) return Promise.resolve(window.kakao);
  if (sdk) return sdk;
  sdk = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(KEY)}&libraries=services&autoload=false`;
    s.async = true;
    s.onload = () => (window.kakao?.maps ? window.kakao.maps.load(() => resolve(window.kakao)) : reject(new Error("sdk")));
    s.onerror = () => reject(new Error("sdk"));
    document.head.appendChild(s);
  }).catch((e) => {
    sdk = null;
    throw e;
  });
  return sdk;
}

type View = "road" | "sky" | "district";
type Pos = { lat: number; lng: number };

export function useAddressMap(address: string): { button: ReactNode; panel: ReactNode } {
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === address; // 다른 주소로 바뀌면 닫힌 상태로 시작
  const toggle = () => setOpenFor(open ? null : address);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenFor(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const button = (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 align-middle text-[13px] font-medium print:hidden ${
        open ? "border-brand-600 bg-brand-600 text-white hover:bg-brand-700" : "border-gray-300 bg-white text-gray-700 hover:border-brand-500 hover:text-brand-700"
      }`}
    >
      <PinIcon />
      {open ? "지도 닫기" : "지도"}
    </button>
  );

  const panel = open ? <MapPanel key={address} address={address} onClose={() => setOpenFor(null)} /> : null;
  return { button, panel };
}

function MapPanel({ address, onClose }: { address: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "fail">(KEY ? "loading" : "fail");
  const [view, setView] = useState<View>("road");
  /** 실패 이유(키 없음·SDK 못 불러옴·주소 못 찾음): 설정 문제를 바로 알 수 있게 화면에 작게 보여 준다 */
  const [why, setWhy] = useState(KEY ? "" : "지도 키 미설정");

  useEffect(() => {
    if (!KEY) return;
    let alive = true;
    loadKakao()
      .then((kakao) => {
        new kakao.maps.services.Geocoder().addressSearch(address, (res: any[], status: string) => {
          if (!alive || !box.current) return;
          if (status !== kakao.maps.services.Status.OK || !res.length) {
            setWhy(`주소 좌표 찾기 실패(${status})`);
            return setState("fail");
          }
          const p = { lat: Number(res[0].y), lng: Number(res[0].x) };
          const center = new kakao.maps.LatLng(p.lat, p.lng);
          const m = new kakao.maps.Map(box.current, { center, level: 3 });
          new kakao.maps.Marker({ position: center }).setMap(m);
          m.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
          map.current = m;
          setPos(p);
          setState("ok");
        });
      })
      .catch(() => {
        if (!alive) return;
        setWhy("카카오 지도 SDK를 불러오지 못함(키·도메인·카카오맵 사용 설정 확인)");
        setState("fail");
      });
    return () => {
      alive = false;
    };
  }, [address]);

  useEffect(() => {
    const m = map.current;
    const kakao = window.kakao;
    if (!m || !kakao) return;
    const T = kakao.maps.MapTypeId;
    m.setMapTypeId(view === "sky" ? T.HYBRID : T.ROADMAP);
    if (view === "district") m.addOverlayMapTypeId(T.USE_DISTRICT);
    else m.removeOverlayMapTypeId(T.USE_DISTRICT);
  }, [view, state]);

  const q = encodeURIComponent(address);
  const kakaoBig = pos ? `https://map.kakao.com/link/map/${q},${pos.lat},${pos.lng}` : `https://map.kakao.com/link/search/${q}`;
  const roadview = pos ? `https://map.kakao.com/link/roadview/${pos.lat},${pos.lng}` : null;
  const naver = `https://map.naver.com/p/search/${q}`;

  return (
    <div className="mt-3 overflow-hidden rounded-lg border border-gray-200 print:hidden">
      <div className="flex items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-2 py-1.5">
        <div className="flex gap-1" role="group" aria-label="지도 보기">
          {([
            ["road", "지도"],
            ["sky", "위성"],
            ["district", "지적편집도"],
          ] as [View, string][]).map(([v, label]) => (
            <button
              key={v}
              type="button"
              disabled={state !== "ok"}
              onClick={() => setView(v)}
              className={`rounded-full px-2.5 py-0.5 text-[13px] ${
                view === v ? "bg-gray-900 font-medium text-white" : "text-gray-600 hover:bg-gray-200"
              } disabled:opacity-40`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="지도 닫기" className="rounded-full p-1 text-gray-500 hover:bg-gray-200 hover:text-gray-900">
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>

      <div className="relative h-[260px] bg-gray-100 sm:h-[360px]">
        <div ref={box} className="absolute inset-0" />
        {state !== "ok" && (
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-gray-500">
            {state === "loading" ? (
              "지도를 불러오는 중…"
            ) : (
              <span>
                이 화면에서 지도를 띄우지 못했어요. 아래 링크로 열어 보세요.
                {why && <span className="mt-1 block text-xs text-gray-400">({why})</span>}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 px-3 py-2 text-[13px]">
        <Ext href={kakaoBig}>카카오맵 크게 보기</Ext>
        {roadview && <Ext href={roadview}>로드뷰</Ext>}
        <Ext href={naver}>네이버지도</Ext>
      </div>
    </div>
  );
}

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-brand-700 hover:underline">
      {children} ↗
    </a>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
      <path d="M10 1.5a6 6 0 00-6 6c0 4.3 6 11 6 11s6-6.7 6-11a6 6 0 00-6-6zm0 8.2a2.2 2.2 0 110-4.4 2.2 2.2 0 010 4.4z" />
    </svg>
  );
}
