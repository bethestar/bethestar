import { redirect } from "next/navigation";

/**
 * 기타법 첫 화면 → 법령 화면의 "민사법" 칩.
 * 지방세·기타 국세·조세절차·처벌법은 세법 메뉴(지방세·기타세법)로 옮겼으므로 기타법 입구로 쓰지 않는다.
 */
export default function OtherLawsPage() {
  redirect("/other-laws/civil-law");
}
