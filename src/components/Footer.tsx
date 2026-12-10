import Link from "next/link";
import { taxLaws, mainMenuItems } from "@/lib/menuData";
import CopyrightYear from "@/components/CopyrightYear";

export default function Footer() {
  return (
    <footer className="bg-gray-50 text-gray-500 border-t border-gray-200">
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 lg:grid-cols-5">
          <div className="col-span-2 md:col-span-1">
            <div className="mb-4 text-xl font-extrabold tracking-tight text-brand-600">세무인</div>
            <p className="text-sm leading-relaxed">
              세무 전문가를 위한
              <br />
              통합 법령·실무 플랫폼
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-3">세법</h3>
            <ul className="space-y-2 text-sm">
              {taxLaws.slice(0, 5).map((law) => (
                <li key={law.id}>
                  <Link href={`/tax/${law.id}`} className="hover:text-brand-700 transition-colors">
                    {law.shortLabel || law.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-3">서비스</h3>
            <ul className="space-y-2 text-sm">
              {mainMenuItems.filter((item) => item.id !== "tax" && item.id !== "accounting").map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="hover:text-brand-700 transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-3">고객지원</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/notice" className="hover:text-brand-700 transition-colors">
                  공지사항
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-brand-700 transition-colors">
                  자주 묻는 질문
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-brand-700 transition-colors">
                  문의하기
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* 저작권·약관 줄: 폰·태블릿은 여기, PC(lg 이상)는 화면 맨 아래 고정 줄(아래)로 보여 준다. */}
        <div className="mt-10 pt-8 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4 lg:hidden">
          <LegalLine />
        </div>
      </div>
      {/* PC: 얇은 줄로 화면 아래 고정(사용자 요청 2026-12-10). 높이는 globals.css 의 --footer-bar-h. 폰은 하단 탭바가 있어 고정하지 않는다. */}
      <div className="hidden lg:block h-[var(--footer-bar-h)]" aria-hidden />
      <div className="hidden lg:flex fixed inset-x-0 bottom-0 z-20 h-[var(--footer-bar-h)] items-center border-t border-gray-200 bg-gray-50/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-6">
          <LegalLine />
        </div>
      </div>
    </footer>
  );
}

function LegalLine() {
  return (
    <>
      <p className="text-xs">&copy; <CopyrightYear initialYear={new Date().getFullYear()} /> 세무인. All rights reserved.</p>
      <div className="flex gap-6 text-xs">
        <Link href="/privacy" className="hover:text-brand-700 transition-colors">
          개인정보처리방침
        </Link>
        <Link href="/terms" className="hover:text-brand-700 transition-colors">
          이용약관
        </Link>
      </div>
    </>
  );
}
