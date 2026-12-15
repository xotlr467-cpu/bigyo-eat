import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROLE_HOME, ROLE_LABEL, useAuth } from '../auth.jsx';
import { Alert, useAction } from '../components/common.jsx';
import { BrandMark } from '../components/Brand.jsx';
import { foodPhotos } from '../food-photos.js';

export default function Signup() {
  const [role, setRole] = useState('customer');
  const [form, setForm] = useState({ name: '', password: '', phone: '', email: '', business_registration_number: '', transport_mode: '오토바이' });
  const { signup } = useAuth();
  const navigate = useNavigate();
  const { busy, error, run, setError } = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (new TextEncoder().encode(form.password).length > 72) {
      setError(new Error('비밀번호가 너무 깁니다 (UTF-8 기준 72바이트 이하, 한글은 약 24자까지)'));
      return;
    }
    const data = { name: form.name, password: form.password, phone: form.phone };
    if (role === 'customer') data.email = form.email;
    if (role === 'owner') data.business_registration_number = form.business_registration_number;
    if (role === 'rider') data.transport_mode = form.transport_mode;
    const user = await run(() => signup(role, data));
    if (user) navigate(ROLE_HOME[role]);
  };

  return (
    <div className="auth-wrap auth-split">
      <div className="auth-visual">
        <img className="auth-photo" src={foodPhotos.chicken} alt="" />
        <div className="auth-visual-copy">
          <BrandMark size={40} />
          <p>고객, 점주, 라이더<br />한 곳에서 시작해요</p>
        </div>
      </div>
      <form className="card auth-card" onSubmit={submit}>
        <h1>회원가입</h1>
        <div className="segmented" role="group" aria-label="가입 유형">
          {['customer', 'owner', 'rider'].map((r) => (
            <button key={r} type="button" aria-pressed={role === r} className={role === r ? 'active' : ''} onClick={() => setRole(r)}>{ROLE_LABEL[r]}</button>
          ))}
        </div>
        <label className="field"><span>이름</span><input value={form.name} onChange={set('name')} maxLength={30} required autoComplete="name" /></label>
        {role === 'customer' && (
          <label className="field"><span>이메일 (로그인 ID)</span><input type="email" value={form.email} onChange={set('email')} maxLength={100} required autoComplete="email" /></label>
        )}
        {role === 'owner' && (
          <label className="field"><span>사업자등록번호 (로그인 ID)</span>
            <input value={form.business_registration_number} onChange={set('business_registration_number')} placeholder="000-00-00000" pattern="\d{3}-\d{2}-\d{5}" required />
          </label>
        )}
        <label className="field"><span>{role === 'customer' ? '전화번호' : role === 'rider' ? '연락처 (로그인 ID)' : '연락처'}</span>
          <input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="010-1234-5678" required autoComplete="tel" />
        </label>
        {role === 'rider' && (
          <label className="field"><span>운송수단</span>
            <select value={form.transport_mode} onChange={set('transport_mode')}>
              {['오토바이', '자전거', '도보'].map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
        )}
        <label className="field"><span>비밀번호 (8자 이상)</span>
          <input type="password" value={form.password} onChange={set('password')} minLength={8} required autoComplete="new-password" />
        </label>
        <Alert error={error} />
        <button className="btn block" disabled={busy}>{busy ? '가입 중…' : `${ROLE_LABEL[role]}로 가입`}</button>
        <p className="muted center">이미 계정이 있나요? <Link to="/login">로그인</Link></p>
      </form>
    </div>
  );
}
