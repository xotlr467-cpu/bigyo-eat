// 가격 비교 결과 표 (B05): 플랫폼별 총액, 최저 플랫폼, 차이율, 보장 적용/제외 사유, 최종금액
import { won } from '../format.js';
import { Badge } from './common.jsx';

const REASON_TEXT = {
  당사최저가: '비교잇 금액이 타 플랫폼 최저가보다 같거나 저렴해 할인이 필요 없습니다.',
  '가격차이율10% 초과': '타 플랫폼 최저가와의 차이가 10%를 넘어 최저가 보장 대상이 아닙니다.',
  비교가능플랫폼없음: '주문한 모든 메뉴의 가격이 등록된 타 플랫폼이 없어 비교할 수 없습니다.',
};

export function GuaranteeSummary({ result }) {
  if (!result) return null;
  return (
    <div className={`guarantee ${result.is_guaranteed ? 'yes' : 'no'}`}>
      <div className="row between">
        <strong>{result.is_guaranteed ? '최저가 보장 적용' : '최저가 보장 미적용'}</strong>
        {result.no_guarantee_reason && <Badge tone="gray">{result.no_guarantee_reason}</Badge>}
      </div>
      <p className="small">
        {result.is_guaranteed
          ? `타 플랫폼 최저 총액보다 ${result.price_diff_rate}% 비싸 차액 ${won(result.guarantee_amount)}을 할인합니다.`
          : REASON_TEXT[result.no_guarantee_reason]}
      </p>
    </div>
  );
}

export default function PriceComparison({ result, compact }) {
  if (!result) return null;
  const lowestId = result.compared_platform_id;
  return (
    <div className="price-compare">
      <table className="table">
        <thead>
          <tr><th>비교 대상</th><th className="num">메뉴금액</th><th className="num">배달팁</th><th className="num">총액</th></tr>
        </thead>
        <tbody>
          <tr className="ours">
            <td><strong>비교잇</strong></td>
            <td className="num">{won(result.ours.menu_amount)}</td>
            <td className="num">{won(result.ours.delivery_tip)}</td>
            <td className="num"><strong>{won(result.ours.total)}</strong></td>
          </tr>
          {result.platforms.map((p) => (
            <tr key={p.platform_id} className={p.platform_id === lowestId ? 'lowest' : p.comparable ? '' : 'excluded'}>
              <td>
                {p.platform_name}
                {p.platform_id === lowestId && <Badge tone="teal">최저</Badge>}
                {!p.comparable && <span className="muted small"> · 제외: {p.excluded_reason}</span>}
              </td>
              <td className="num">{won(p.menu_amount)}</td>
              <td className="num">{won(p.delivery_tip)}</td>
              <td className="num">{won(p.total)}</td>
            </tr>
          ))}
          {result.platforms.length === 0 && (
            <tr><td colSpan={4} className="muted">이 음식점이 입점한 타 플랫폼이 없습니다.</td></tr>
          )}
        </tbody>
      </table>
      {!compact && (
        <dl className="kv">
          <dt>가격차이율</dt><dd>{result.price_diff_rate === null ? '비교 불가' : `${result.price_diff_rate}%`}</dd>
          <dt>보장(할인)금액</dt><dd>{won(result.guarantee_amount)}</dd>
        </dl>
      )}
      <GuaranteeSummary result={result} />
      <div className="final-amount">
        <span>최종결제금액</span>
        <strong>{won(result.final_amount)}</strong>
      </div>
    </div>
  );
}
