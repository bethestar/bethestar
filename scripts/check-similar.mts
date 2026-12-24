/** 비슷한 질문 찾기 낱말 규칙 점검: npm run similar:check */
import { questionKeywords, similarScore } from "../src/lib/similarQuestions.ts";

let bad = 0;
let n = 0;
const same = (name: string, got: unknown, want: unknown) => {
  n++;
  if (JSON.stringify(got) === JSON.stringify(want)) return;
  bad++;
  console.error(`다름 ${name}\n  나온 값: ${JSON.stringify(got)}\n  기대:    ${JSON.stringify(want)}`);
};
same("조사 떼기", questionKeywords("상속받은 주택을 먼저 팔아야 하나요"), ["상속받", "주택", "먼저", "팔아야"]);
same("흔한 말 빼기", questionKeywords("퇴사자 연말정산 환급금은 어떻게 처리하나요?"), ["퇴사자", "연말정산", "환급금"]);
same("한 글자·숫자 빼기", questionKeywords("집 2채 1년 보유"), ["보유"]);
same("너무 짧아지면 조사 두기", questionKeywords("부가 신고"), ["부가", "신고"]);
same("빈 제목", questionKeywords("  "), []);
same("기호", questionKeywords("4대보험(국민연금) 상실신고"), ["4대보험", "국민연금", "상실신고"]);
const k = questionKeywords("중도 퇴사자 연말정산 환급금 분개");
same("비슷한 질문", similarScore(k, "퇴사자 연말정산 환급금 처리 분개 질문") > 0, true);
same("하나만 겹치면 아님", similarScore(k, "연말정산 간소화 자료 열리는 날"), 0);
same("띄어쓰기 달라도 찾음", similarScore(questionKeywords("일시적2주택 비과세"), "일시적 2주택 비과세 기한") > 0, true);
console.log(`${n}건, 다름 ${bad}건`);
if (bad) process.exit(1);
