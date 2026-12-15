import { useEffect, useState } from 'react';
import { LogIn, LogOut, Search, X } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ROLE_LABEL, useAuth } from '../auth.jsx';
import { BrandMark } from './Brand.jsx';

const NAV = {
  customer: [['/', '음식점'], ['/orders', '주문 내역'], ['/addresses', '배송지']],
  owner: [['/owner/orders', '주문 관리'], ['/owner/restaurants', '음식점·메뉴'], ['/owner/settlements', '정산 내역']],
  rider: [['/rider', '배달'], ['/rider/settlements', '정산 내역']],
  admin: [['/admin/pricing', '타 플랫폼 가격'], ['/admin/guarantees', '보장 내역'], ['/admin/settlements', '정산·잔여금액']],
};

const WORKSPACE = { owner: '점주 센터', rider: '라이더 센터', admin: '관리자 콘솔' };

function HeaderSearch() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const urlQuery = pathname === '/' ? params.get('q') || '' : '';
  const [value, setValue] = useState(urlQuery);
  useEffect(() => { setValue(urlQuery); }, [urlQuery]);

  const submit = (event) => {
    event.preventDefault();
    const q = value.trim();
    const next = new URLSearchParams(pathname === '/' ? params : undefined);
    next.delete('category');
    if (q) next.set('q', q); else next.delete('q');
    const qs = next.toString();
    navigate(`/${qs ? `?${qs}` : ''}#restaurants`);
  };

  const clear = () => {
    setValue('');
    if (urlQuery) {
      const next = new URLSearchParams(params);
      next.delete('q');
      const qs = next.toString();
      navigate(`/${qs ? `?${qs}` : ''}`);
    }
  };

  return (
    <form className="header-search" role="search" onSubmit={submit}>
      <Search size={18} aria-hidden="true" />
      <label htmlFor="site-search" className="sr-only">음식점 이름이나 카테고리 검색</label>
      <input id="site-search" type="search" name="q" value={value} onChange={(e) => setValue(e.target.value)}
        placeholder="음식점, 카테고리 검색" autoComplete="off" enterKeyHint="search" spellCheck={false} />
      {value && (
        <button type="button" className="search-clear" onClick={clear} aria-label="검색어 지우기">
          <X size={16} aria-hidden="true" />
        </button>
      )}
      <button type="submit" className="search-submit">검색</button>
    </form>
  );
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const role = user?.role;
  const items = user ? NAV[role] : [];
  const showSearch = !user || role === 'customer';
  const workspace = WORKSPACE[role];

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <div className={`app ${workspace ? 'is-workspace' : ''}`}>
      <a className="skip-link" href="#main-content">본문 바로가기</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" aria-label="비교잇 홈">
            <BrandMark />
            <span className="brand-word">비교잇</span>
            {workspace && <span className="brand-workspace">{workspace}</span>}
          </Link>
          {showSearch && <HeaderSearch />}
          {items.length > 0 && (
            <nav className="nav" aria-label="주 메뉴">
              {items.map(([to, label]) => (
                <NavLink key={to} to={to} end={to === '/' || to === '/rider'}>{label}</NavLink>
              ))}
            </nav>
          )}
          <div className="account">
            {user ? (
              <>
                <span className="account-who">
                  <span className="account-name">{user.name}</span>
                  <span className="account-role">{ROLE_LABEL[role]}</span>
                </span>
                <button type="button" className="btn ghost sm" aria-label="로그아웃" onClick={() => { logout(); navigate('/login'); }}>
                  <LogOut size={15} aria-hidden="true" /><span className="hide-xs">로그아웃</span>
                </button>
              </>
            ) : (
              <>
                <Link className="btn ghost sm" to="/login"><LogIn size={15} aria-hidden="true" />로그인</Link>
                <Link className="btn sm hide-xs" to="/signup">회원가입</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="container">{children}</main>
      <footer className="footer">
        <div className="footer-inner">
          <Link to="/" className="footer-brand"><BrandMark size={22} />비교잇</Link>
          <span>시연 서비스입니다. 결제와 타 플랫폼 가격은 모의 데이터로 동작해요.</span>
        </div>
      </footer>
    </div>
  );
}
