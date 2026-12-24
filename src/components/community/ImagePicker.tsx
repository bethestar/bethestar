"use client";

/* eslint-disable @next/next/no-img-element -- 미리보기(blob 주소)와 잠깐만 살아 있는 서명 주소라 next/image 를 쓰지 않는다 */
import { useRef, useState } from "react";
import { MAX_IMAGES } from "@/lib/communityShared";
import type { ReadyImage } from "@/lib/postImagesClient";

/** 글쓰기 칸의 그림 한 장. path 가 있으면 이미 올라간 것 */
export interface DraftImage {
  key: string;
  url: string;
  width: number;
  height: number;
  path?: string;
  ready?: ReadyImage;
}

/** 그림 넣기 단추와 작은 미리보기. 실제로 올리는 것은 글을 올릴 때 WriteForm 이 한다 */
export default function ImagePicker({
  images,
  onAdd,
  onRemove,
  note,
  disabled,
  unsaved = false,
}: {
  images: DraftImage[];
  onAdd: (files: File[]) => Promise<void>;
  onRemove: (key: string) => void;
  note: string;
  disabled: boolean;
  /** 새 글: 임시 저장에 그림은 들어가지 않는다고 알린다 */
  unsaved?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  const full = images.length >= MAX_IMAGES;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <button
          type="button"
          disabled={full || working || disabled}
          onClick={() => input.current?.click()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 px-3 text-[13px] font-semibold text-gray-700 hover:border-gray-400 disabled:opacity-50"
        >
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
            <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
            <circle cx="7" cy="8" r="1.4" />
            <path d="m3 14.5 4.2-3.8 3 2.6 3-3.3 4.3 4.2" />
          </svg>
          {working ? "줄이는 중…" : `그림 넣기 ${images.length}/${MAX_IMAGES}`}
        </button>
        <p className="min-w-0 flex-1 basis-52 text-[13px] text-gray-500">고객 이름·주민등록번호가 보이면 가린 뒤 올려 주세요.</p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          aria-label="그림 고르기"
          onChange={async (e) => {
            const files = [...(e.currentTarget.files ?? [])];
            e.currentTarget.value = "";
            if (!files.length) return;
            setWorking(true);
            await onAdd(files);
            setWorking(false);
          }}
        />
      </div>
      {note && <p className="mt-1.5 text-[13px] text-red-600" role="alert">{note}</p>}
      {images.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-2.5" aria-label="넣은 그림">
          {images.map((i, n) => (
            <li key={i.key} className="relative h-20 w-20">
              <img src={i.url} alt={`넣은 그림 ${n + 1}`} className="h-full w-full rounded-lg border border-gray-200 object-cover" />
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemove(i.key)}
                aria-label={`그림 ${n + 1} 빼기`}
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-gray-800 text-white ring-2 ring-white hover:bg-black disabled:opacity-50"
              >
                <svg viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      {unsaved && images.length > 0 && <p className="mt-1.5 text-[13px] text-gray-500">쓰던 글은 이 브라우저에 임시 저장되지만 그림은 저장되지 않아요.</p>}
    </div>
  );
}
