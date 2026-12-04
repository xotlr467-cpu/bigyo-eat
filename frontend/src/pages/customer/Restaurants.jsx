import { useRef, useState } from 'react';
import { ArrowUpRight, Bike, Search, Star, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Alert, Empty, Img, useLoad } from '../../components/common.jsx';
import { foodPhotos, restaurantPhoto } from '../../food-photos.js';
import { won } from '../../format.js';

function RestaurantCard({ restaurant }) {
  const { restaurant_id, name, category, address, review_count, avg_rating, delivery_tip, min_menu_price, listed_platform_count } = restaurant;
  return (
    <Link to={`/restaurants/${restaurant_id}`} className="restaurant-card">
      <div className="restaurant-photo">
        <Img src={restaurantPhoto(restaurant)} alt="" className="thumb" />
        <span className="restaurant-category">{category}</span>
      </div>
      <div className="restaurant-body">
        <div className="restaurant-title">
          <h3>{name}</h3>
          <ArrowUpRight size={19} aria-hidden="true" />
        </div>
        <p className="restaurant-address">{address}</p>
        <div className="restaurant-meta">
          <span><Bike size={16} aria-hidden="true" /> 배달팁 {won(delivery_tip)}</span>
          {min_menu_price !== null && <span>{won(min_menu_price)}부터</span>}
          {review_count > 0 && <span><Star size={14} aria-hidden="true" /> {avg_rating} ({review_count})</span>}
        </div>
        {listed_platform_count > 0 && <p className="available-prices">타 플랫폼 {listed_platform_count}곳과 비교</p>}
      </div>
    </Link>
  );
}

export default function Restaurants() {
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const resultsHeading = useRef(null);
  const { data, error, loading, reload } = useLoad(() => {
    const p = new URLSearchParams();
    if (category) p.set('category', category);
    if (search) p.set('q', search);
    return api(`/restaurants?${p}`);
  }, [category, search]);

  function submitSearch(event) {
    event.preventDefault();
    setCategory('');
    setSearch(q.trim());
    resultsHeading.current?.focus();
  }

  function clearFilters() {
    setCategory('');
    setQ('');
    setSearch('');
  }

  return (
    <div className="storefront">
      <section className="store-hero" aria-labelledby="store-title">
        <div className="store-hero-copy">
          <h1 id="store-title">오늘 뭐 먹을까요?</h1>
          <p>메뉴값부터 배달팁까지 한 번에 비교하세요. 비교잇이 더 비싸고 차이가 10% 이하면 차액을 할인해요.</p>
          <form className="store-search" role="search" onSubmit={submitSearch}>
            <Search size={20} aria-hidden="true" />
            <input type="search" value={q} onChange={(event) => setQ(event.target.value)}
              placeholder="음식점 또는 카테고리 검색" aria-label="음식점 또는 카테고리 검색" />
            <button className="btn" type="submit">검색</button>
          </form>
        </div>
        <img className="store-hero-photo" src={foodPhotos.hero} alt="떡볶이와 군만두" fetchpriority="high" />
      </section>

      <section className="restaurant-results" aria-labelledby="restaurant-results-title" aria-busy={loading}>
        <div className="results-header">
          <div className="results-title">
            <h2 id="restaurant-results-title" ref={resultsHeading} tabIndex={-1}>음식점</h2>
            {!loading && data && <span aria-live="polite">{data.restaurants.length}곳</span>}
          </div>
          <div className="category-filters" role="group" aria-label="카테고리">
            {['', ...(data?.categories ?? [])].map((value) => (
              <button type="button" key={value} aria-pressed={category === value}
                onClick={() => setCategory(value)}>{value || '전체'}</button>
            ))}
          </div>
        </div>
        {search && (
          <button type="button" className="search-filter" onClick={() => { setQ(''); setSearch(''); }}
            aria-label={`검색어 ${search} 지우기`}>
            {search}<X size={15} aria-hidden="true" />
          </button>
        )}
        {error && <><Alert error={error} /><button type="button" className="btn ghost" onClick={reload}>다시 불러오기</button></>}
        {loading && !data && <p className="muted" role="status">음식점을 불러오는 중입니다.</p>}
        {!error && !loading && data?.restaurants.length === 0 && (
          <Empty>
            조건에 맞는 음식점이 없습니다.
            {(search || category) && <div><button type="button" className="btn ghost sm" onClick={clearFilters}>전체 음식점 보기</button></div>}
          </Empty>
        )}
        {!error && <div className="restaurant-grid">
          {data?.restaurants.map((restaurant) => <RestaurantCard key={restaurant.restaurant_id} restaurant={restaurant} />)}
        </div>}
      </section>
    </div>
  );
}
