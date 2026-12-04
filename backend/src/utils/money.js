// 금액 계산 공통 함수 (모든 금액은 정수 원)

/** 수수료금액 = 메뉴금액 × 수수료율(%) ÷ 100, 원 미만 버림 (SPEC §12). 수수료율은 소수 둘째 자리까지. */
export function commissionAmount(menuAmount, ratePercent) {
  const rateHundredths = Math.round(ratePercent * 100); // 10.00% → 1000
  return Math.floor((menuAmount * rateHundredths) / 10000);
}

/**
 * 가격차이율(%) = (당사 − 타사) ÷ 타사 × 100 을 소수 둘째 자리 반올림(half-up) 문자열로 (NUMERIC(14,2) 저장용).
 * BigInt 정수 연산으로 계산해 부동소수 오차·상한 포화를 없앤다. 판정에는 쓰지 않는다.
 */
export function diffRateString(ours, other) {
  const diff = BigInt(ours) - BigInt(other);
  const neg = diff < 0n;
  const q = (neg ? -diff : diff) * 10000n;
  const o = BigInt(other);
  let hundredths = q / o;
  if ((q % o) * 2n >= o) hundredths += 1n;
  const s = `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')}`;
  return neg && hundredths !== 0n ? `-${s}` : s;
}
