import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);

function decode(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(atob(part).split('').map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));
    const p = JSON.parse(json);
    if (p.exp && p.exp * 1000 < Date.now()) return null;
    return { role: p.role, id: p.id, name: p.name };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const t = getToken();
    return t ? decode(t) : null;
  });

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);

  const login = useCallback(async (role, credentials) => {
    const res = await api(`/auth/${role}/login`, { method: 'POST', body: credentials });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const signup = useCallback(async (role, data) => {
    const res = await api(`/auth/${role}/signup`, { method: 'POST', body: data });
    setToken(res.token);
    setUser({ role: res.user.role, id: res.user.id, name: res.user.name });
    return res.user;
  }, []);

  const value = useMemo(() => ({ user, login, signup, logout }), [user, login, signup, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export const ROLE_LABEL = { customer: '고객', owner: '점주', rider: '라이더', admin: '관리자' };
export const ROLE_HOME = { customer: '/', owner: '/owner/orders', rider: '/rider', admin: '/admin/pricing' };
