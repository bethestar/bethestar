import { redirect } from "next/navigation";

/** 기타법 첫 화면 → 법령 화면의 "기타 국세" 칩 (지방세 칩은 국세 바로 다음이라 기타법 입구로는 쓰지 않는다) */
export default function OtherLawsPage() {
  redirect("/other-laws/other-tax-related");
}
