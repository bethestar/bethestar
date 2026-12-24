/** 그림 올리기(브라우저). 올리기 전에 줄이고 JPG 로 다시 그려, 촬영 위치·기기 같은 숨은 정보가 남지 않게 한다 */
import { createClient } from "@/lib/supabase/client";

const MAX_BYTES = 1_000_000;
/** 가로는 이만큼, 세로는 긴 화면 캡처를 읽을 수 있게 더 길게 둔다 */
const MAX_WIDTH = 1600;
const MAX_HEIGHT = 5000;

export interface ReadyImage {
  blob: Blob;
  width: number;
  height: number;
}

export async function shrinkImage(file: Blob): Promise<ReadyImage | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    let scale = Math.min(1, MAX_WIDTH / bitmap.width, MAX_HEIGHT / bitmap.height);
    for (const quality of [0.85, 0.75, 0.65, 0.65, 0.6]) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      // 투명한 곳은 흰 바탕으로
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= MAX_BYTES) return { blob, width: canvas.width, height: canvas.height };
      if (quality <= 0.65) scale *= 0.7;
    }
  } catch {
    // 그림이 아니거나 브라우저가 못 여는 형식
  }
  return null;
}

/** 내 폴더에 올리고 파일 이름을 돌려준다. 실패하면 null */
export async function uploadImage(userId: string, image: ReadyImage): Promise<string | null> {
  const supabase = createClient();
  if (!supabase) return null;
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("post-images").upload(path, image.blob, { contentType: "image/jpeg", cacheControl: "3600" });
  if (error) console.error("[images] upload failed:", error.message);
  return error ? null : path;
}
