import { redirect } from "next/navigation";

/** 실무 도구는 "계산기·도구" 메뉴로 합쳤다(2026-12-22). 예전 주소로 들어와도 같은 목록으로 간다. */
export default function ToolsPage() {
  redirect("/calculator");
}
