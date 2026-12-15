import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_HOME, ROLE_LABEL, useAuth } from '../auth.jsx';
import { Alert, useAction } from '../components/common.jsx';
import { BrandMark } from '../components/Brand.jsx';
import { foodPhotos } from '../food-photos.js';

const FIELDS = {
  customer: { key: 'email', label: '이메일', placeholder: 'customer@bigyo.eat', type: 'email' },
  owner: { key: 'business_registration_number', label: '사업자등록번호', placeholder: '123-45-67890' },
  rider: { key: 'phone', label: '연락처', placeholder: '010-5555-0501' },
  admin: { key: 'username', label: '관리자 아이디', placeholder: 'admin' },
};

const DEMO = {
  customer: ['customer@bigyo.eat', 'password123'],
  owner: ['123-45-67890', 'password123'],
  rider: ['010-5555-0501', 'password123'],
  admin: ['admin', 'admin1234'],
};

// Render 배포(*.onrender.com)는 관리자 비밀번호가 무작위 생성이라 로컬 기본값 자동 채우기를 숨긴다
const HOSTED_DEMO = typeof window !== 'undefined' && /\.onrender\.com$/i.test(window.location.hostname);

export default function Login() {
  const [role, setRole] = useState('customer');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { busy, error, run } = useAction();
  const f = FIELDS[role];

  const submit = async (e) => {
    e.preventDefault();
    const user = await run(() => login(role, { [f.key]: id.trim(), password }));
    if (user) {
      const restaurantId = Number(state?.restaurantId);
      navigate(user.role === 'customer' && Number.isInteger(restaurantId) && restaurantId > 0
        ? `/restaurants/${restaurantId}` : ROLE_HOME[user.role]);
    }
  };

  return (
    <div className="auth-wrap auth-split">
      <div className="auth-visual">
        <img className="auth-photo" src={foodPhotos.pork} alt="" />
        <div className="auth-visual-copy">
          <BrandMark size={40} />
          <p>메뉴값에 배달팁까지<br />총액으로 비교해요</p>
        </div>
      </div>
      <form className="card auth-card" onSubmit={submit}>
        <h1>로그인</h1>
        <div className="segmented" role="group" aria-label="역할 선택">
          {Object.keys(FIELDS).map((r) => (
            <button key={r} type="button" aria-pressed={role === r} className={role === r ? 'active' : ''}
              onClick={() => { setRole(r); setId(''); setPassword(''); }}>
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        <label className="field">
          <span>{f.label}</span>
          <input type={f.type || 'text'} inputMode={role === 'rider' ? 'tel' : undefined} value={id} onChange={(e) => setId(e.target.value)} placeholder={f.placeholder} required autoComplete="username" />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        <Alert error={error} />
        <button className="btn block" disabled={busy}>{busy ? '확인 중…' : '로그인'}</button>
        {role === 'admin' && HOSTED_DEMO ? (
          <p className="muted center">배포 시연의 관리자 비밀번호는 무작위로 만들어져요. 팀 담당자에게 받아 입력하세요.</p>
        ) : (
          <button type="button" className="btn ghost block sm" onClick={() => { setId(DEMO[role][0]); setPassword(DEMO[role][1]); }}>
            시연 계정 채우기
          </button>
        )}
        {role !== 'admin' && <p className="muted center">계정이 없나요? <Link to="/signup">회원가입</Link></p>}
      </form>
    </div>
  );
}
