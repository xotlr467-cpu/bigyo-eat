import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROLE_HOME, ROLE_LABEL, useAuth } from '../auth.jsx';
import { Alert, useAction } from '../components/common.jsx';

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

export default function Login() {
  const [role, setRole] = useState('customer');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const f = FIELDS[role];

  const submit = async (e) => {
    e.preventDefault();
    const user = await run(() => login(role, { [f.key]: id.trim(), password }));
    if (user) navigate(ROLE_HOME[user.role]);
  };

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <h1>로그인</h1>
        <div className="segmented" role="tablist" aria-label="역할 선택">
          {Object.keys(FIELDS).map((r) => (
            <button key={r} type="button" role="tab" aria-selected={role === r} className={role === r ? 'active' : ''}
              onClick={() => { setRole(r); setId(''); setPassword(''); }}>
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        <label className="field">
          <span>{f.label}</span>
          <input type={f.type || 'text'} value={id} onChange={(e) => setId(e.target.value)} placeholder={f.placeholder} required autoComplete="username" />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        <Alert error={error} />
        <button className="btn block" disabled={busy}>{busy ? '확인 중…' : `${ROLE_LABEL[role]}로 로그인`}</button>
        <button type="button" className="btn ghost block sm" onClick={() => { setId(DEMO[role][0]); setPassword(DEMO[role][1]); }}>
          시연 계정 채우기
        </button>
        {role !== 'admin' && <p className="muted center">계정이 없나요? <Link to="/signup">회원가입</Link></p>}
        {role === 'admin' && <p className="muted center small">관리자 계정은 서버 환경변수(ADMIN_USERNAME / ADMIN_PASSWORD)로 지정합니다.</p>}
      </form>
    </div>
  );
}
