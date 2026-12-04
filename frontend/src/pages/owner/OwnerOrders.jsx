import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Alert, Badge, Empty, useAction, useLoad } from '../../components/common.jsx';
import { dateTime, won } from '../../format.js';

const TABS = ['', '결제완료', '조리중', '조리완료', '배달중', '배달완료', '거절'];

function OrderCard({ o, act, reload }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const doAction = (path, body, msg) => act.run(async () => {
    await api(`/owner/orders/${o.order_id}/${path}`, { method: 'POST', body });
    setRejecting(false);
    reload();
  }, msg);

  return (
    <div className="card">
      <div className="row between wrap">
        <div className="row gap">
          <strong>#{o.order_id} {o.restaurant_name}</strong>
          <Badge>{o.order_status}</Badge>
          {o.delivery_status && <Badge>{o.delivery_status}</Badge>}
        </div>
        <span className="muted small">{dateTime(o.ordered_at)}</span>
      </div>
      <ul className="cart-lines">
        {o.items.map((it) => <li key={it.menu_id}><span>{it.name} × {it.quantity}</span><span>{won(it.amount)}</span></li>)}
      </ul>
      <dl className="kv">
        <dt>메뉴금액</dt><dd>{won(o.menu_amount)} (수수료 {o.commission_rate}% · {won(o.commission_amount)})</dd>
        <dt>주문자</dt><dd>{o.customer_name} · {o.recipient_phone}</dd>
        <dt>배송지</dt><dd>{o.delivery_address} {o.delivery_address_detail}</dd>
        <dt>요청사항</dt><dd>{o.request_note || '-'}</dd>
        {o.rider_name && (<><dt>라이더</dt><dd>{o.rider_name}</dd></>)}
        {o.reject_reason && (<><dt>거절사유</dt><dd>{o.reject_reason}</dd></>)}
      </dl>
      <div className="row gap wrap">
        {o.order_status === '결제완료' && (
          <>
            <button type="button" className="btn" disabled={act.busy} onClick={() => doAction('accept', undefined, `#${o.order_id} 주문을 접수했습니다.`)}>접수 (조리 시작)</button>
            <button type="button" className="btn danger" disabled={act.busy} onClick={() => setRejecting((v) => !v)}>거절</button>
          </>
        )}
        {o.order_status === '조리중' && (
          <button type="button" className="btn" disabled={act.busy} onClick={() => doAction('cooked', undefined, `#${o.order_id} 조리완료 — 배차 대기에 등록되었습니다.`)}>조리 완료</button>
        )}
      </div>
      {rejecting && (
        <form className="row gap" onSubmit={(e) => { e.preventDefault(); doAction('reject', { reject_reason: reason }, `#${o.order_id} 주문을 거절했습니다. 결제가 취소됩니다.`); }}>
          <input className="grow" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="거절 사유 (필수)" required />
          <button className="btn danger" disabled={act.busy}>거절 확정</button>
        </form>
      )}
    </div>
  );
}

export default function OwnerOrders() {
  const [status, setStatus] = useState('');
  const { data, error, reload } = useLoad(() => api(`/owner/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`), [status]);
  const act = useAction();

  useEffect(() => {
    const t = setInterval(reload, 10_000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <>
      <div className="row between wrap">
        <h1>주문 관리</h1>
        <button type="button" className="btn ghost sm" onClick={reload}>새로고침</button>
      </div>
      <div className="chips">
        {TABS.map((t) => (
          <button type="button" key={t || 'all'} className={`chip ${status === t ? 'active' : ''}`} onClick={() => setStatus(t)}>{t || '전체'}</button>
        ))}
      </div>
      <Alert error={error || act.error} />
      <Alert kind="success">{act.notice}</Alert>
      {data?.length === 0 && <Empty>해당 상태의 주문이 없습니다.</Empty>}
      <div className="stack">
        {data?.map((o) => <OrderCard key={o.order_id} o={o} act={act} reload={reload} />)}
      </div>
    </>
  );
}
