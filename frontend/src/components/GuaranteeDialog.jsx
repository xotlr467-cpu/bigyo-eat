// 최저가 보장 조건 안내 (README §최저가 보장 방식과 동일한 규칙)
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function GuaranteeDialog({ open, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="guarantee-title" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id="guarantee-title">최저가 보장은 이렇게 적용돼요</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기"><X size={20} aria-hidden="true" /></button>
        </div>
        <p>같은 음식점의 같은 메뉴·수량으로 <strong>메뉴금액 + 배달팁</strong> 총액을 타 플랫폼과 비교해요. 장바구니에 담으면 바로 계산되고, 결제할 때 서버가 한 번 더 확인해요.</p>
        <ul className="rule-list">
          <li className="rule yes">
            <strong>비교잇이 더 비싸고 차이가 10% 이하</strong>
            <span>두 총액의 차액을 결제 금액에서 할인해요.</span>
          </li>
          <li className="rule">
            <strong>비교잇이 더 비싸고 차이가 10% 초과</strong>
            <span>보장 대상이 아니라 할인하지 않아요.</span>
          </li>
          <li className="rule">
            <strong>비교잇이 같거나 더 저렴</strong>
            <span>이미 최저가라 할인이 필요 없어요.</span>
          </li>
          <li className="rule">
            <strong>비교할 플랫폼이 없음</strong>
            <span>담은 메뉴 전부의 가격과 배달팁이 등록된 플랫폼만 비교해요.</span>
          </li>
        </ul>
        <div className="formula">
          <span>가격차이율 = (비교잇 총액 − 타 플랫폼 최저 총액) ÷ 타 플랫폼 최저 총액 × 100</span>
          <span>최종 결제금액 = 비교잇 총액 − 보장 할인</span>
        </div>
        <p className="small muted">계산 예시: 비교잇 26,000원, 타 플랫폼 최저 24,500원이면 차이율 약 6.12%로 1,500원을 할인해 24,500원을 결제해요. 할인은 플랫폼이 부담해 음식점·라이더 정산에는 영향이 없어요.</p>
        <button type="button" className="btn block" onClick={onClose}>확인</button>
      </div>
    </dialog>
  );
}
