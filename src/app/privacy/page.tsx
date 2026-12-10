// 개인정보 처리방침. 「개인정보 보호법」 제30조제1항(포함 사항)·시행령 제31조(추가 사항·홈페이지 게재),
// 제28조의8제1항제3호가목(국외 이전 사항을 처리방침에 공개)에 맞춰 쓴다.
// 처리 항목·보유 기간은 supabase/migrations/0001_community.sql·0002_delete_account.sql·0004_bookmarks.sql 과 맞아야 한다.

export const metadata = { title: "개인정보 처리방침 | 세무인" };

/** 개인정보 보호책임자 (법 제30조제1항제6호) */
const OFFICER = { name: "최은희", contact: "semuin.help@gmail.com" };
const EFFECTIVE = "2026년 12월 10일";

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6">
      <h1 className="text-2xl font-bold text-gray-900">개인정보 처리방침</h1>
      <p className="mt-2 text-sm text-gray-500">
        세무인(www.semuin.co.kr, 이하 &ldquo;세무인&rdquo;)은 「개인정보 보호법」에 따라 회원의 개인정보를 보호하고 관련 고충을 신속하게 처리하기 위해
        다음과 같이 개인정보 처리방침을 정해 공개합니다.
      </p>

      <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-gray-700 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-gray-900 [&_li]:ml-5 [&_li]:list-disc [&_table]:w-full [&_td]:border [&_td]:border-gray-200 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:border [&_th]:border-gray-200 [&_th]:bg-gray-50 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left">
        <section>
          <h2>1. 처리 목적</h2>
          <ul>
            <li>회원 가입과 관리: 본인 확인, 로그인, 회원 자격 유지·관리, 탈퇴 처리</li>
            <li>커뮤니티 서비스 제공: 글·댓글·추천 작성과 작성자(닉네임·하시는 일) 표시</li>
            <li>즐겨찾기 제공: 회원이 고른 법령 조문·판례·심판례를 모아 본인에게만 보여 줌</li>
            <li>문의·고충 처리와 부정 이용 방지</li>
          </ul>
        </section>

        <section>
          <h2>2. 처리하는 개인정보 항목</h2>
          <ul>
            <li>이메일로 가입: 이메일 주소, 비밀번호(암호화하여 저장), 닉네임, 하시는 일(세무사·사무소 직원·경리·기타 중 선택)</li>
            <li>
              카카오로 가입: 카카오가 제공하는 회원 식별값, 닉네임, 프로필 사진, 하시는 일(가입 뒤 선택). 이메일은 받지 않습니다.
            </li>
            <li>서비스 이용 중 생성되는 정보: 작성한 글·댓글·추천 기록, 즐겨찾기 목록, 접속 기록(IP 주소, 접속 일시, 브라우저 정보), 로그인 유지용 쿠키</li>
          </ul>
        </section>

        <section>
          <h2>3. 처리 및 보유 기간</h2>
          <p>
            회원 정보와 작성한 글·댓글·추천, 즐겨찾기 목록은 회원 탈퇴 시까지 보유합니다. 접속 기록은 아래 6번의 처리 위탁 업체가 서비스 운영을 위해 자동으로 남기며,
            각 업체의 보관 정책에 따른 기간 동안 보관됩니다.
          </p>
        </section>

        <section>
          <h2>4. 파기 절차와 방법</h2>
          <p>
            회원이 &lsquo;내 정보 → 회원 탈퇴&rsquo;로 탈퇴하면 회원 계정, 프로필, 작성한 글·댓글·추천, 즐겨찾기 목록이 데이터베이스에서 즉시 삭제됩니다. 전자 파일 형태의
            정보는 복구할 수 없는 방법으로 삭제합니다. 법령에 따라 보존해야 하는 정보는 현재 없습니다.
          </p>
        </section>

        <section>
          <h2>5. 제3자 제공</h2>
          <p>세무인은 회원의 개인정보를 제3자에게 제공하지 않습니다.</p>
        </section>

        <section>
          <h2>6. 처리 위탁과 국외 이전</h2>
          <p>
            세무인은 서비스 운영을 위해 아래 업체에 개인정보 처리를 위탁하며, 세 업체 모두 국외 사업자입니다. 이는 회원과의 서비스 이용 계약을 이행하기 위해
            필요한 처리위탁·보관으로서, 「개인정보 보호법」 제28조의8제1항제3호가목에 따라 아래 사항을 이 처리방침에 공개합니다.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="text-sm">
              <thead>
                <tr>
                  <th>이전받는 자 (연락처)</th>
                  <th>이전 국가</th>
                  <th>위탁 업무·이용 목적</th>
                  <th>이전 항목</th>
                  <th>보유·이용 기간</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Vercel Inc. (privacy@vercel.com)</td>
                  <td>미국 등 Vercel 서버 소재국</td>
                  <td>웹사이트 호스팅과 서버 운영</td>
                  <td>접속 기록, 서비스 이용 중 주고받는 정보</td>
                  <td>위탁 계약 종료 또는 회원 탈퇴 시까지(접속 기록은 업체 보관 정책에 따름)</td>
                </tr>
                <tr>
                  <td>Supabase Pte. Ltd. (privacy@supabase.com)</td>
                  <td>회원 데이터 저장 위치: 대한민국(서울 데이터센터). 업체 소재국: 싱가포르</td>
                  <td>회원 데이터베이스 보관, 로그인·인증</td>
                  <td>2번의 회원 정보와 글·댓글·추천 기록, 즐겨찾기 목록</td>
                  <td>회원 탈퇴 또는 위탁 계약 종료 시까지</td>
                </tr>
                <tr>
                  <td>Plus Five Five, Inc. (서비스명 Resend, support@resend.com)</td>
                  <td>미국</td>
                  <td>이메일로 가입할 때 인증 메일 발송</td>
                  <td>이메일 주소, 발송 기록</td>
                  <td>위탁 계약 종료 시까지(발송 기록은 업체 보관 정책에 따름)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3">
            이전 시기와 방법: 회원이 가입하거나 서비스를 이용할 때마다 암호화된 네트워크(HTTPS)로 전송합니다. 국외 이전을 원하지 않으면 가입하지 않거나
            탈퇴하시면 되며, 이 경우 회원 전용 기능(글·댓글·추천·즐겨찾기)을 이용할 수 없습니다.
          </p>
        </section>

        <section>
          <h2>7. 정보주체의 권리와 행사 방법</h2>
          <p>
            회원은 언제든지 개인정보 열람·정정·삭제·처리정지를 요구할 수 있습니다(「개인정보 보호법」 제35조~제37조). 닉네임과 하시는 일은 &lsquo;내 정보&rsquo;에서
            직접 고칠 수 있고, 탈퇴는 &lsquo;내 정보 → 회원 탈퇴&rsquo;에서 바로 할 수 있습니다. 그 밖의 요구는 아래 11번 연락처로 해 주시면 지체 없이
            처리합니다. 법정대리인이나 위임을 받은 사람을 통해서도 요구할 수 있습니다.
          </p>
        </section>

        <section>
          <h2>8. 만 14세 미만 아동</h2>
          <p>세무인은 만 14세 미만 아동의 회원 가입을 받지 않습니다.</p>
        </section>

        <section>
          <h2>9. 쿠키 등 자동 수집 장치</h2>
          <p>
            세무인은 로그인 상태를 유지하기 위해 쿠키를 사용합니다. 광고·행태 분석용 쿠키는 쓰지 않습니다. 브라우저 설정에서 쿠키 저장을 거부할 수 있으나,
            거부하면 로그인이 필요한 기능을 이용할 수 없습니다.
          </p>
        </section>

        <section>
          <h2>10. 안전성 확보 조치</h2>
          <ul>
            <li>비밀번호 암호화 저장, 모든 통신 HTTPS 암호화</li>
            <li>데이터베이스 행 단위 접근 제한: 회원은 본인 정보와 본인 글만 고치거나 지울 수 있음</li>
            <li>관리용 계정과 접속 키의 접근 권한 최소화</li>
          </ul>
        </section>

        <section>
          <h2>11. 개인정보 보호책임자</h2>
          <p>
            성명: {OFFICER.name}
            <br />
            이메일: <a href={`mailto:${OFFICER.contact}`} className="text-brand-700 underline">{OFFICER.contact}</a>
          </p>
        </section>

        <section>
          <h2>12. 권익침해 구제 방법</h2>
          <p>개인정보 침해에 대한 신고나 상담이 필요하면 아래 기관에 문의할 수 있습니다.</p>
          <ul>
            <li>개인정보침해 신고센터(한국인터넷진흥원): 국번 없이 118, privacy.kisa.or.kr</li>
            <li>개인정보 분쟁조정위원회: www.kopico.go.kr</li>
          </ul>
        </section>

        <section>
          <h2>13. 시행일과 변경</h2>
          <p>이 개인정보 처리방침은 {EFFECTIVE}부터 적용합니다. 내용이 바뀌면 이 페이지에 바뀐 내용과 시행일을 공개합니다.</p>
          <ul className="mt-2 text-sm text-gray-500">
            <li>2026년 12월 10일: 즐겨찾기 기능 추가에 따라 처리 목적(1번)·항목(2번)·보유(3번)·파기(4번)·위탁 이전 항목(6번)에 즐겨찾기 목록을 더함</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
