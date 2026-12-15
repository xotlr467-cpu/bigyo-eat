import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ChartNoAxesColumn, MapPin, Star, X } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../../api.js';
import CategoryArt from '../../components/CategoryArt.jsx';
import { Alert, Img, useLoad } from '../../components/common.jsx';
import GuaranteeDialog from '../../components/GuaranteeDialog.jsx';
import { foodPhotos, restaurantPhoto } from '../../food-photos.js';
import { won } from '../../format.js';

const NULL_LAST = Number.POSITIVE_INFINITY;
const SORTS = {
  default: { label: '기본순', fn: (a, b) => a.restaurant_id - b.restaurant_id },
  tip: { label: '배달팁 낮은 순', fn: (a, b) => a.delivery_tip - b.delivery_tip },
  price: { label: '메뉴 최저가 낮은 순', fn: (a, b) => (a.min_menu_price ?? NULL_LAST) - (b.min_menu_price ?? NULL_LAST) },
  rating: { label: '별점 높은 순', fn: (a, b) => (Number(b.avg_rating) || -1) - (Number(a.avg_rating) || -1) },
  reviews: { label: '리뷰 많은 순', fn: (a, b) => b.review_count - a.review_count },
};

function RestaurantCard({ restaurant }) {
  const { restaurant_id, name, category, address, review_count, avg_rating, delivery_tip, min_menu_price, listed_platform_count } = restaurant;
  return (
    <li>
      <Link to={`/restaurants/${restaurant_id}`} className="shop-card">
        <div className="shop-photo">
          <Img src={restaurantPhoto(restaurant)} alt="" className="thumb" category={category} />
        </div>
        <div className="shop-body">
          <div className="shop-top">
            <span className="shop-category">{category}</span>
            {review_count > 0 ? (
              <span className="shop-rating" aria-label={`별점 ${avg_rating}점, 리뷰 ${review_count}개`}>
                <Star size={14} aria-hidden="true" fill="currentColor" /> <b>{avg_rating}</b> <span>({review_count})</span>
              </span>
            ) : <span className="shop-rating none">리뷰 없음</span>}
          </div>
          <h3>{name}</h3>
          <dl className="shop-fees">
            <div className="fee-main"><dt>배달팁</dt><dd>{won(delivery_tip)}</dd></div>
            {min_menu_price !== null && <div><dt>메뉴</dt><dd>{won(min_menu_price)}부터</dd></div>}
          </dl>
          <div className="shop-foot">
            {listed_platform_count > 0 && (
              <span className="compare-tag"><ChartNoAxesColumn size={14} aria-hidden="true" />타 플랫폼 {listed_platform_count}곳과 총액 비교</span>
            )}
            <span className="shop-address"><MapPin size={13} aria-hidden="true" />{address}</span>
          </div>
        </div>
      </Link>
    </li>
  );
}

function Promo({ onOpenRules }) {
  return (
    <section className="promo" aria-labelledby="promo-title">
      <img className="promo-photo" src={foodPhotos.hero} alt="" fetchpriority="high" decoding="async" />
      <div className="promo-copy">
        <h1 id="promo-title">10% 이내로 비싸면<br />차액만큼 바로 할인</h1>
        <p>메뉴값과 배달팁을 합친 총액으로 비교해요.</p>
        <button type="button" className="btn sm on-dark" onClick={onOpenRules}>보장 조건 보기</button>
      </div>
    </section>
  );
}

export default function Restaurants() {
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const category = params.get('category') || '';
  const search = params.get('q') || '';
  const sortKey = SORTS[params.get('sort')] ? params.get('sort') : 'default';
  const [rulesOpen, setRulesOpen] = useState(false);
  const resultsRef = useRef(null);

  const { data, error, loading, reload } = useLoad(() => {
    const p = new URLSearchParams();
    if (category) p.set('category', category);
    if (search) p.set('q', search);
    return api(`/restaurants?${p}`);
  }, [category, search]);

  // 카테고리 목록은 검색·필터와 무관하게 유지 (필터 결과가 비어도 버튼이 사라지지 않게)
  const [categories, setCategories] = useState([]);
  useEffect(() => { if (data?.categories) setCategories(data.categories); }, [data]);

  useEffect(() => {
    if (hash === '#restaurants' && data) {
      resultsRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }, [hash, data]);

  const restaurants = useMemo(
    () => (data?.restaurants ? [...data.restaurants].sort(SORTS[sortKey].fn) : []),
    [data, sortKey],
  );

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const clearFilters = () => update({ category: '', q: '' });

  return (
    <div className="storefront">
      <Promo onOpenRules={() => setRulesOpen(true)} />
      <GuaranteeDialog open={rulesOpen} onClose={() => setRulesOpen(false)} />

      {categories.length > 0 && (
        <nav className="category-rail" aria-label="카테고리">
          {['', ...categories].map((value) => (
            <button type="button" key={value || 'all'} aria-pressed={category === value}
              onClick={() => update({ category: value })}>
              <span className="category-icon"><CategoryArt category={value} /></span>
              <span className="category-name">{value || '전체'}</span>
            </button>
          ))}
        </nav>
      )}

      <section id="restaurants" ref={resultsRef} className="results" aria-labelledby="results-title" aria-busy={loading}>
        <div className="results-bar">
          <div className="results-title">
            <h2 id="results-title">{category || '전체 음식점'}</h2>
            {data && <span aria-live="polite">{restaurants.length}곳</span>}
            {search && (
              <button type="button" className="filter-pill" onClick={() => update({ q: '' })} aria-label={`검색어 ${search} 지우기`}>
                “{search}” 검색 결과<X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          <label className="sort-select">
            <ArrowDownWideNarrow size={16} aria-hidden="true" />
            <span className="sr-only">정렬</span>
            <select value={sortKey} onChange={(e) => update({ sort: e.target.value === 'default' ? '' : e.target.value })}>
              {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
            </select>
          </label>
        </div>

        {error && (
          <div className="state-box">
            <Alert error={error} />
            <button type="button" className="btn ghost" onClick={reload}>다시 불러오기</button>
          </div>
        )}
        {loading && !data && (
          <ul className="shop-list" aria-hidden="true">
            {[0, 1].map((i) => <li key={i} className="shop-card skeleton" />)}
          </ul>
        )}
        {!error && data && restaurants.length === 0 && (
          <div className="state-box">
            <p><strong>조건에 맞는 음식점이 없어요.</strong></p>
            <p className="muted">검색어를 바꾸거나 전체 음식점을 확인해 보세요.</p>
            {(search || category) && <button type="button" className="btn ghost" onClick={clearFilters}>전체 음식점 보기</button>}
          </div>
        )}
        {!error && restaurants.length > 0 && (
          <ul className="shop-list">
            {restaurants.map((r) => <RestaurantCard key={r.restaurant_id} restaurant={r} />)}
          </ul>
        )}
      </section>
    </div>
  );
}
