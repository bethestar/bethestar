import { signInWithKakao } from "@/app/auth/actions";

export default function KakaoButton({
  next,
  label = "카카오로 시작하기",
  disabled = false,
  agreed = false,
}: {
  next?: string;
  label?: string;
  /** 가입 화면에서 약관 동의 전에는 누를 수 없게 한다 */
  disabled?: boolean;
  /** 가입 화면에서 약관 동의를 하고 누름 → 콜백에서 동의 일시 기록 */
  agreed?: boolean;
}) {
  return (
    <form action={signInWithKakao}>
      <input type="hidden" name="next" value={next ?? "/community"} />
      {agreed && <input type="hidden" name="agreed" value="1" />}
      <button
        type="submit"
        disabled={disabled}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#FEE500] text-[15px] font-semibold text-black/85 hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 3C6.48 3 2 6.48 2 10.77c0 2.77 1.86 5.2 4.66 6.57l-.95 3.48c-.08.3.26.54.52.37l4.13-2.73c.54.06 1.08.1 1.64.1 5.52 0 10-3.48 10-7.79S17.52 3 12 3z"
          />
        </svg>
        {label}
      </button>
    </form>
  );
}
