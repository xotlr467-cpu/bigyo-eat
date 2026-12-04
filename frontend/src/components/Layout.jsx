import { Link, NavLink, useNavigate } from 'react-router-dom';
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
  const items = user ? NAV[user.role] : [['/', '음식점']];
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">비</span>
            <span>비교잇<small>최저가 보장 배달</small></span>
          </Link>
          <nav className="nav">
            {items.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/' || to === '/rider'}>{label}</NavLink>
            ))}
          </nav>
          <div className="account">
            {user ? (
              <>
                <span className="role-chip">{ROLE_LABEL[user.role]}</span>
                <span className="muted">{user.name}</span>
                <button type="button" className="btn ghost sm" onClick={() => { logout(); navigate('/login'); }}>로그아웃</button>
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
      <main className="container">{children}</main>
      <footer className="footer">데이터베이스설계 7분반 4조 · 비교잇 시연용 (모의 결제·모의 타사 가격)</footer>
    </div>
  );
}
