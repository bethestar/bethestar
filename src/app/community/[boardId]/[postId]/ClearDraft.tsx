"use client";

import { useEffect } from "react";
import { clearDraft } from "@/lib/writeDraft";

/** 글이 올라가 내 글 화면이 열리면 임시 저장한 초안을 지운다 */
export default function ClearDraft() {
  useEffect(() => clearDraft(true), []);
  return null;
}
