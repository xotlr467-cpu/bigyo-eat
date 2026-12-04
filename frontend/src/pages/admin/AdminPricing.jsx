import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Alert, useAction, useLoad } from '../../components/common.jsx';
import { dateTime, won } from '../../format.js';

function PlatformRow({ p, act, reload }) {
  const [name, setName] = useState(p.platform_name);
  return (
    <tr>
      <td>#{p.platform_id}</td>
      <td><input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-label="플랫폼명" /></td>
      <td className="num">{p.listing_count}</td>
      <td className="num">{p.menu_price_count}</td>
      <td className="row gap">
        <button type="button" className="btn ghost sm" disabled={act.busy || name === p.platform_name}
          onClick={async () => { if (await act.run(() => api(`/admin/platforms/${p.platform_id}`, { method: 'PATCH', body: { platform_name: name } }), '플랫폼명을 바꿨습니다.')) reload(); }}>저장</button>
        <button type="button" className="btn danger sm" disabled={act.busy}
          onClick={async () => {
            if (!window.confirm(`'${p.platform_name}'과 입점정보·메뉴가격을 모두 삭제할까요?`)) return;
            if (await act.run(() => api(`/admin/platforms/${p.platform_id}`, { method: 'DELETE' }).then(() => true), '플랫폼을 삭제했습니다.')) reload();
          }}>삭제</button>
      </td>
    </tr>
  );
}

function PriceCell({ menuId, platformId, value, updatedAt, act, reload }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => { setV(value ?? ''); }, [value]);
  const changed = String(v) !== String(value ?? '');
  return (
    <td className="price-cell">
      <input type="number" min={0} step={100} value={v} onChange={(e) => setV(e.target.value)} placeholder="미등록" aria-label="타사 판매가격" />
      <div className="row gap">
        <button type="button" className="btn sm" disabled={act.busy || !changed || v === ''}
          onClick={async () => { if (await act.run(() => api('/admin/menu-prices', { method: 'PUT', body: { menu_id: menuId, platform_id: platformId, price: Number(v) } }), '메뉴가격을 저장했습니다.')) reload(); }}>저장</button>
        {value !== undefined && (
          <button type="button" className="btn ghost sm" disabled={act.busy}
            onClick={async () => { if (await act.run(() => api(`/admin/menu-prices/${menuId}/${platformId}`, { method: 'DELETE' }).then(() => true), '메뉴가격을 삭제했습니다.')) reload(); }}>삭제</button>
        )}
      </div>
      {updatedAt && <div className="muted tiny">갱신 {dateTime(updatedAt)}</div>}
    </td>
  );
}

function ListingRow({ platform, listing, restaurantId, act, reload }) {
  const [tip, setTip] = useState(listing?.delivery_tip ?? '');
  useEffect(() => { setTip(listing?.delivery_tip ?? ''); }, [listing]);
  return (
    <tr>
      <td>{platform.platform_name}</td>
      <td>{listing ? '입점' : <span className="muted">미입점</span>}</td>
      <td><input type="number" min={0} step={100} value={tip} onChange={(e) => setTip(e.target.value)} placeholder="타사 배달팁" aria-label="타사 배달팁" /></td>
      <td className="row gap">
        <button type="button" className="btn sm" disabled={act.busy || tip === ''}
          onClick={async () => { if (await act.run(() => api(`/admin/platforms/${platform.platform_id}/listings`, { method: 'PUT', body: { restaurant_id: restaurantId, delivery_tip: Number(tip) } }), '입점정보를 저장했습니다.')) reload(); }}>
          {listing ? '배달팁 저장' : '입점 등록'}
        </button>
        {listing && (
          <button type="button" className="btn ghost sm" disabled={act.busy}
            onClick={async () => {
              if (!window.confirm('입점을 해제하면 이 음식점 메뉴의 해당 플랫폼 가격도 삭제됩니다. 계속할까요?')) return;
              if (await act.run(() => api(`/admin/platforms/${platform.platform_id}/listings/${restaurantId}`, { method: 'DELETE' }).then(() => true), '입점을 해제했습니다.')) reload();
            }}>입점 해제</button>
        )}
      </td>
    </tr>
  );
}

