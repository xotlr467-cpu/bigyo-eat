import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Alert, Empty, Img, useLoad } from '../../components/common.jsx';
import { won } from '../../format.js';

export default function Restaurants() {
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const { data, error, loading } = useLoad(() => {
    const p = new URLSearchParams();
    if (category) p.set('category', category);
    if (search) p.set('q', search);
    return api(`/restaurants?${p}`);
  }, [category, search]);

  return (
    <>
      <section className="hero">
        <h1>같은 메뉴, 더 비싸게 사지 마세요</h1>
        <p>장바구니를 담으면 타 플랫폼 총액과 바로 비교하고, 차이가 10% 이하이면 차액을 자동으로 할인해 드립니다.</p>
      </section>
      <div className="toolbar">
        <div className="chips">
          <button type="button" className={`chip ${category === '' ? 'active' : ''}`} onClick={() => setCategory('')}>전체</button>
          {data?.categories.map((c) => (
            <button type="button" key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
        <form className="search" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="상호명·카테고리 검색" aria-label="검색" />
          <button className="btn sm">검색</button>
        </form>
      </div>
      <Alert error={error} />
      {loading && !data && <p className="muted">불러오는 중…</p>}
      {data && data.restaurants.length === 0 && <Empty>조건에 맞는 음식점이 없습니다.</Empty>}
      <div className="grid cards">
        {data?.restaurants.map((r) => (
          <Link key={r.restaurant_id} to={`/restaurants/${r.restaurant_id}`} className="card restaurant-card">
            <Img src={r.image_path} alt={r.name} className="thumb" />
            <div className="restaurant-body">
              <div className="row between">
                <strong>{r.name}</strong>
                <span className="muted small">{r.category}</span>
              </div>
              <div className="muted small">{r.address}</div>
              <div className="row gap small">
                <span>배달팁 {won(r.delivery_tip)}</span>
                {r.min_menu_price !== null && <span>· 최소 {won(r.min_menu_price)}</span>}
                <span>· ★ {r.avg_rating ?? '-'} ({r.review_count})</span>
              </div>
              {r.listed_platform_count > 0
                ? <span className="badge teal">타 플랫폼 {r.listed_platform_count}곳과 가격 비교</span>
                : <span className="badge gray">비교 플랫폼 없음</span>}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
