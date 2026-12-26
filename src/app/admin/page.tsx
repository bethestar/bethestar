import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/moderation";
import { communityCategories, HIDDEN_BOARD_IDS, hiddenCommunityCategories } from "@/lib/menuData";
import { REPORT_REASON_LABEL } from "@/lib/communityShared";
import { getHiddenItems, getMembers, getOpenReports, getRecentContent, getSemusaChecks, getSourceStats, type AdminTarget } from "@/lib/adminData";
import AdminAction from "./AdminAction";

export const metadata = { title: "운영자 화면 | 세무인", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "reports", label: "신고" },
  { id: "content", label: "글·댓글" },
  { id: "members", label: "회원" },
  { id: "sources", label: "유입" },
] as const;
const PERIODS = [7, 30, 90] as const;
type Tab = (typeof TABS)[number]["id"];

const boardLabel = (id: string) => {
  const hidden = hiddenCommunityCategories.find((c) => c.id === id);
  return hidden ? `${hidden.label}(숨긴 게시판)` : (communityCategories.find((c) => c.id === id)?.label ?? id);
};

/** 확인 창에 보일 대상 이름: 글은 제목, 댓글은 내용 앞부분 */
const label = (t: AdminTarget) => (t.commentId ? `댓글: ${t.body.slice(0, 80)}` : t.postTitle || "(제목 없음)");

/** 대상 글·댓글 한 덩이: 어디의 무엇인지, 누가 썼는지, 내용(길면 접힘), 글로 가는 링크 */
function Target({ t }: { t: AdminTarget }) {
  const href = `/community/${t.boardId}/${t.postId}${t.commentId ? `#c${t.commentId}` : ""}`;
  return (
    <div className="min-w-0">
      <p className="text-xs text-gray-500">
        {boardLabel(t.boardId)} · {t.commentId ? "댓글" : "글"} · <b className="font-semibold text-gray-800">{t.authorName}</b> · {t.createdAt}
      </p>
      {/* 숨긴 게시판의 글 화면은 열리지 않으므로 링크를 걸지 않는다 */}
      {HIDDEN_BOARD_IDS.includes(t.boardId) ? (
        <p className="mt-1 break-words text-[15px] font-semibold text-gray-900">{t.postTitle || "(제목 없음)"}</p>
      ) : (
        <Link href={href} className="mt-1 block break-words text-[15px] font-semibold text-gray-900 underline-offset-2 hover:underline">
          {t.postTitle || "(제목 없음)"}
        </Link>
      )}
      <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-sm text-gray-700">{t.body}</p>
    </div>
  );
}