export default function AdminPricing() {
  const platforms = useLoad(() => api('/admin/platforms'), []);
  const restaurants = useLoad(() => api('/restaurants'), []);
  const [rid, setRid] = useState('');
  const [newName, setNewName] = useState('');
  const act = useAction();
  const matrix = useLoad(() => (rid ? api(`/admin/menu-prices?restaurant_id=${rid}`) : Promise.resolve(null)), [rid]);

  useEffect(() => {
    if (!rid && restaurants.data?.restaurants.length) setRid(String(restaurants.data.restaurants[0].restaurant_id));
  }, [restaurants.data, rid]);

  const reloadAll = () => { platforms.reload(); matrix.reload(); };
  const m = matrix.data;
  const priceOf = (menuId, platformId) => m?.prices.find((p) => p.menu_id === menuId && p.platform_id === platformId);
  const restaurant = restaurants.data?.restaurants.find((r) => String(r.restaurant_id) === rid);

  return (
    <>
      <h1>타 플랫폼 가격 데이터</h1>
      <p className="muted">시연용 모의 가격입니다. 음식점이 입점한 플랫폼에만 메뉴가격을 등록할 수 있고, 주문한 모든 메뉴의 가격과 배달팁이 있는 플랫폼만 비교에 사용됩니다.</p>
      <Alert error={act.error || platforms.error || matrix.error} />
      <Alert kind="success">{act.notice}</Alert>

      <section className="card">
        <h2>플랫폼</h2>
        <table className="table">
          <thead><tr><th>ID</th><th>플랫폼명</th><th className="num">입점 음식점</th><th className="num">메뉴가격</th><th /></tr></thead>
          <tbody>{platforms.data?.map((p) => <PlatformRow key={p.platform_id} p={p} act={act} reload={reloadAll} />)}</tbody>
        </table>
        <form className="row gap" onSubmit={async (e) => {
          e.preventDefault();
          if (await act.run(() => api('/admin/platforms', { method: 'POST', body: { platform_name: newName } }), '플랫폼을 추가했습니다.')) { setNewName(''); reloadAll(); }
        }}>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="새 플랫폼명" maxLength={30} required />
          <button className="btn" disabled={act.busy}>플랫폼 추가</button>
        </form>
      </section>

      <section className="card">
        <div className="row between wrap">
          <h2>음식점별 입점정보·메뉴가격</h2>
          <select value={rid} onChange={(e) => setRid(e.target.value)} aria-label="음식점 선택">
            {restaurants.data?.restaurants.map((r) => <option key={r.restaurant_id} value={r.restaurant_id}>#{r.restaurant_id} {r.name}</option>)}
          </select>
        </div>
        {restaurant && <p className="muted small">비교잇 배달팁 {won(restaurant.delivery_tip)}</p>}
        <h3>입점정보 (타사 배달팁)</h3>
        <table className="table">
          <thead><tr><th>플랫폼</th><th>상태</th><th>타사 배달팁</th><th /></tr></thead>
          <tbody>
            {platforms.data?.map((p) => (
              <ListingRow key={p.platform_id} platform={p} restaurantId={Number(rid)} act={act} reload={reloadAll}
                listing={m?.listings.find((l) => l.platform_id === p.platform_id)} />
            ))}
          </tbody>
        </table>
        <h3>메뉴가격</h3>
        {m && m.listings.length === 0 && <p className="muted">입점한 플랫폼이 없습니다. 먼저 입점 등록을 하세요.</p>}
        {m && m.listings.length > 0 && (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr><th>메뉴</th><th className="num">비교잇</th>{m.listings.map((l) => <th key={l.platform_id}>{l.platform_name}</th>)}</tr>
              </thead>
              <tbody>
                {m.menus.map((menu) => (
                  <tr key={menu.menu_id}>
                    <td>{menu.name}</td>
                    <td className="num">{won(menu.price)}</td>
                    {m.listings.map((l) => {
                      const p = priceOf(menu.menu_id, l.platform_id);
                      return <PriceCell key={l.platform_id} menuId={menu.menu_id} platformId={l.platform_id} value={p?.price} updatedAt={p?.updated_at} act={act} reload={matrix.reload} />;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
