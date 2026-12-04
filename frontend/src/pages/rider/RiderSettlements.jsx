import { api } from '../../api.js';
import { Alert, Badge, Empty, useLoad } from '../../components/common.jsx';
import { dateTime, won } from '../../format.js';

export default function RiderSettlements() {
  const { data, error } = useLoad(() => api('/rider/settlements'), []);
  return (
    <>
      <h1>라이더 정산 내역</h1>
      <p className="muted">정산금액 = 기간 내 완료 배달의 배달료 합계.</p>
      <Alert error={error} />
      {data?.settlements.length === 0 && <Empty>아직 정산 내역이 없습니다.</Empty>}
      {data?.settlements.map((s) => (
        <section key={s.settlement_id} className="card">
          <div className="row between wrap"><strong>정산 #{s.settlement_id}</strong><Badge>{s.payout_status}</Badge></div>
          <p className="muted small">기간 {s.period_start} ~ {s.period_end} · {s.transaction_count}건</p>
          <table className="table">
            <thead><tr><th>배달</th><th>주문</th><th>음식점</th><th>완료일시</th><th className="num">배달료</th></tr></thead>
            <tbody>{s.transactions.map((t) => <tr key={t.delivery_id}><td>#{t.delivery_id}</td><td>#{t.order_id}</td><td>{t.restaurant_name}</td><td>{dateTime(t.completed_at)}</td><td className="num">{won(t.delivery_fee)}</td></tr>)}</tbody>
            <tfoot><tr><th colSpan={4}>합계</th><th className="num">{won(s.settlement_amount)}</th></tr></tfoot>
          </table>
        </section>
      ))}
      <section className="card">
        <h2>정산 대기 중인 완료 배달</h2>
        {data?.unsettled.length === 0 && <p className="muted">없음</p>}
        {data?.unsettled.length > 0 && (
          <table className="table">
            <thead><tr><th>배달</th><th>완료일시</th><th className="num">배달료</th></tr></thead>
            <tbody>{data.unsettled.map((t) => <tr key={t.delivery_id}><td>#{t.delivery_id}</td><td>{dateTime(t.completed_at)}</td><td className="num">{won(t.delivery_fee)}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
