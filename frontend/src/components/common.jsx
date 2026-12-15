// 공통 UI 조각
import { useCallback, useEffect, useRef, useState } from 'react';
import { illustrations } from '../food-photos.js';

const STATUS_TONE = {
  결제완료: 'blue', 조리중: 'amber', 조리완료: 'violet', 배달중: 'teal', 배달완료: 'green', 거절: 'red',
  결제취소: 'red', 배차대기: 'amber', 배차완료: 'violet', 지급대기: 'amber', 지급완료: 'green',
  활동중: 'green', 비활동: 'gray',
};

export function Badge({ children, tone }) {
  return <span className={`badge ${tone || STATUS_TONE[children] || 'gray'}`}>{children}</span>;
}

export function Alert({ error, kind = 'error', children }) {
  const msg = children || error?.message;
  if (!msg) return null;
  return <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{msg}</div>;
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function Img({ src, alt, className }) {
  const [failedSource, setFailedSource] = useState(null);
  if (!src || failedSource === src) {
    return <img src={illustrations.bowl} alt="" aria-hidden="true" className={`img-placeholder ${className || ''}`} />;
  }
  return <img src={src} alt={alt} className={className} loading="lazy" decoding="async" onError={() => setFailedSource(src)} />;
}

/** 비동기 데이터 로드 훅 */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await fnRef.current();
      setState({ data, error: null, loading: false });
    } catch (error) {
      setState((s) => ({ ...s, error, loading: false }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload, setData: (data) => setState((s) => ({ ...s, data })) };
}

/** 버튼 처리 중 상태 + 오류 표시를 묶은 훅 */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const run = useCallback(async (fn, okMessage) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await fn();
      if (okMessage) setNotice(okMessage);
      return r;
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, notice, run, setError, setNotice };
}
