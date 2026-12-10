import type { ReactNode } from "react";
import Link from "next/link";
import AddressSearch from "./AddressSearch";
import { REALTY_MENU } from "@/lib/realty/menu";
import type { DataSource } from "@/lib/realty/types";

/** 부동산 정보 화면 공통 틀: 탭 + 주소 검색창. 탭을 옮겨도 고른 필지(pnu)는 따라간다. */
export default function RealtyShell({
  current,
  pnu,
  address,
  children,
}: {
  current: (typeof REALTY_MENU)[number]["id"];
  pnu?: string;
  address?: string;
  children: ReactNode;
}) {
  const me = REALTY_MENU.find((m) => m.id === current)!;
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
      <nav aria-label="부동산 정보" className="flex gap-1 overflow-x-auto border-b border-gray-200 print:hidden">
        {REALTY_MENU.map((m) => (
          <Link
            key={m.id}
            href={pnu ? `${m.href}?pnu=${pnu}` : m.href}
            aria-current={m.id === current ? "page" : undefined}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-[15px] ${
              m.id === current ? "border-brand-600 font-semibold text-brand-700" : "border-transparent text-gray-600 hover:text-gray-900"
            }`}
          >
            {m.label}
          </Link>
        ))}
      </nav>
      <h1 className="sr-only">부동산 정보 {me.label}</h1>
      <div className="mt-4">
        <AddressSearch key={pnu ?? "none"} basePath={me.href} initial={address ?? ""} />
      </div>
      {children}
    </div>
  );
}

/** 예시 자료·조회 오류 알림 */
export function SourceNote({ source, message }: { source: DataSource; message?: string }) {
  if (source === "live") return null;
  return (
    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {source === "demo"
        ? "지금 보이는 값은 화면 확인용 예시 자료입니다. 실제 공시가격이 아닙니다(공공 API 인증키 연결 전)."
        : `자료를 불러오지 못했습니다. ${message ?? ""}`}
    </p>
  );
}

export function Empty({ children = "등록된 가격이 없습니다." }: { children?: ReactNode }) {
  return <p className="py-3 text-sm text-gray-500">{children}</p>;
}

/** 브이월드·건축물대장에서 자료를 받는 동안 */
export function Loading() {
  return (
    <p role="status" className="mt-6 rounded-xl border border-gray-200 bg-white px-4 py-6 text-sm text-gray-500">
      자료를 불러오는 중입니다…
    </p>
  );
}

export function Guide() {
  return (
    <div className="mt-6 rounded-xl border border-gray-200 bg-white p-5 text-sm leading-relaxed text-gray-600">
      <p className="font-semibold text-gray-900">이렇게 찾습니다</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>동 이름과 번지(예: 대치동 316) 또는 도로명 주소를 입력합니다.</li>
        <li>아래에 뜨는 목록에서 필지를 고릅니다. 지번은 번지를 끝까지 넣어야 나오고, 도로명은 건물번호까지 넣습니다.</li>
        <li>공동주택·상업용건물은 동과 호를 고르면 가격이 나옵니다.</li>
      </ol>
    </div>
  );
}