function Failed() {
  return <p className="rounded-xl border border-red-100 bg-red-50 px-4 py-4 text-sm text-red-700" role="alert">불러오지 못했어요. 잠시 뒤 새로 고쳐 주세요.</p>;
}
const Empty = ({ children }: { children: string }) => <p className="py-14 text-center text-sm text-gray-500">{children}</p>;
const card = "rounded-xl border border-gray-200 p-4";
const actions = "mt-3 flex flex-wrap gap-2";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[]; q?: string | string[]; days?: string | string[] }> }) {
  const me = await getMe();
  if (!me) redirect("/login?next=/admin");
  // 운영자가 아니면 이 화면이 있다는 것도 알리지 않는다
  if (!(await isAdmin())) notFound();
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "reports";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 40) : "";

  // 탭 숫자(처리 기다리는 신고, 가려 둔 글, 세무사 확인 요청)는 어느 탭에서나 보인다
  const [reports, hidden, semusaChecks] = await Promise.all([getOpenReports(), getHiddenItems(), getSemusaChecks()]);
  const recent = tab === "content" ? await getRecentContent(q) : null;
  const members = tab === "members" ? await getMembers(q) : null;
  const verified = new Set(semusaChecks.items.filter((c) => c.status === "verified").map((c) => c.userId));
  const days = PERIODS.find((d) => String(d) === sp.days) ?? 30;
  const sources = tab === "sources" ? await getSourceStats(days) : null;
  const waitingSemusa = semusaChecks.items.filter((c) => c.status === "requested");
  const counts: Record<Tab, number> = { reports: reports.items.length, content: hidden.items.length, members: waitingSemusa.length, sources: 0 };

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <h1 className="text-2xl font-extrabold text-gray-900">운영자 화면</h1>
      <nav className="mt-4 flex gap-1 border-b border-gray-200" aria-label="운영자 화면 탭">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "reports" ? "/admin" : `/admin?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={`-mb-px inline-flex h-11 items-center gap-1.5 border-b-2 px-3 text-[15px] ${
              tab === t.id ? "border-brand-600 font-semibold text-gray-900" : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {t.label}
            {counts[t.id] > 0 && (
              <span className={`rounded-full px-1.5 text-xs font-bold leading-5 ${t.id === "reports" ? "bg-red-500 text-white" : "bg-gray-200 text-gray-700"}`}>
                {counts[t.id]}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {tab === "reports" && (
        <section className="mt-5 space-y-3" aria-label="처리 기다리는 신고">
          {reports.failed ? (
            <Failed />
          ) : reports.items.length === 0 ? (
            <Empty>처리할 신고가 없어요.</Empty>
          ) : (
            reports.items.map((g) => (
              <article key={g.key} className={card}>
                <Target t={g} />
                <p className="mt-3 text-sm text-gray-800">
                  <b className="font-semibold text-red-600">신고 {g.reporters.length}건</b>
                  {" · "}
                  {Object.entries(g.reasons).map(([r, n]) => `${REPORT_REASON_LABEL[r] ?? r}${n > 1 ? ` ${n}` : ""}`).join(", ")}
                </p>
                <p className="mt-0.5 break-words text-xs text-gray-500">
                  {g.firstAt}부터 · 신고한 회원: {g.reporters.join(", ")}
                </p>
                {g.notes.length > 0 && (
                  <ul className="mt-2 space-y-1 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
                    {g.notes.map((n, i) => (
                      <li key={i} className="break-words">“{n}”</li>
                    ))}
                  </ul>
                )}
                <div className={actions}>
                  <AdminAction op="hide" tone="strong" target={label(g)} postId={g.postId} commentId={g.commentId} />
                  <AdminAction op="delete" tone="danger" target={label(g)} postId={g.postId} commentId={g.commentId} />
                  <AdminAction op="dismiss" target={label(g)} postId={g.postId} commentId={g.commentId} />
                  <AdminAction op="write_ban" label="글쓴이 제한" target={g.authorName} userId={g.authorId} />
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {tab === "content" && (
        <>
          <section className="mt-5" aria-label="가려 둔 글과 댓글">
            <h2 className="text-sm font-semibold text-gray-500">가려 둔 글·댓글 {hidden.items.length}</h2>
            <div className="mt-2 space-y-3">
              {hidden.failed ? (
                <Failed />
              ) : hidden.items.length === 0 ? (
                <p className="rounded-xl bg-gray-50 px-4 py-4 text-sm text-gray-500">가려 둔 글이 없어요.</p>
              ) : (
                hidden.items.map((h) => (
                  <article key={h.key} className={card}>
                    <Target t={h} />
                    <p className="mt-3 break-words text-sm text-gray-800">사유: {h.reason}</p>
                    <p className={`mt-0.5 text-xs ${h.days >= 23 ? "font-semibold text-red-600" : "text-gray-500"}`}>
                      {h.hiddenAt}에 가림 · {h.days}일 지남 {h.days >= 30 ? "(30일을 넘겼어요. 다시 보이게 하거나 삭제해 주세요)" : `(30일까지 ${30 - h.days}일)`}
                    </p>
                    <div className={actions}>
                      <AdminAction op="restore" tone="strong" target={label(h)} postId={h.postId} commentId={h.commentId} />
                      <AdminAction op="delete" tone="danger" target={label(h)} postId={h.postId} commentId={h.commentId} />
                      <AdminAction op="write_ban" label="글쓴이 제한" target={h.authorName} userId={h.authorId} />
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
          <section className="mt-8" aria-label="최근 글과 댓글">
            <h2 className="text-sm font-semibold text-gray-500">{q ? `“${q}” 찾은 글·댓글` : "최근 글·댓글"}</h2>
            <Search tab="content" q={q} placeholder="제목·내용에서 찾기" />
            <div className="mt-3 space-y-3">
              {!recent || recent.failed ? (
                <Failed />
              ) : recent.items.length === 0 ? (
                <Empty>{q ? "찾은 글이 없어요." : "아직 글이 없어요."}</Empty>
              ) : (
                recent.items.map((r) => (
                  <article key={r.key} className={card}>
                    <Target t={r} />
                    <div className={actions}>
                      <AdminAction op="hide" target={label(r)} postId={r.postId} commentId={r.commentId} />
                      <AdminAction op="delete" tone="danger" target={label(r)} postId={r.postId} commentId={r.commentId} />
                      <AdminAction op="write_ban" label="글쓴이 제한" target={r.authorName} userId={r.authorId} />
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </>
      )}

      {tab === "members" && (
        <section className="mt-5" aria-label="회원">
          <SemusaChecks checks={semusaChecks} />
          <Search tab="members" q={q} placeholder="닉네임으로 찾기" />
          {!members || members.failed ? (
            <div className="mt-3"><Failed /></div>
          ) : members.items.length === 0 ? (
            <Empty>찾은 회원이 없어요.</Empty>
          ) : (
            <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-200">
              {members.items.map((m) => (
                <li key={m.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold text-gray-900">{m.nickname}</p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {m.role || "하시는 일 없음"}
                        {m.role === "세무사" && !semusaChecks.failed && (verified.has(m.id) ? <span className="text-brand-700"> (확인됨)</span> : <span className="text-amber-700"> (확인 전)</span>)}
                        {" · "}가입 {m.joined} · 글 {m.posts} · 댓글 {m.comments}
                        {m.warns > 0 && <> · <span className="text-amber-700">경고 {m.warns}</span></>}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {m.role === "세무사" && !verified.has(m.id) && !semusaChecks.failed && (
                        <AdminAction op="semusa_ok" label="세무사 확인" target={m.nickname} userId={m.id} />
                      )}
                      {m.ban ? (
                        <AdminAction op="lift" label="제한 풀기" tone="strong" target={m.nickname} sanctionId={m.ban.id} />
                      ) : (
                        <>
                          <AdminAction op="warn" target={m.nickname} userId={m.id} />
                          <AdminAction op="write_ban" target={m.nickname} userId={m.id} />
                        </>
                      )}
                    </div>
                  </div>
                  {m.ban && (
                    <p className="mt-2 break-words rounded-lg bg-amber-50 px-3 py-2 text-sm text-gray-800">
                      글쓰기 제한 중 ({m.ban.untilText}) · 사유: {m.ban.reason}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {members && !members.failed && members.items.length >= 50 && (
            <p className="mt-2 text-xs text-gray-500">50명까지 보여요. 더 찾으려면 닉네임으로 찾아 주세요.</p>
          )}
        </section>
      )}
      {tab === "sources" && sources && <Sources stats={sources} days={days} />}
    </div>
  );
}

/** 홍보 유입 경로: 꼬리표(utm_source·utm_medium·utm_campaign)별 방문·가입 */
function Sources({ stats, days }: { stats: Awaited<ReturnType<typeof getSourceStats>>; days: number }) {
  const total = stats.items.reduce((a, r) => ({ v: a.v + r.visits, s: a.s + r.signups }), { v: 0, s: 0 });
  return (
    <section className="mt-5" aria-label="홍보 유입 경로">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5" role="group" aria-label="기간">
          {PERIODS.map((d) => (
            <Link
              key={d}
              href={d === 30 ? "/admin?tab=sources" : `/admin?tab=sources&days=${d}`}
              aria-current={d === days ? "true" : undefined}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm ${
                d === days ? "border-brand-600 bg-brand-600 font-semibold text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              {d}일
            </Link>
          ))}
        </div>
        {!stats.failed && (
          <p className="text-sm text-gray-600">
            방문 <b className="font-semibold text-gray-900">{total.v}</b> · 가입 <b className="font-semibold text-gray-900">{total.s}</b>
          </p>
        )}
      </div>
      <div className="mt-3">
        {stats.failed ? (
          <Failed />
        ) : stats.items.length === 0 ? (
          <Empty>이 기간에 꼬리표 주소로 들어온 방문이 없어요.</Empty>
        ) : (
          <div className="overflow-hidden rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-2 font-medium">어디서 · 방식 · 홍보</th>
                  <th className="w-16 px-3 py-2 text-right font-medium">방문</th>
                  <th className="w-16 px-3 py-2 text-right font-medium">가입</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {stats.items.map((r) => (
                  <tr key={`${r.source}|${r.medium}|${r.campaign}`}>
                    <td className="break-all px-3 py-2">
                      <span className="font-semibold text-gray-900">{r.source}</span>
                      {(r.medium || r.campaign) && (
                        <span className="block text-xs text-gray-500">{[r.medium || "-", r.campaign || "-"].join(" · ")}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.visits}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-gray-900">{r.signups}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-3 break-words rounded-lg bg-gray-50 px-3 py-2 text-xs leading-5 text-gray-600">
        홍보 주소 끝에 꼬리표를 붙이면 여기서 셉니다. 예: www.semuin.co.kr/?utm_source=naver_cafe&utm_medium=post&utm_campaign=open
        <br />
        영문 소문자·숫자·. _ - 만, 40자까지. 방문은 탭마다 한 번, 가입은 꼬리표 주소로 들어와 30일 안에 가입한 회원만 셉니다. 운영자 기기·화면 점검 방문은 빠집니다.
      </p>
    </section>
  );
}

function Search({ tab, q, placeholder }: { tab: Tab; q: string; placeholder: string }) {
  return (
    <form action="/admin" className="mt-2 flex gap-2" role="search">
      <input type="hidden" name="tab" value={tab} />
      <input
        type="search"
        name="q"
        defaultValue={q}
        maxLength={40}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 min-w-0 flex-1 rounded-lg border border-gray-300 px-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
      />
      <button type="submit" className="h-11 shrink-0 rounded-lg border border-gray-300 px-4 text-sm text-gray-700 hover:bg-gray-50">찾기</button>
    </form>
  );
}

/** 세무사 확인 요청(DB 0022). 기다리는 요청은 성명·사무소명·전화와 확인·반려 단추, 처리한 것은 접어 둔다 */
function SemusaChecks({ checks }: { checks: Awaited<ReturnType<typeof getSemusaChecks>> }) {
  if (checks.failed) return <div className="mb-5"><Failed /></div>;
  const waiting = checks.items.filter((c) => c.status === "requested");
  const done = checks.items.filter((c) => c.status !== "requested");
  return (
    <div className="mb-6">
      <h2 className="text-sm font-semibold text-gray-700">세무사 확인 요청 {waiting.length > 0 && <span className="text-brand-700">{waiting.length}</span>}</h2>
      <p className="mt-1 text-xs text-gray-500">한국세무사회 ‘세무사 찾기’ 등에서 성명·사무소명을 맞춰 본 뒤 확인해 주세요.</p>
      {waiting.length === 0 ? (
        <p className="mt-2 rounded-xl border border-gray-200 px-4 py-4 text-sm text-gray-500">기다리는 요청이 없어요.</p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200">
          {waiting.map((c) => (
            <li key={c.userId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
              <div className="min-w-0">
                <p className="break-words text-[15px] font-semibold text-gray-900">{c.realName} · {c.office}</p>
                <p className="mt-0.5 break-words text-xs text-gray-500">
                  닉네임 {c.nickname}{c.phone && <> · 전화 {c.phone}</>} · 요청 {c.requestedAt}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <AdminAction op="semusa_ok" label="확인" tone="strong" target={`${c.realName} · ${c.office} (${c.nickname})`} userId={c.userId} />
                <AdminAction op="semusa_no" label="반려" target={`${c.realName} · ${c.office} (${c.nickname})`} userId={c.userId} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-gray-600">처리한 요청 {done.length}건</summary>
          <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200">
            {done.map((c) => (
              <li key={c.userId} className="px-4 py-2.5 text-sm text-gray-700">
                <span className="font-semibold text-gray-900">{c.nickname}</span>
                {c.office && <> · {c.office}</>} · {c.status === "verified" ? "확인됨" : `반려 (${c.rejectReason})`} · {c.decidedAt}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
