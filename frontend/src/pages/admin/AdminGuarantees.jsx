import { api } from '../../api.js';
import { Alert, Badge, useLoad } from '../../components/common.jsx';
import { dateTime, won } from '../../format.js';

export default function AdminGuarantees() {
  const { data, error } = useLoad(() => api('/admin/guarantees'), []);
  return (
    <>
      <h1>최저가 보장 내역</h1>
      <p className="muted">주문 확정 시 할인 여부와 관계없이 주문당 1건씩 저장된 비교 결과입니다. 이후 가격이 바뀌어도 당시 근거가 유지됩니다.</p>
      <Alert error={error} />
      {data && (
        <div className="stats">
          <div className="stat"><span>비교 건수</span><strong>{data.summary.count}</strong></div>
          <div className="stat"><span>보장 적용</span><strong>{data.summary.guaranteed_count}</strong></div>
          <div className="stat"><span>보장 할인 합계 (거절 제외)</span><strong>{won(data.summary.guarantee_total)}</strong></div>
        </div>
      )}
      <div className="card table-scroll">
        <table className="table">
          <thead>
            <tr><th>보장ID</th><th>주문</th><th>음식점</th><th>비교일시</th><th className="num">당사</th><th>비교 플랫폼</th><th className="num">타사 최저</th><th className="num">차이율</th><th className="num">보장금액</th><th>판정</th><th className="num">결제</th></tr>
          </thead>
          <tbody>
            {data?.guarantees.map((g) => (
              <tr key={g.guarantee_id}>
                <td>#{g.guarantee_id}</td>
                <td>#{g.order_id} <Badge>{g.order_status}</Badge></td>
                <td>{g.restaurant_name}</td>
                <td>{dateTime(g.compared_at)}</td>
                <td className="num">{won(g.our_amount)}</td>
                <td>{g.compared_platform_name || '-'}</td>
                <td className="num">{won(g.other_lowest_amount)}</td>
                <td className="num">{g.price_diff_rate === null ? '-' : `${g.price_diff_rate}%`}</td>
                <td className="num">{won(g.guarantee_amount)}</td>
                <td>{g.is_guaranteed ? <Badge tone="teal">보장</Badge> : <Badge tone="gray">{g.no_guarantee_reason}</Badge>}</td>
                <td className="num">{won(g.final_amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
