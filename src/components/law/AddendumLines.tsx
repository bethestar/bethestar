import { addendumLineIndent, splitAddendumHead } from "@/lib/lawAddenda";

/** 부칙 본문 줄. 조 머리말("제2조(…에 관한 적용례)")만 굵게, 호·목은 들여 쓴다. */
export default function AddendumLines({ lines }: { lines: string[] }) {
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed text-gray-700 [overflow-wrap:anywhere]">
      {lines.map((line, i) => {
        const head = splitAddendumHead(line);
        return (
          <p key={i} className={`whitespace-pre-line ${addendumLineIndent(line)} ${head && i > 0 ? "pt-2" : ""}`}>
            {head ? (
              <>
                <span className="font-semibold text-gray-900">{head[0]}</span>
                {head[1]}
              </>
            ) : (
              line
            )}
          </p>
        );
      })}
    </div>
  );
}
