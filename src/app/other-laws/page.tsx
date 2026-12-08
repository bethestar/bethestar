import { redirect } from "next/navigation";
import { lawHubCategories } from "@/lib/lawHub";

/** 기타법 첫 화면 → 법령 화면의 첫 기타법 분야 칩 */
export default function OtherLawsPage() {
  redirect(`/other-laws/${lawHubCategories[0].id}`);
}
