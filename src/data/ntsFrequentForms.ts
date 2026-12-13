/**
 * 국세청 국세법령정보시스템 「별표·서식 › 자주찾는서식」 목록에서 세법 별지 서식만 옮긴 것.
 * 양식 화면 맨 위 "자주 찾는 서식"에 쓰고, 국가법령정보센터 서식 목록과 법령명·별지 번호로 짝을 맞춘다.
 * 출처: https://taxlaw.nts.go.kr/af/USEAFD001M.do (신고납부·조세불복·납세자보호·세무조사·기타서식)
 */
export const NTS_FREQUENT_SOURCE = {
  label: "국세청 자주찾는서식",
  url: "https://taxlaw.nts.go.kr/af/USEAFD001M.do",
};

/** law: 법령명(국가법령정보센터 표기), label: "[별지 제40호서식]" */
export const NTS_FREQUENT_FORMS: { law: string; label: string }[] = [];
