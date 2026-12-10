/** 검색어 낱말을 굵게 칠한다. */
export default function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const words = terms.map((t) => t.trim()).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="bg-transparent font-bold text-brand-700">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  );
}
