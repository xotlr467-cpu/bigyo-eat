import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Alert, Empty, Img, useAction, useLoad } from '../../components/common.jsx';
import PriceComparison from '../../components/PriceComparison.jsx';
import { dateTime, newKey, won } from '../../format.js';

export default function RestaurantDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isCustomer = user?.role === 'customer';
  const restaurant = useLoad(() => api(`/restaurants/${id}`), [id]);
  const reviews = useLoad(() => api(`/restaurants/${id}/reviews`), [id]);
  const addresses = useLoad(() => (isCustomer ? api('/me/addresses') : Promise.resolve([])), [isCustomer]);

  const [cart, setCart] = useState({}); // menu_id → 수량
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [addressId, setAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('카드');
  const [note, setNote] = useState('');
  const [priceChanged, setPriceChanged] = useState(false);
  const idemKey = useRef(newKey());
  const pay = useAction();

  const items = useMemo(
    () => Object.entries(cart).filter(([, q]) => q > 0).map(([menu_id, quantity]) => ({ menu_id: Number(menu_id), quantity })),
    [cart],
  );

  useEffect(() => {
    if (!addressId && addresses.data?.length) setAddressId(String(addresses.data[0].address_id));
  }, [addresses.data, addressId]);

  // 요청 내용이 바뀌면 새 결제 요청 키 (같은 내용의 재시도·연타는 같은 키)
  useEffect(() => { idemKey.current = newKey(); }, [items, addressId, paymentMethod, note]);

  // 장바구니가 바뀌면 이전 미리보기를 즉시 무효화하고 새로 비교 (B05). 결제는 현재 장바구니의 성공한 미리보기가 있어야 가능.
  const cartSig = useMemo(() => `${id}|${items.map((i) => `${i.menu_id}x${i.quantity}`).join(',')}`, [id, items]);
  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    setPriceChanged(false);
    if (!isCustomer || items.length === 0) { setPreviewing(false); return undefined; }
    let cancelled = false;
    setPreviewing(true);
    const t = setTimeout(async () => {
      try {
        const r = await api('/price-compare', { method: 'POST', body: { restaurant_id: Number(id), items } });
        if (!cancelled) setPreview({ ...r, sig: cartSig });
      } catch (e) {
        if (!cancelled) { setPreview(null); setPreviewError(e); }
      } finally {
        if (!cancelled) setPreviewing(false);
      }
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSig, isCustomer]);
  const previewCurrent = Boolean(preview && preview.sig === cartSig && !previewing);

  const change = (menuId, delta) => setCart((c) => {
    const q = Math.max(0, Math.min(99, (c[menuId] || 0) + delta));
    return { ...c, [menuId]: q };
  });

  const submit = async () => {
    if (!previewCurrent || pay.busy) return;
    const res = await pay.run(() => api('/orders', {
      method: 'POST',
      body: {
        restaurant_id: Number(id), items, address_id: Number(addressId), payment_method: paymentMethod,
        request_note: note, expected_final_amount: preview.final_amount, idempotency_key: idemKey.current,
      },
    }));
    if (res?.order) {
      idemKey.current = newKey();
      navigate(`/orders/${res.order.order_id}`, { state: { justOrdered: true } });
    }
  };

  // 서버 재계산 금액이 다르면(409) 새 금액을 보여주고 다시 확인받는다
  useEffect(() => {
    if (pay.error?.code === 'PRICE_CHANGED' && pay.error.details?.preview) {
      setPreview({ ...pay.error.details.preview, sig: cartSig });
      setPriceChanged(true);
    }
  }, [pay.error]);

  if (restaurant.error) return <Alert error={restaurant.error} />;
  const r = restaurant.data;
  if (!r) return <p className="muted">불러오는 중…</p>;

  return (
    <div className="detail-layout">
      <div>
        <div className="card restaurant-head">
          <Img src={r.image_path} alt={r.name} className="cover" />
          <div>
            <h1>{r.name}</h1>
            <p className="muted">{r.category} · {r.address}</p>
            <p>배달팁 {won(r.delivery_tip)} · ★ {r.avg_rating ?? '-'} (리뷰 {r.review_count})</p>
          </div>
        </div>

        <h2>메뉴</h2>
        {r.menus.length === 0 && <Empty>등록된 메뉴가 없습니다.</Empty>}
        <div className="menu-list">
          {r.menus.map((m) => (
            <div key={m.menu_id} className="card menu-item">
              <Img src={m.image_path} alt={m.name} className="menu-thumb" />
              <div className="grow">
                <strong>{m.name}</strong>
                <div>{won(m.price)}</div>
              </div>
              {isCustomer && (
                <div className="stepper">
                  <button type="button" onClick={() => change(m.menu_id, -1)} disabled={!cart[m.menu_id]} aria-label={`${m.name} 빼기`}>−</button>
                  <span>{cart[m.menu_id] || 0}</span>
                  <button type="button" onClick={() => change(m.menu_id, 1)} aria-label={`${m.name} 담기`}>+</button>
                </div>
              )}
            </div>
          ))}
        </div>

        <h2>리뷰</h2>
        {reviews.data?.length === 0 && <Empty>아직 리뷰가 없습니다.</Empty>}
        {reviews.data?.map((v) => (
          <div key={v.review_id} className="card review">
            <div className="row between">
              <span className="stars" aria-label={`평점 ${v.rating}`}>{'★'.repeat(v.rating)}{'☆'.repeat(5 - v.rating)}</span>
              <span className="muted small">{v.customer_name} · {dateTime(v.created_at)}</span>
            </div>
            {v.content && <p>{v.content}</p>}
            <div className="muted small">{v.items_summary}</div>
          </div>
        ))}
      </div>

      <aside className="card cart">
        <h2>장바구니 · 가격 비교</h2>
        {!user && <p className="muted">가격 비교와 주문은 <Link to="/login">고객 로그인</Link> 후 이용할 수 있습니다.</p>}
        {user && !isCustomer && <p className="muted">주문은 고객 계정에서만 할 수 있습니다.</p>}
        {isCustomer && items.length === 0 && <Empty>메뉴를 담으면 타 플랫폼과 총액을 비교합니다.</Empty>}
        {isCustomer && items.length > 0 && (
          <>
            <ul className="cart-lines">
              {items.map((it) => {
                const m = r.menus.find((x) => x.menu_id === it.menu_id);
                return <li key={it.menu_id}><span>{m?.name} × {it.quantity}</span><span>{won((m?.price || 0) * it.quantity)}</span></li>;
              })}
            </ul>
            {previewing && <p className="muted">가격 비교 중…</p>}
            <Alert error={previewError} />
            {priceChanged && <Alert kind="warn">가격 정보가 바뀌어 금액이 다시 계산되었습니다. 새 금액을 확인한 뒤 다시 결제해 주세요.</Alert>}
            <PriceComparison result={preview} />

            <div className="checkout">
              <label className="field">
                <span>배송지</span>
                {addresses.data?.length ? (
                  <select value={addressId} onChange={(e) => setAddressId(e.target.value)}>
                    {addresses.data.map((a) => (
                      <option key={a.address_id} value={a.address_id}>{a.address} {a.address_detail}</option>
                    ))}
                  </select>
                ) : (
                  <span className="muted">배송지가 없습니다. <Link to="/addresses">배송지 등록</Link></span>
                )}
              </label>
              <fieldset className="field">
                <legend>결제수단 (모의 결제)</legend>
                <div className="row gap">
                  {['카드', '계좌이체'].map((pm) => (
                    <label key={pm} className="radio">
                      <input type="radio" name="pm" checked={paymentMethod === pm} onChange={() => setPaymentMethod(pm)} /> {pm}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                <span>요청사항</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="예: 문 앞에 놓아주세요" />
              </label>
              {pay.error && pay.error.code !== 'PRICE_CHANGED' && <Alert error={pay.error} />}
              <button type="button" className="btn block lg" onClick={submit}
                disabled={!previewCurrent || pay.busy || !addressId}>
                {pay.busy ? '결제 처리 중…' : previewCurrent ? `${won(preview.final_amount)} 결제하기` : '가격 비교 후 결제할 수 있습니다'}
              </button>
              <p className="muted small">결제 버튼을 누르면 결제 완료로 처리됩니다 (실제 PG 연동 없음).</p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
