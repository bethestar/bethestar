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
                <li key={item.id} className={item.pcOnly ? "hidden lg:list-item" : undefined}>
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
              {/* 공지사항·자주 묻는 질문은 내용이 생기면 페이지와 함께 다시 넣는다(없는 주소라 404였음) */}
              <li>
                <Link href="/guide" className="hover:text-brand-700 transition-colors">
                  사용법
                </Link>
              </li>
              <li>
                <a href="mailto:semuin.help@gmail.com" className="hover:text-brand-700 transition-colors">
                  문의하기
                </a>
              </li>
              <li>
                <Link href="/terms" className="hover:text-brand-700 transition-colors">
                  이용약관
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-8 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs">&copy; <CopyrightYear initialYear={new Date().getFullYear()} /> 세무인. All rights reserved.</p>
          <div className="flex gap-6 text-xs">
            <Link href="/privacy" className="hover:text-brand-700 transition-colors">
              개인정보처리방침
            </Link>
            <Link href="/terms" className="hover:text-brand-700 transition-colors">
              이용약관
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
