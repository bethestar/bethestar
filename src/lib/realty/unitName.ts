/**
 * 동·호 이름 뒤에 "동"·"호"를 붙인다. 원자료 이름에 이미 붙어 있으면 한 번만 남긴다.
 * 상업용건물 기준시가 원자료에는 "비동", "에이동", "은행호"처럼 이름 끝에 동·호가 이미 붙은 값이 있어
 * 그대로 붙이면 "비동동", "은행호호"가 된다(2026-12-22 평가 지적). 숫자뿐인 이름("101")은 "101동"이 된다.
 */
export function withUnit(name: string, unit: "동" | "호"): string {
  const base = name.trim().replace(new RegExp(`${unit}+$`), "");
  return base ? `${base}${unit}` : name.trim();
}
