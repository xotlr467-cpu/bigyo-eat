import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bike, ChevronRight, CreditCard, Landmark, MapPin, Minus, Plus, ShoppingBag, Star } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Alert, Empty, Img, useAction, useLoad } from '../../components/common.jsx';
import PriceComparison from '../../components/PriceComparison.jsx';
import { menuPhoto, restaurantPhoto } from '../../food-photos.js';
import { dateTime, newKey, won } from '../../format.js';

export default function RestaurantDetail() {
  const { id } = useParams();
  return <RestaurantMenu key={id} id={id} />;
}

function RestaurantMenu({ id }) {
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
  const cartRef = useRef(null);
  const [cartVisible, setCartVisible] = useState(false);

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

  // 모바일: 장바구니가 화면에 보이면 하단 바로가기 바를 숨긴다 (결제 영역을 가리지 않도록)
  const hasCartPanel = Boolean(restaurant.data);
  useEffect(() => {
    const el = cartRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setCartVisible(entry.isIntersecting), { rootMargin: '0px 0px -15% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasCartPanel]);

  const focusCart = (e) => {
    e.preventDefault();
    const el = cartRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  };

  // 모바일: 하단 장바구니 바가 방금 담은 메뉴 다음 줄을 가리지 않도록 필요한 만큼만 스크롤
  const revealNextRow = (el) => {
    const row = el?.closest('li');
    if (!row) return;
    const target = row.nextElementSibling || row;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const bar = document.querySelector('.mobile-cart');
      if (!bar || getComputedStyle(bar).display === 'none') return;
      const overlap = target.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + 12;
      if (overlap > 0) window.scrollBy({ top: overlap, behavior: reduce ? 'auto' : 'smooth' });
    }));
  };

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
  if (!r) return <p className="muted" role="status">불러오는 중…</p>;

  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const cover = restaurantPhoto(r);
  const minPrice = r.menus.length ? Math.min(...r.menus.map((m) => m.price)) : null;

  return (
    <div className={`restaurant-detail ${isCustomer && itemCount > 0 ? 'has-cart-items' : ''}`}>
      <Link to="/#restaurants" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> 음식점 목록</Link>
      <div className="detail-layout">
        <div className="detail-main">
          <section className={`restaurant-intro ${cover ? '' : 'no-cover'}`} aria-labelledby="restaurant-name">
            {cover && <Img src={cover} alt="" className="detail-cover" />}
            <div className="restaurant-intro-body">
              <div className="intro-title">
                <span className="restaurant-kind">{r.category}</span>
                <h1 id="restaurant-name">{r.name}</h1>
                <p className="restaurant-address"><MapPin size={15} aria-hidden="true" /> {r.address}</p>
              </div>
              <dl className="intro-facts">
                <div className="fact-main"><dt><Bike size={15} aria-hidden="true" /> 배달팁</dt><dd>{won(r.delivery_tip)}</dd></div>
                <div>
                  <dt><Star size={15} aria-hidden="true" /> 별점</dt>
                  <dd>{r.review_count > 0 ? <a href="#restaurant-reviews">{r.avg_rating} <span>리뷰 {r.review_count}</span></a> : <span className="muted">리뷰 없음</span>}</dd>
                </div>
                {minPrice !== null && <div><dt>메뉴</dt><dd>{won(minPrice)}부터</dd></div>}
              </dl>
            </div>
          </section>

          <section aria-labelledby="menu-title">
            <h2 id="menu-title">메뉴 <span className="section-count">{r.menus.length}</span></h2>
            {r.menus.length === 0 && <Empty>등록된 메뉴가 없습니다.</Empty>}
            {r.menus.length > 0 && (
              <ul className="menu-list">
                {r.menus.map((m) => {
                  const qty = cart[m.menu_id] || 0;
                  return (
                    <li key={m.menu_id} className={`menu-item ${qty > 0 ? 'in-cart' : ''}`}>
                      <Img src={menuPhoto(m)} alt="" className="menu-thumb" category={r.category} />
                      <div className="grow menu-info">
                        <strong>{m.name}</strong>
                        <span className="menu-price">{won(m.price)}</span>
                      </div>
                      {isCustomer && (
                        qty === 0 ? (
                          <button type="button" className="btn outline add-btn" onClick={(e) => { change(m.menu_id, 1); revealNextRow(e.currentTarget); }} aria-label={`${m.name} 담기`}>
                            <Plus size={16} aria-hidden="true" /> 담기
                          </button>
                        ) : (
                          <div className="stepper" role="group" aria-label={`${m.name} 수량`}>
                            <button type="button" onClick={() => change(m.menu_id, -1)} aria-label={`${m.name} 빼기`}>
                              <Minus size={16} aria-hidden="true" />
                            </button>
                            <span aria-live="polite">{qty}</span>
                            <button type="button" onClick={() => change(m.menu_id, 1)} disabled={qty === 99} aria-label={`${m.name} 더 담기`}>
                              <Plus size={16} aria-hidden="true" />
                            </button>
                          </div>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="restaurant-reviews">
            <h2 id="restaurant-reviews">리뷰 {reviews.data?.length > 0 && <span className="section-count">{reviews.data.length}</span>}</h2>
            {reviews.data?.length === 0 && <Empty>아직 리뷰가 없습니다. 배달을 받은 고객만 리뷰를 남길 수 있어요.</Empty>}
            {reviews.data?.map((v) => (
              <article key={v.review_id} className="card review">
                <div className="row between wrap">
                  <span className="stars" role="img" aria-label={`평점 5점 만점에 ${v.rating}점`}>
                    {'★'.repeat(v.rating)}<span className="stars-off">{'★'.repeat(5 - v.rating)}</span>
                  </span>
                  <span className="muted small">{v.customer_name} · {dateTime(v.created_at)}</span>
                </div>
                {v.content && <p>{v.content}</p>}
                <div className="muted small">{v.items_summary}</div>
              </article>
            ))}
          </section>
        </div>

        <aside className="card cart" id="restaurant-cart" ref={cartRef} tabIndex={-1} aria-labelledby="cart-title">
          <h2 id="cart-title">
            <ShoppingBag size={21} aria-hidden="true" /> 장바구니
            {itemCount > 0 && <span className="cart-count">{itemCount}개</span>}
          </h2>
          {!user && (
            <div className="cart-empty">
              <p>로그인하면 메뉴를 담고 배달팁을 포함한 총액을 비교할 수 있어요.</p>
              <Link className="btn block" to="/login" state={{ restaurantId: id }}>로그인하고 주문하기</Link>
            </div>
          )}
          {user && !isCustomer && <p className="cart-empty">주문은 고객 계정에서만 할 수 있습니다.</p>}
          {isCustomer && items.length === 0 && (
            <p className="cart-empty">메뉴를 담으면 다른 플랫폼과 배달팁까지 포함한 주문 총액을 비교해 드려요.</p>
          )}
          {isCustomer && items.length > 0 && (
            <>
              <ul className="cart-lines">
                {items.map((it) => {
                  const m = r.menus.find((x) => x.menu_id === it.menu_id);
                  return (
                    <li key={it.menu_id}>
                      <span>{m?.name} <span className="muted">× {it.quantity}</span></span>
                      <span>{won((m?.price || 0) * it.quantity)}</span>
                    </li>
                  );
                })}
              </ul>
              {previewing && <p className="muted small" role="status">가격 비교 중…</p>}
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
                  <legend>결제수단 <span className="muted">(모의 결제)</span></legend>
                  <div className="choice-group">
                    {[['카드', CreditCard], ['계좌이체', Landmark]].map(([pm, Icon]) => (
                      <label key={pm} className="choice">
                        <input type="radio" name="pm" checked={paymentMethod === pm} onChange={() => setPaymentMethod(pm)} />
                        <span><Icon size={17} aria-hidden="true" /> {pm}</span>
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
                <p className="cart-payment-note">시연 결제이며 실제 금액은 청구되지 않습니다.</p>
              </div>
            </>
          )}
        </aside>
      </div>

      {isCustomer && itemCount > 0 && !cartVisible && (
        <div className="mobile-cart">
          <a href="#restaurant-cart" className="btn" onClick={focusCart}>
            <ShoppingBag size={18} aria-hidden="true" /> {itemCount}개 담김
            <span>{previewCurrent ? won(preview.final_amount) : '장바구니 보기'}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}
