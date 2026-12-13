"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Toast from "@/components/notice/Toast";
import { PROFILE_UPDATED } from "@/components/auth/AuthLinks";
import { removeAvatar, setAvatar } from "./actions";
import Sheet from "./Sheet";

const SIZE = 400; // 저장하는 사진 크기(정사각형, 픽셀)

/** 고른 사진을 가운데 기준 정사각형으로 잘라 SIZE 픽셀 JPEG 로 줄인다(폰 원본 몇 MB → 수십 KB) */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85),
  );
}

/** 내 정보 맨 위 동그라미: 사진이 있으면 사진, 없으면 닉네임 첫 글자. 누르면 사진 바꾸기·지우기 창 */
export default function AvatarEditor({ uid, nickname, url }: { uid: string; nickname: string; url: string | null }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ msg: string; at: number } | null>(null);

  const done = (msg: string) => {
    setOpen(false);
    setToast({ msg, at: Date.now() });
    window.dispatchEvent(new Event(PROFILE_UPDATED));
    router.refresh();
  };

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const blob = await toSquareJpeg(file);
      const supabase = createClient();
      if (!supabase) throw new Error("not ready");
      const path = `${uid}/${Date.now()}.jpg`;
      const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw up.error;
      const res = await setAvatar(path);
      if (res.error) setError(res.error);
      else done("프로필 사진을 바꿨습니다.");
    } catch (err) {
      console.error("[avatar] upload failed", err);
      setError("사진을 올리지 못했어요. 다른 사진으로 해 보거나 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    setError("");
    setBusy(true);
    const res = await removeAvatar();
    setBusy(false);
    if (res.error) setError(res.error);
    else done("프로필 사진을 지웠습니다.");
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="프로필 사진 바꾸기" className="relative shrink-0">
        <Avatar nickname={nickname} url={url} />
        <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-gray-700 text-white">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
            <path fillRule="evenodd" d="M1 8a2 2 0 0 1 2-2h.93a2 2 0 0 0 1.664-.89l.812-1.22A2 2 0 0 1 8.07 3h3.86a2 2 0 0 1 1.664.89l.812 1.22A2 2 0 0 0 16.07 6H17a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8Zm13.5 3a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM10 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" clipRule="evenodd" />
          </svg>
        </span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
      {open && (
        <Sheet title="프로필 사진" onClose={() => !busy && setOpen(false)}>
          <div className="space-y-2">
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
              className="h-12 w-full rounded-lg bg-ink text-[15px] font-semibold text-white hover:bg-black disabled:opacity-60">
              {busy ? "처리 중…" : url ? "다른 사진으로 바꾸기" : "사진 고르기"}
            </button>
            {url && (
              <button type="button" disabled={busy} onClick={onRemove}
                className="h-12 w-full rounded-lg border border-gray-300 text-[15px] text-gray-700 hover:bg-gray-50 disabled:opacity-60">
                사진 지우기
              </button>
            )}
            {error && <p className="pt-1 text-sm text-red-600" role="alert">{error}</p>}
            <p className="pt-1 text-[13px] text-gray-500">사진은 정사각형으로 잘려 저장돼요. 올리지 않으면 닉네임 첫 글자가 보여요.</p>
          </div>
        </Sheet>
      )}
      {toast && <Toast key={toast.at} message={toast.msg} />}
    </>
  );
}

export function Avatar({ nickname, url }: { nickname: string; url: string | null }) {
  if (url)
    // eslint-disable-next-line @next/next/no-img-element -- Supabase Storage 사진이라 next/image 설정 없이 그대로 쓴다
    return <img src={url} alt="" className="h-14 w-14 rounded-full border border-gray-100 object-cover" />;
  return (
    <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-xl font-bold text-brand-700">
      {(nickname || "?").slice(0, 1)}
    </span>
  );
}
