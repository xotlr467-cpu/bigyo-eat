import { Fragment, useState } from 'react';
import { api } from '../../api.js';
import { Alert, Badge, useAction, useLoad } from '../../components/common.jsx';
import { dateTime, today, won } from '../../format.js';

function monthStart() {
  const t = today();
  return `${t.slice(0, 8)}01`;
}

function SettlementTable({ type, rows, act, reload }) {
  const [open, setOpen] = useState(null);
  const [detail, setDetail] = useState(null);
  const toggle = async (id) => {
    if (open === id) { setOpen(null); return; }
    setOpen(id);
    setDetail(await api(`/admin/settlements/${type}/${id}`).catch(() => null));
  };
  return (
    <table className="table">
      <thead>
        <tr><th>정산ID</th><th>{type === 'restaurant' ? '음식점' : '라이더'}</th><th>기간</th><th className="num">건수</th>
          {type === 'restaurant' && <th className="num">수수료합계</th>}<th className="num">정산금액</th><th>지급상태</th><th /></tr>
      </thead>
      <tbody>
        {rows.length === 0 && <tr><td colSpan={8} className="muted">정산 내역 없음</td></tr>}
        {rows.map((s) => (
          <Fragment key={s.settlement_id}>
            <tr>
              <td>#{s.settlement_id}</td>
              <td>{s.restaurant_name || s.rider_name}</td>
              <td>{s.period_start} ~ {s.period_end}</td>
              <td className="num">{s.transaction_count}</td>
              {type === 'restaurant' && <td className="num">{won(s.commission_total)}</td>}
              <td className="num"><strong>{won(s.settlement_amount)}</strong></td>
              <td><Badge>{s.payout_status}</Badge></td>
              <td className="row gap">
                <button type="button" className="btn ghost sm" onClick={() => toggle(s.settlement_id)}>{open === s.settlement_id ? '접기' : '거래'}</button>
                {s.payout_status === '지급대기' && (
                  <button type="button" className="btn sm" disabled={act.busy}
                    onClick={async () => { if (await act.run(() => api(`/admin/settlements/${type}/${s.settlement_id}/paid`, { method: 'PATCH' }), `정산 #${s.settlement_id} 지급완료 처리했습니다.`)) reload(); }}>지급완료</button>
                )}
              </td>
            </tr>
            {open === s.settlement_id && detail?.settlement_id === s.settlement_id && (
              <tr className="sub-row">
                <td colSpan={8}>
                  {detail.transactions.map((t) => (
                    <div key={t.order_id || t.delivery_id} className="small">
                      {type === 'restaurant'
                        ? `주문 #${t.order_id} · 완료 ${dateTime(t.completed_at)} · 메뉴 ${won(t.menu_amount)} − 수수료 ${won(t.commission_amount)} = ${won(t.payout_amount)}`
                        : `배달 #${t.delivery_id} (주문 #${t.order_id}, ${t.restaurant_name}) · 완료 ${dateTime(t.completed_at)} · ${won(t.delivery_fee)}`}
                    </div>
                  ))}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

export default function AdminSettlements() {
  const targets = useLoad(() => api('/admin/settlement-targets'), []);
  const list = useLoad(() => api('/admin/settlements'), []);
  const rem = useLoad(() => api('/admin/remainders'), []);
  const act = useAction();
  const [type, setType] = useState('restaurant');
  const [targetId, setTargetId] = useState('');
  const [start, setStart] = useState(monthStart());
  const [end, setEnd] = useState(today());
  const reloadAll = () => { targets.reload(); list.reload(); rem.reload(); };

  const options = type === 'restaurant'
    ? (targets.data?.restaurants || []).map((r) => ({ id: r.restaurant_id, label: `#${r.restaurant_id} ${r.name}`, ...r }))
    : (targets.data?.riders || []).map((r) => ({ id: r.rider_id, label: `#${r.rider_id} ${r.name}`, ...r }));
  const selected = options.find((o) => String(o.id) === targetId) || options[0];

  const create = async (e) => {
    e.preventDefault();
    if (!selected) return;
    const body = { period_start: start, period_end: end, [type === 'restaurant' ? 'restaurant_id' : 'rider_id']: selected.id };
    const r = await act.run(() => api(`/admin/settlements/${type}`, { method: 'POST', body }));
    if (r) {
      act.setNotice(`정산 #${r.settlement_id} 생성: ${r.transaction_count}건, ${won(r.settlement_amount)}`);
      reloadAll();
    }
  };

  return (
    <>
      <h1>정산 처리 · 플랫폼 잔여금액</h1>
      <Alert error={act.error || targets.error || list.error} />
      <Alert kind="success">{act.notice}</Alert>

      <section className="card">
        <h2>정산 생성</h2>
        <p className="muted small">기간 안에 배달이 완료된 <strong>미정산</strong> 거래만 모아 정산 1건을 만듭니다. 대상이 없으면 만들지 않으며, 한 번 정산된 거래는 다시 정산되지 않습니다.</p>
        <form className="form-grid inline" onSubmit={create}>
          <label className="field"><span>대상 종류</span>
            <select value={type} onChange={(e) => { setType(e.target.value); setTargetId(''); }}>
              <option value="restaurant">음식점</option><option value="rider">라이더</option>
            </select>
          </label>
          <label className="field"><span>대상</span>
            <select value={selected ? String(selected.id) : ''} onChange={(e) => setTargetId(e.target.value)}>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label} (미정산 {o.unsettled_count}건)</option>)}
            </select>
          </label>
          <label className="field"><span>정산시작일</span><input type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
          <label className="field"><span>정산종료일</span><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} required /></label>
          <button className="btn" disabled={act.busy || !selected}>정산 생성</button>
        </form>
        {selected && selected.unsettled_count > 0 && (
          <p className="small muted">선택 대상 미정산: {selected.unsettled_count}건 · {won(selected.unsettled_amount)} · 완료일 {dateTime(selected.first_completed_at)} ~ {dateTime(selected.last_completed_at)}</p>
        )}
        <div className="row gap">
          <button type="button" className="btn ghost sm" onClick={() => { setStart('2026-10-01'); setEnd('2026-10-31'); }}>시연: 2026년 10월</button>
          <button type="button" className="btn ghost sm" onClick={() => { setStart(monthStart()); setEnd(today()); }}>이번 달</button>
        </div>
      </section>

      <section className="card">
        <h2>음식점 정산</h2>
        <SettlementTable type="restaurant" rows={list.data?.restaurant || []} act={act} reload={reloadAll} />
      </section>
      <section className="card">
        <h2>라이더 정산</h2>
        <SettlementTable type="rider" rows={list.data?.rider || []} act={act} reload={reloadAll} />
      </section>

      <section className="card">
        <h2>주문별 플랫폼 잔여금액</h2>
        <p className="muted small">잔여금액 = 최종결제금액 − 음식점 지급액 − 라이더 지급액 = 수수료 + 배달팁 − 배달료 − 보장금액 (음수 가능, 운영비 차감 전)</p>
        {rem.data && (
          <div className="stats">
            <div className="stat"><span>고객 결제 합계</span><strong>{won(rem.data.totals.final_amount)}</strong></div>
            <div className="stat"><span>음식점 지급</span><strong>{won(rem.data.totals.restaurant_payout)}</strong></div>
            <div className="stat"><span>라이더 지급</span><strong>{won(rem.data.totals.rider_payout)}</strong></div>
            <div className="stat"><span>보장 할인(플랫폼 부담)</span><strong>{won(rem.data.totals.guarantee_amount)}</strong></div>
            <div className="stat"><span>플랫폼 잔여</span><strong>{won(rem.data.totals.platform_remainder)}</strong></div>
          </div>
        )}
        <div className="table-scroll">
          <table className="table">
            <thead><tr><th>주문</th><th>음식점</th><th>완료</th><th className="num">결제</th><th className="num">음식점 지급</th><th className="num">라이더 지급</th><th className="num">보장</th><th className="num">잔여</th><th>정산</th></tr></thead>
            <tbody>
              {rem.data?.orders.map((o) => (
                <tr key={o.order_id}>
                  <td>#{o.order_id}</td><td>{o.restaurant_name}</td><td>{dateTime(o.completed_at)}</td>
                  <td className="num">{won(o.final_amount)}</td><td className="num">{won(o.restaurant_payout)}</td><td className="num">{won(o.rider_payout)}</td>
                  <td className="num">{won(o.guarantee_amount)}</td>
                  <td className={`num ${o.platform_remainder < 0 ? 'neg' : ''}`}><strong>{won(o.platform_remainder)}</strong></td>
                  <td className="small">{o.restaurant_settlement_id ? `음식점 #${o.restaurant_settlement_id}` : '음식점 대기'} / {o.rider_settlement_id ? `라이더 #${o.rider_settlement_id}` : '라이더 대기'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
