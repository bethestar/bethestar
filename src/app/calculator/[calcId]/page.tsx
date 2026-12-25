"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect } from "react";
import { calculatorCategories, readyCalculators } from "@/lib/menuData";
import CarExpenseCalc from "@/components/calc/CarExpenseCalc";
import AcquisitionTaxCalc from "@/components/calc/AcquisitionTaxCalc";
import RetireSettleCalc from "@/components/calc/RetireSettleCalc";
import RetireIncomeCalc from "@/components/calc/RetireIncomeCalc";
import NetPayCalc from "@/components/calc/NetPayCalc";
import BookkeepingDutyCalc from "@/components/calc/BookkeepingDutyCalc";
import SimpleVatCalc from "@/components/calc/SimpleVatCalc";
import WinWinRentalCalc from "@/components/calc/WinWinRentalCalc";
import RentalTypeFinder from "@/components/calc/RentalTypeFinder";
import ComprehensiveRealEstateTaxCalc from "@/components/calc/ComprehensiveRealEstateTaxCalc";
import CapitalGainsCalc from "@/components/calc/CapitalGainsCalc";
import LtcgCalc from "@/components/calc/LtcgCalc";
import WithholdingCalc from "@/components/calc/WithholdingCalc";
import FxCalc from "@/components/calc/FxCalc";
import ListedStockCalc from "@/components/calc/ListedStockCalc";

/** 실제로 계산되는 계산기. 모두 같은 틀(src/components/calc/CalcKit.tsx)을 쓴다. */
const READY: Record<string, () => React.ReactElement> = {
  "car-expense": CarExpenseCalc,
  "retire-settle": RetireSettleCalc,
  "retirement-income-calc": RetireIncomeCalc,
  "acquisition-tax-calc": AcquisitionTaxCalc,
  "net-pay": NetPayCalc,
  "bookkeeping-duty": BookkeepingDutyCalc,
  "simple-vat": SimpleVatCalc,
  "win-win-rental": WinWinRentalCalc,
  "rental-type": RentalTypeFinder,
  "comprehensive-real-estate-tax-calc": ComprehensiveRealEstateTaxCalc,
  "capital-gains-calc": CapitalGainsCalc,
  "capital-gains": LtcgCalc,
  "withholding-tax-calc": WithholdingCalc,
  fx: FxCalc,
  "listed-stock": ListedStockCalc,
};

export default function CalculatorDetailPage({
  params,
}: {
  params: Promise<{ calcId: string }>;
}) {
  const { calcId } = use(params);
  const router = useRouter();
  // 거래처 휴·폐업 조회는 계산기 틀이 아니라 별도 화면(/biz-status, 회원 전용)에 있다
  const moved = calcId === "biz-status";
  useEffect(() => {
    if (moved) router.replace("/biz-status");
  }, [moved, router]);
  if (moved) return null;
  const Ready = READY[calcId];
  if (Ready) return <Ready />;

  // 아직 계산되지 않는 계산기(주소로만 열림)는 입력칸 모형 대신 준비 중 안내와 쓸 수 있는 계산기를 보인다.
  const calc = calculatorCategories.find((c) => c.id === calcId);
  return (
    <div className="mx-auto max-w-4xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8">
      <nav className="mb-6 flex items-center gap-2 text-sm text-gray-400">
        <Link href="/calculator" className="hover:text-brand-700">
          계산기
        </Link>
        {calc && (
          <>
            <span>/</span>
            <span className="font-medium text-gray-900">{calc.label}</span>
          </>
        )}
      </nav>
      <div className="mb-8 rounded-xl border border-gray-200 bg-gray-50 px-6 py-8 text-center">
        <p className="font-semibold text-gray-900">{calc ? `${calc.label}는 준비 중입니다.` : "존재하지 않는 계산기입니다."}</p>
        <Link href="/calculator" className="mt-3 inline-block text-sm text-brand-700 hover:text-brand-800">
          계산기 목록으로 &rarr;
        </Link>
      </div>
      <h2 className="mb-3 text-base font-bold text-gray-900">지금 쓸 수 있는 계산기</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {readyCalculators.map((c) => (
          <Link
            key={c.id}
            href={`/calculator/${c.id}`}
            className="rounded-lg border border-gray-200 px-4 py-3 text-center text-sm text-gray-600 transition-colors hover:border-brand-300 hover:text-brand-700"
          >
            {c.label.replace(" 계산기", "")}
          </Link>
        ))}
      </div>
    </div>
  );
}
