import { useState } from 'react';
import { api, toForm } from '../../api.js';
import { Alert, Empty, Img, useAction, useLoad } from '../../components/common.jsx';
import ImageInput from '../../components/ImageInput.jsx';
import { menuPhoto, restaurantPhoto } from '../../food-photos.js';
import { won } from '../../format.js';

const EMPTY_R = { name: '', category: '', address: '', delivery_tip: 0 };

function RestaurantForm({ initial, onSubmit, busy, submitLabel, onCancel }) {
  const [f, setF] = useState(initial);
  const [file, setFile] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); onSubmit(f, file, () => { setF(EMPTY_R); setFile(null); }); }}>
      <label className="field"><span>상호명</span><input value={f.name} onChange={set('name')} maxLength={50} required /></label>
      <label className="field"><span>카테고리</span><input value={f.category} onChange={set('category')} maxLength={30} placeholder="한식, 분식, 치킨…" required /></label>
      <label className="field"><span>주소</span><input value={f.address} onChange={set('address')} maxLength={200} required /></label>
      <label className="field"><span>배달팁 (원)</span><input type="number" min={0} step={100} value={f.delivery_tip} onChange={set('delivery_tip')} required /></label>
      <ImageInput file={file} onChange={setFile} current={initial.image_path} label="대표 이미지 (선택)" />
      <div className="row gap">
        <button className="btn" disabled={busy}>{submitLabel}</button>
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>취소</button>}
      </div>
    </form>
  );
}

function MenuRow({ restaurantId, category, menu, act, reload }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(menu.name);
  const [price, setPrice] = useState(menu.price);
  const [file, setFile] = useState(null);
  if (editing) {
    return (
      <form className="card menu-edit" onSubmit={async (e) => {
        e.preventDefault();
        const r = await act.run(() => api(`/owner/restaurants/${restaurantId}/menus/${menu.menu_id}`, {
          method: 'PATCH', form: toForm({ name, price }, file),
        }), '메뉴를 수정했습니다. 지난 주문의 주문단가는 바뀌지 않습니다.');
        if (r) { setEditing(false); setFile(null); reload(); }
      }}>
        <label className="field"><span>메뉴명</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} required /></label>
        <label className="field"><span>가격</span><input type="number" min={0} step={100} value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
        <ImageInput file={file} onChange={setFile} current={menu.image_path} />
        <div className="row gap"><button className="btn sm" disabled={act.busy}>저장</button><button type="button" className="btn ghost sm" onClick={() => setEditing(false)}>취소</button></div>
      </form>
    );
  }
  return (
    <div className="card menu-item">
      <Img src={menuPhoto(menu)} alt={menu.name} className="menu-thumb" category={category} />
      <div className="grow"><strong>{menu.name}</strong><div>{won(menu.price)}</div>{menu.used_in_orders && <span className="muted small">주문 이력 있음 (삭제 불가)</span>}</div>
      <button type="button" className="btn ghost sm" onClick={() => setEditing(true)}>수정</button>
      <button type="button" className="btn danger sm" disabled={act.busy || menu.used_in_orders}
        title={menu.used_in_orders ? '주문에 포함된 메뉴는 삭제할 수 없습니다' : ''}
        onClick={async () => {
          if (!window.confirm(`'${menu.name}' 메뉴를 삭제할까요?`)) return;
          const ok = await act.run(() => api(`/owner/restaurants/${restaurantId}/menus/${menu.menu_id}`, { method: 'DELETE' }).then(() => true), '메뉴를 삭제했습니다.');
          if (ok) reload();
        }}>삭제</button>
    </div>
  );
}

function NewMenu({ restaurantId, act, reload }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [file, setFile] = useState(null);
  return (
    <form className="form-grid inline" onSubmit={async (e) => {
      e.preventDefault();
      const r = await act.run(() => api(`/owner/restaurants/${restaurantId}/menus`, { method: 'POST', form: toForm({ name, price }, file) }), '메뉴를 등록했습니다.');
      if (r) { setName(''); setPrice(''); setFile(null); reload(); }
    }}>
      <label className="field"><span>새 메뉴명</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={50} required /></label>
      <label className="field"><span>가격</span><input type="number" min={0} step={100} value={price} onChange={(e) => setPrice(e.target.value)} required /></label>
      <ImageInput file={file} onChange={setFile} />
      <button className="btn" disabled={act.busy}>메뉴 추가</button>
    </form>
  );
}

export default function OwnerRestaurants() {
  const { data, error, reload } = useLoad(() => api('/owner/restaurants'), []);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const act = useAction();

  return (
    <>
      <div className="row between wrap">
        <h1>내 음식점·메뉴</h1>
        <button type="button" className="btn" onClick={() => setCreating((v) => !v)}>{creating ? '닫기' : '음식점 등록'}</button>
      </div>
      <Alert error={error || act.error} />
      <Alert kind="success">{act.notice}</Alert>
      {creating && (
        <section className="card">
          <h2>새 음식점</h2>
          <RestaurantForm initial={EMPTY_R} busy={act.busy} submitLabel="등록"
            onSubmit={async (f, file, reset) => {
              const r = await act.run(() => api('/owner/restaurants', { method: 'POST', form: toForm(f, file) }), '음식점을 등록했습니다.');
              if (r) { reset(); setCreating(false); reload(); }
            }} />
        </section>
      )}
      {data?.length === 0 && !creating && <Empty>등록된 음식점이 없습니다.</Empty>}
      {data?.map((r) => (
        <section key={r.restaurant_id} className="card">
          {editing === r.restaurant_id ? (
            <RestaurantForm initial={r} busy={act.busy} submitLabel="저장" onCancel={() => setEditing(null)}
              onSubmit={async (f, file) => {
                const res = await act.run(() => api(`/owner/restaurants/${r.restaurant_id}`, {
                  method: 'PATCH', form: toForm({ name: f.name, category: f.category, address: f.address, delivery_tip: f.delivery_tip }, file),
                }), '음식점 정보를 수정했습니다.');
                if (res) { setEditing(null); reload(); }
              }} />
          ) : (
            <div className="restaurant-head">
              <Img src={restaurantPhoto(r)} alt={r.name} className="cover" category={r.category} />
              <div className="grow">
                <h2>{r.name} <span className="muted small">#{r.restaurant_id}</span></h2>
                <p className="muted">{r.category} · {r.address}</p>
                <p>배달팁 {won(r.delivery_tip)} · ★ {r.avg_rating ?? '-'} (리뷰 {r.review_count})</p>
              </div>
              <button type="button" className="btn ghost sm" onClick={() => setEditing(r.restaurant_id)}>정보 수정</button>
            </div>
          )}
          <h3>메뉴</h3>
          <div className="menu-list">
            {r.menus.map((m) => <MenuRow key={m.menu_id} restaurantId={r.restaurant_id} category={r.category} menu={m} act={act} reload={reload} />)}
          </div>
          <NewMenu restaurantId={r.restaurant_id} act={act} reload={reload} />
        </section>
      ))}
    </>
  );
}
