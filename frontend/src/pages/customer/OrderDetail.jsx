import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { Alert, Badge, useAction, useLoad } from '../../components/common.jsx';
import { GuaranteeSummary } from '../../components/PriceComparison.jsx';
import RiderMap from '../../components/RiderMap.jsx';
import { ago, dateTime, secondsBetween, won } from '../../format.js';

const FLOW = ['결제완료', '조리중', '조리완료', '배달중', '배달완료'];
const POLL_MS = 10_000;
const STALE_SECONDS = 60;

function Progress({ status }) {
  if (status === '거절') return <div className="alert error">점주가 주문을 거절했습니다. 결제가 취소되었습니다.</div>;
  const idx = FLOW.indexOf(status);
  return (
    <ol className="progress">
      {FLOW.map((s, i) => <li key={s} className={i < idx ? 'done' : i === idx ? 'current' : ''}>{s}</li>)}
    </ol>
  );
}

function LiveLocation({ orderId, deliveryStatus }) {
  const [loc, setLoc] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await api(`/orders/${orderId}/delivery/location`);
        if (!stop) { setLoc(r); setError(null); }
      } catch (e) {
        if (!stop) setError(e);
      }
    };
    tick();
    const t = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(t); };
  }, [orderId, deliveryStatus]);

  if (error) return <Alert error={error} />;
  if (!loc) return <p className="muted">라이더 위치 확인 중…</p>;
  if (!loc.location) {
    return <div className="alert info">라이더({loc.rider_name})가 아직 위치를 공유하지 않았습니다. 위치 공유는 라이더가 동의하고 배달 화면을 열어 둔 동안에만 전송됩니다.</div>;
  }
  const age = secondsBetween(loc.server_time, loc.location.updated_at);
  const stale = age > STALE_SECONDS;
  return (
    <div>
      <RiderMap latitude={loc.location.latitude} longitude={loc.location.longitude} label={`${loc.rider_name} 라이더`} />
      <p className={`small ${stale ? 'warn-text' : 'muted'}`}>
        마지막 위치 갱신: {dateTime(loc.location.updated_at)} ({ago(age)})
        {stale && ' — 위치가 한동안 갱신되지 않았습니다. 실시간 위치가 아닐 수 있습니다.'}
      </p>
    </div>
  );
}

function ReviewForm({ orderId, onDone }) {
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const { busy, error, run } = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const r = await run(() => api(`/orders/${orderId}/review`, { method: 'POST', body: { rating, content } }));
    if (r) onDone();
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>리뷰 작성</h2>
      <div className="stars-input" role="radiogroup" aria-label="평점">
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} role="radio" aria-checked={rating === n} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>
        ))}
        <span className="muted">{rating}점</span>
      </div>
      <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={3} placeholder="맛, 배달은 어땠나요? (선택)" maxLength={2000} />
      <Alert error={error} />
      <button className="btn" disabled={busy}>{busy ? '등록 중…' : '리뷰 등록'}</button>
    </form>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { data: o, error, reload } = useLoad(() => api(`/orders/${id}`), [id]);
  const active = o && !['배달완료', '거절'].includes(o.order_status);

  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(reload, POLL_MS);
    return () => clearInterval(t);
  }, [active, reload]);

  if (error) return <Alert error={error} />;
  if (!o) return <p className="muted">불러오는 중…</p>;
  const g = o.guarantee;
  const showMap = ['배차완료', '배달중'].includes(o.delivery_status);

  return (
    <>
      <Link to="/orders" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> 주문 내역</Link>
      {location.state?.justOrdered && <Alert kind="success">결제가 완료되었습니다. 점주가 주문을 확인하고 있습니다.</Alert>}
      <div className="row between wrap">
        <h1 className="order-title">{o.restaurant_name} <span className="muted">#{o.order_id}</span></h1>
        <div className="row gap"><Badge>{o.order_status}</Badge><Badge>{o.payment_status}</Badge></div>
      </div>
      <Progress status={o.order_status} />
      {o.reject_reason && <p><strong>거절 사유:</strong> {o.reject_reason}</p>}

      <div className="two-col">
        <section className="card">
          <h2>배달</h2>
          {!o.delivery_id && o.order_status !== '거절' && <p className="muted">조리가 끝나면 배차가 시작됩니다.</p>}
          {o.delivery_id && <p>배달 상태 <Badge>{o.delivery_status}</Badge> {o.completed_at && <span className="muted small">완료 {dateTime(o.completed_at)}</span>}</p>}
          {showMap && <LiveLocation orderId={o.order_id} deliveryStatus={o.delivery_status} />}
          {o.delivery_status === '배달완료' && <p className="muted small">배달이 끝나 라이더 위치는 더 이상 제공되지 않습니다.</p>}
          <dl className="kv">
            <dt>배송지</dt><dd>{o.delivery_address} {o.delivery_address_detail}</dd>
            <dt>수령연락처</dt><dd>{o.recipient_phone}</dd>
            <dt>요청사항</dt><dd>{o.request_note || '-'}</dd>
            <dt>주문일시</dt><dd>{dateTime(o.ordered_at)}</dd>
            <dt>결제수단</dt><dd>{o.payment_method}</dd>
          </dl>
        </section>

        <section className="card">
          <h2>결제 내역</h2>
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>메뉴</th><th className="num">수량</th><th className="num">주문단가</th><th className="num">금액</th></tr></thead>
              <tbody>
                {o.items.map((it) => (
                  <tr key={it.menu_id}><td>{it.name}</td><td className="num">{it.quantity}</td><td className="num">{won(it.unit_price)}</td><td className="num">{won(it.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="bill">
            <div><dt>메뉴금액</dt><dd>{won(o.menu_amount)}</dd></div>
            <div><dt>배달팁</dt><dd>{won(o.delivery_tip)}</dd></div>
            <div className={g?.guarantee_amount > 0 ? 'discount' : ''}>
              <dt>최저가 보장 할인</dt><dd>{g?.guarantee_amount > 0 ? `−${won(g.guarantee_amount)}` : won(0)}</dd>
            </div>
            <div className="final-amount"><dt>최종결제금액</dt><dd>{won(o.final_amount)}</dd></div>
          </dl>
          {g && (
            <>
              <h3>주문 당시 가격 비교 결과</h3>
              <dl className="kv">
                <dt>비교일시</dt><dd>{dateTime(g.compared_at)}</dd>
                <dt>비교잇 총액</dt><dd>{won(g.our_amount)}</dd>
                <dt>타사 최저</dt><dd>{g.compared_platform_name ? `${g.compared_platform_name} ${won(g.other_lowest_amount)}` : '비교 불가'}</dd>
                <dt>가격차이율</dt><dd>{g.price_diff_rate === null ? '-' : `${g.price_diff_rate}%`}</dd>
              </dl>
              <GuaranteeSummary result={g} />
            </>
          )}
        </section>
      </div>

      {o.order_status === '배달완료' && !o.review && <ReviewForm orderId={o.order_id} onDone={reload} />}
      {o.review && (
        <section className="card">
          <h2>내 리뷰</h2>
          <span className="stars" role="img" aria-label={`평점 5점 만점에 ${o.review.rating}점`}>
            {'★'.repeat(o.review.rating)}<span className="stars-off">{'★'.repeat(5 - o.review.rating)}</span>
          </span>
          {o.review.content && <p>{o.review.content}</p>}
          <span className="muted small">{dateTime(o.review.created_at)}</span>
        </section>
      )}
    </>
  );
}
