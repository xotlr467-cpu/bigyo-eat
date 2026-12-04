import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Alert, Badge, Empty, useAction, useLoad } from '../../components/common.jsx';
import { dateTime, won } from '../../format.js';
import { useLocationSharing } from './useLocationSharing.js';

const ACTIVE = ['배차완료', '배달중'];

function ManualLocation({ deliveries, act }) {
  const [id, setId] = useState('');
  const [lat, setLat] = useState('37.5826');
  const [lng, setLng] = useState('127.0106');
  if (deliveries.length === 0) return null;
  return (
    <details className="card subtle">
      <summary>시연용: 좌표 직접 전송 (GPS가 없는 PC에서 확인할 때)</summary>
      <form className="form-grid inline" onSubmit={(e) => {
        e.preventDefault();
        act.run(() => api(`/rider/deliveries/${id || deliveries[0].delivery_id}/location`, {
          method: 'PUT', body: { latitude: Number(lat), longitude: Number(lng) },
        }), '좌표를 전송했습니다.');
      }}>
        <label className="field"><span>배달</span>
          <select value={id} onChange={(e) => setId(e.target.value)}>
            {deliveries.map((d) => <option key={d.delivery_id} value={d.delivery_id}>#{d.delivery_id} {d.restaurant_name}</option>)}
          </select>
        </label>
        <label className="field"><span>위도</span><input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" /></label>
        <label className="field"><span>경도</span><input value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" /></label>
        <button className="btn" disabled={act.busy}>전송</button>
      </form>
    </details>
  );
}

export default function RiderDeliveries() {
  const me = useLoad(() => api('/me'), []);
  const available = useLoad(() => api('/rider/deliveries/available'), []);
  const mine = useLoad(() => api('/rider/deliveries/mine'), []);
  const act = useAction();
  const [consent, setConsent] = useState(false);

  const reloadAll = () => { available.reload(); mine.reload(); };
  useEffect(() => {
    const t = setInterval(() => { available.reload(); mine.reload(); }, 10_000);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeDeliveries = (mine.data || []).filter((d) => ACTIVE.includes(d.delivery_status));
  const sharing = useLocationSharing(consent, activeDeliveries.map((d) => d.delivery_id));
  const doneDeliveries = (mine.data || []).filter((d) => d.delivery_status === '배달완료');

  const post = (id, action, msg) => act.run(async () => {
    await api(`/rider/deliveries/${id}/${action}`, { method: 'POST' });
    reloadAll();
  }, msg);

  const isActive = me.data?.status === '활동중';

  return (
    <>
      <div className="row between wrap">
        <h1>배달</h1>
        {me.data && (
          <div className="row gap">
            <span className="muted">{me.data.name} · {me.data.transport_mode}</span>
            <Badge>{me.data.status}</Badge>
            <button type="button" className="btn ghost sm" disabled={act.busy}
              onClick={() => act.run(async () => {
                await api('/me', { method: 'PATCH', body: { status: isActive ? '비활동' : '활동중' } });
                me.reload();
              })}>
              {isActive ? '비활동으로 전환' : '활동 시작'}
            </button>
          </div>
        )}
      </div>
      <Alert error={act.error || available.error || mine.error} />
      <Alert kind="success">{act.notice}</Alert>

      <section className="card location-card">
        <label className="switch">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span><strong>위치 공유 동의</strong> — 배차완료·배달중인 내 배달의 고객에게 현재 위치를 보여줍니다.</span>
        </label>
        <p className="muted small">이 페이지가 열려 있고 화면에 보이는 동안에만 약 10초마다 전송합니다. 다른 앱으로 전환하거나 화면을 끄면 전송이 멈춥니다 (백그라운드 추적 없음).</p>
        {consent && (
          <p className={`small ${sharing.status === 'error' ? 'warn-text' : ''}`}>
            {sharing.status === 'sharing' && `공유 중 · 마지막 전송 ${sharing.lastSentAt?.toLocaleTimeString('ko-KR')}`}
            {sharing.status === 'waiting' && (activeDeliveries.length ? 'GPS 위치를 확인하는 중…' : '진행 중인 배달이 없어 전송하지 않습니다.')}
            {sharing.status === 'error' && sharing.message}
            {sharing.coords && ` (${sharing.coords.latitude.toFixed(5)}, ${sharing.coords.longitude.toFixed(5)})`}
          </p>
        )}
      </section>

      <div className="two-col">
        <section>
          <h2>배차 대기 ({available.data?.length ?? 0})</h2>
          {!isActive && me.data && <Alert kind="warn">비활동 상태에서는 배차를 수락할 수 없습니다.</Alert>}
          {available.data?.length === 0 && <Empty>대기 중인 배달이 없습니다.</Empty>}
          <div className="stack">
            {available.data?.map((d) => (
              <div key={d.delivery_id} className="card">
                <div className="row between"><strong>#{d.delivery_id} {d.restaurant_name}</strong><span>{won(d.delivery_fee)}</span></div>
                <dl className="kv">
                  <dt>픽업</dt><dd>{d.restaurant_address}</dd>
                  <dt>배송 지역</dt><dd>{d.delivery_area} (상세 주소·연락처는 수락 후 공개)</dd>
                  <dt>메뉴 수량</dt><dd>{d.item_count}개</dd>
                  <dt>주문일시</dt><dd>{dateTime(d.ordered_at)}</dd>
                </dl>
                <button type="button" className="btn block" disabled={act.busy || !isActive}
                  onClick={() => post(d.delivery_id, 'accept', `#${d.delivery_id} 배달을 수락했습니다.`)}>배차 수락</button>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2>내 배달 ({activeDeliveries.length})</h2>
          {activeDeliveries.length === 0 && <Empty>진행 중인 배달이 없습니다.</Empty>}
          <div className="stack">
            {activeDeliveries.map((d) => (
              <div key={d.delivery_id} className="card">
                <div className="row between"><strong>#{d.delivery_id} {d.restaurant_name}</strong><Badge>{d.delivery_status}</Badge></div>
                <dl className="kv">
                  <dt>픽업</dt><dd>{d.restaurant_address}</dd>
                  <dt>배송지</dt><dd>{d.delivery_address} {d.delivery_address_detail}</dd>
                  <dt>수령연락처</dt><dd>{d.recipient_phone}</dd>
                  <dt>메뉴</dt><dd>{d.items_summary}</dd>
                  <dt>요청사항</dt><dd>{d.request_note || '-'}</dd>
                  <dt>마지막 위치</dt><dd>{d.location ? `${dateTime(d.location.updated_at)}` : '전송 전'}</dd>
                </dl>
                {d.delivery_status === '배차완료' && (
                  <button type="button" className="btn block" disabled={act.busy} onClick={() => post(d.delivery_id, 'pickup', '픽업 완료 — 배달중입니다.')}>픽업 완료</button>
                )}
                {d.delivery_status === '배달중' && (
                  <button type="button" className="btn block" disabled={act.busy} onClick={() => post(d.delivery_id, 'complete', '배달을 완료했습니다.')}>배달 완료</button>
                )}
              </div>
            ))}
          </div>
          <ManualLocation deliveries={activeDeliveries} act={act} />
        </section>
      </div>

      <section className="card">
        <h2>완료한 배달</h2>
        {doneDeliveries.length === 0 && <p className="muted">없음</p>}
        {doneDeliveries.length > 0 && (
          <table className="table">
            <thead><tr><th>배달</th><th>음식점</th><th>완료일시</th><th className="num">배달료</th><th>정산</th></tr></thead>
            <tbody>
              {doneDeliveries.map((d) => (
                <tr key={d.delivery_id}><td>#{d.delivery_id}</td><td>{d.restaurant_name}</td><td>{dateTime(d.completed_at)}</td><td className="num">{won(d.delivery_fee)}</td><td>{d.rider_settlement_id ? `#${d.rider_settlement_id}` : '대기'}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
