/* eslint-disable @next/next/no-img-element -- 회원만 보는 서명 주소라 next/image 로 다시 저장하지 않는다 */
import type { PostImage } from "@/lib/communityShared";

/** 글 본문 아래 그림. 누르면 원래 크기로 새 창에서 연다 */
export default function PostImages({ images }: { images: PostImage[] }) {
  if (!images.length) return null;
  return (
    <ul className="mt-5 space-y-3" aria-label="그림">
      {images.map((i, n) => (
        <li key={i.path}>
          {i.url ? (
            <a href={i.url} target="_blank" rel="noopener noreferrer" className="inline-block max-w-full">
              <img
                src={i.url}
                alt={`글쓴이가 올린 그림 ${n + 1}`}
                width={i.width}
                height={i.height}
                loading={n ? "lazy" : undefined}
                className="h-auto max-h-[80vh] w-auto max-w-full rounded-lg border border-gray-200 object-contain"
              />
              <span className="sr-only"> (새 창)</span>
            </a>
          ) : (
            <p className="text-sm text-gray-500">그림을 불러오지 못했어요. 새로고침해 주세요.</p>
          )}
        </li>
      ))}
    </ul>
  );
}
