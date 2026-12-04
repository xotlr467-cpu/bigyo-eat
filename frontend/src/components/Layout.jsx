import { useEffect } from 'react';
import { LogOut, Utensils } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_LABEL, useAuth } from '../auth.jsx';

const NAV = {
  customer: [['/', '음식점'], ['/orders', '주문 내역'], ['/addresses', '배송지']],
  owner: [['/owner/orders', '주문 관리'], ['/owner/restaurants', '음식점·메뉴'], ['/owner/settlements', '정산 내역']],
  rider: [['/rider', '배달'], ['/rider/settlements', '정산 내역']],
  admin: [['/admin/pricing', '타 플랫폼 가격'], ['/admin/guarantees', '보장 내역'], ['/admin/settlements', '정산·잔여금액']],
};

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const items = user ? NAV[user.role] : [['/', '음식점']];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <a className="skip-link" href="#main-content">본문 바로가기</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark"><Utensils size={19} aria-hidden="true" /></span>
            <span>비교잇</span>
          </Link>
          <nav className="nav" aria-label="주 메뉴">
            {items.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/' || to === '/rider'}>{label}</NavLink>
            ))}
          </nav>
          <div className="account">
            {user ? (
              <>
                <span className="role-chip">{ROLE_LABEL[user.role]}</span>
                <span className="muted account-name">{user.name}</span>
                <button type="button" className="btn ghost sm" onClick={() => { logout(); navigate('/login'); }}>
                  <LogOut size={15} aria-hidden="true" />로그아웃
                </button>
              </>
            ) : (
              <>
                <Link className="btn ghost sm" to="/login">로그인</Link>
                <Link className="btn sm" to="/signup">회원가입</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="container">{children}</main>
      <footer className="footer">
        <div className="footer-inner">
          <Link to="/">비교잇</Link>
          <span>시연 서비스 · 모의 결제 및 가격 데이터</span>
        </div>
      </footer>
    </div>
  );
}
