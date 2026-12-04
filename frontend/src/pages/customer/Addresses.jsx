import { useState } from 'react';
import { api } from '../../api.js';
import { Alert, Empty, useAction, useLoad } from '../../components/common.jsx';

const EMPTY = { address: '', address_detail: '', recipient_phone: '' };

function AddressForm({ initial, onSubmit, onCancel, busy, submitLabel }) {
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); onSubmit(f, () => setF(EMPTY)); }}>
      <label className="field"><span>주소</span><input value={f.address} onChange={set('address')} maxLength={200} required /></label>
      <label className="field"><span>상세주소</span><input value={f.address_detail} onChange={set('address_detail')} maxLength={100} required /></label>
      <label className="field"><span>수령연락처</span><input value={f.recipient_phone} onChange={set('recipient_phone')} placeholder="010-1234-5678" required /></label>
      <div className="row gap">
        <button className="btn" disabled={busy}>{submitLabel}</button>
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>취소</button>}
      </div>
    </form>
  );
}

export default function Addresses() {
  const { data, error, reload } = useLoad(() => api('/me/addresses'), []);
  const [editing, setEditing] = useState(null);
  const act = useAction();

  return (
    <>
      <h1>배송지 관리</h1>
      <p className="muted">주문은 당시 배송정보를 복사해 저장하므로, 배송지를 수정해도 지난 주문에는 영향이 없습니다. 주문에 사용된 배송지는 삭제할 수 없고 수정만 가능합니다.</p>
      <Alert error={error || act.error} />
      <Alert kind="success">{act.notice}</Alert>
      <div className="stack">
        {data?.length === 0 && <Empty>등록된 배송지가 없습니다.</Empty>}
        {data?.map((a) => (
          <div key={a.address_id} className="card">
            {editing === a.address_id ? (
              <AddressForm initial={a} busy={act.busy} submitLabel="저장" onCancel={() => setEditing(null)}
                onSubmit={async (f) => {
                  const r = await act.run(() => api(`/me/addresses/${a.address_id}`, { method: 'PATCH', body: f }), '배송지를 수정했습니다.');
                  if (r) { setEditing(null); reload(); }
                }} />
            ) : (
              <div className="row between wrap">
                <div>
                  <strong>{a.address} {a.address_detail}</strong>
                  <div className="muted small">수령연락처 {a.recipient_phone}{a.used_in_orders && ' · 주문에 사용됨'}</div>
                </div>
                <div className="row gap">
                  <button type="button" className="btn ghost sm" onClick={() => setEditing(a.address_id)}>수정</button>
                  <button type="button" className="btn danger sm" disabled={act.busy}
                    onClick={async () => {
                      if (!window.confirm('이 배송지를 삭제할까요?')) return;
                      const ok = await act.run(() => api(`/me/addresses/${a.address_id}`, { method: 'DELETE' }).then(() => true), '배송지를 삭제했습니다.');
                      if (ok) reload();
                    }}>삭제</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <section className="card">
        <h2>새 배송지</h2>
        <AddressForm initial={EMPTY} busy={act.busy} submitLabel="등록"
          onSubmit={async (f, reset) => {
            const r = await act.run(() => api('/me/addresses', { method: 'POST', body: f }), '배송지를 등록했습니다.');
            if (r) { reset(); reload(); }
          }} />
      </section>
    </>
  );
}
