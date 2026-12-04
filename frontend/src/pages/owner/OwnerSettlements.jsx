import { api } from '../../api.js';
import { Alert, Badge, Empty, useLoad } from '../../components/common.jsx';
import { dateTime, won } from '../../format.js';

export default function OwnerSettlements() {
  const { data, error } = useLoad(() => api('/owner/settlements'), []);
  return (
    <>
      <h1>음식점 정산 내역</h1>
      <p className="muted">정산금액 = 완료 주문 메뉴금액 합계 − 주문 중개 수수료(주문 당시 수수료율). 최저가 보장 할인은 플랫폼이 부담하므로 차감하지 않습니다.</p>
      <Alert error={error} />
      {data?.settlements.length === 0 && <Empty>아직 정산 내역이 없습니다.</Empty>}
      {data?.settlements.map((s) => (
        <section key={s.settlement_id} className="card">
          <div className="row between wrap">
            <strong>정산 #{s.settlement_id} · {s.restaurant_name}</strong>
            <Badge>{s.payout_status}</Badge>
          </div>
          <p className="muted small">기간 {s.period_start} ~ {s.period_end} · {s.transaction_count}건</p>
          <table className="table">
            <thead><tr><th>주문</th><th>완료일시</th><th className="num">메뉴매출</th><th className="num">수수료</th><th className="num">정산금액</th></tr></thead>
            <tbody>
              {s.transactions.map((t) => (
                <tr key={t.order_id}><td>#{t.order_id}</td><td>{dateTime(t.completed_at)}</td><td className="num">{won(t.menu_amount)}</td><td className="num">{won(t.commission_amount)}</td><td className="num">{won(t.payout_amount)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><th colSpan={2}>합계</th><th className="num">{won(s.menu_amount_total)}</th><th className="num">{won(s.commission_total)}</th><th className="num">{won(s.settlement_amount)}</th></tr></tfoot>
          </table>
        </section>
      ))}
      <section className="card">
        <h2>정산 대기 중인 완료 주문</h2>
        {data?.unsettled.length === 0 && <p className="muted">없음</p>}
        {data?.unsettled.length > 0 && (
          <table className="table">
            <thead><tr><th>주문</th><th>음식점</th><th>완료일시</th><th className="num">예상 정산금액</th></tr></thead>
            <tbody>{data.unsettled.map((t) => <tr key={t.order_id}><td>#{t.order_id}</td><td>{t.restaurant_name}</td><td>{dateTime(t.completed_at)}</td><td className="num">{won(t.payout_amount)}</td></tr>)}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
