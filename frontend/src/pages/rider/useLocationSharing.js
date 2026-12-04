// 라이더 위치 공유: 동의 + 페이지가 보이는 동안에만 약 10초마다 담당 배달(배차완료·배달중)에 좌표 전송.
// 권한 거부·GPS 오류가 나도 배달 처리는 계속할 수 있다. 백그라운드 추적은 하지 않는다.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api.js';

export const GPS_INTERVAL_MS = 10_000;
/** 이보다 오래된 GPS 측정값은 전송하지 않는다 (서버 갱신시각이 실제 위치 신선도를 반영하도록) */
export const MAX_FIX_AGE_MS = 30_000;

export function useLocationSharing(enabled, deliveryIds) {
  const [state, setState] = useState({ status: 'idle', message: null, lastSentAt: null, coords: null });
  const latest = useRef(null);
  const idsKey = deliveryIds.join(',');

  // 동의를 바꾸면 이전 측정값 폐기
  useEffect(() => { latest.current = null; }, [enabled]);

  useEffect(() => {
    if (!enabled) { setState((s) => ({ ...s, status: 'idle', message: null })); return undefined; }
    if (!('geolocation' in navigator)) {
      setState((s) => ({ ...s, status: 'error', message: '이 브라우저는 위치 정보를 지원하지 않습니다. 배달 처리는 계속할 수 있습니다.' }));
      return undefined;
    }
    let stopped = false;
    const onPosition = (pos) => {
      if (stopped) return;
      latest.current = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, timestamp: pos.timestamp || Date.now() };
      setState((s) => ({ ...s, coords: latest.current, message: null, status: s.status === 'error' ? 'waiting' : s.status }));
    };
    const onError = (err) => {
      if (stopped) return;
      latest.current = null; // 오류 후에는 이전 위치를 재전송하지 않음
      const message = err.code === err.PERMISSION_DENIED
        ? '위치 권한이 거부되었습니다. 브라우저 설정에서 허용하면 공유가 시작됩니다. 배달 처리는 계속할 수 있습니다.'
        : 'GPS 위치를 가져오지 못했습니다. 잠시 후 다시 시도합니다. 배달 처리는 계속할 수 있습니다.';
      setState((s) => ({ ...s, status: 'error', message, coords: null }));
    };
    const GEO_OPTS = { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 };
    const watchId = navigator.geolocation.watchPosition(onPosition, onError, GEO_OPTS);
    // 정지 상태에서는 watch 콜백이 오지 않을 수 있어 주기마다 현재 위치를 새로 요청
    const refresh = () => {
      if (!stopped && document.visibilityState === 'visible') navigator.geolocation.getCurrentPosition(onPosition, onError, GEO_OPTS);
    };

    const send = async () => {
      if (stopped || document.visibilityState !== 'visible') return; // 화면이 보일 때만
      const ids = idsKey ? idsKey.split(',').map(Number) : [];
      const fix = latest.current;
      if (!fix || ids.length === 0) {
        setState((s) => ({ ...s, status: s.status === 'error' ? 'error' : 'waiting' }));
        return;
      }
      if (Date.now() - fix.timestamp > MAX_FIX_AGE_MS) {
        setState((s) => ({ ...s, status: 'error', message: '최근 30초 동안 새 GPS 위치를 받지 못해 전송을 멈췄습니다. 배달 처리는 계속할 수 있습니다.' }));
        return;
      }
      const body = { latitude: fix.latitude, longitude: fix.longitude };
      try {
        await Promise.all(ids.map((id) => api(`/rider/deliveries/${id}/location`, { method: 'PUT', body })));
        if (!stopped) setState((s) => ({ ...s, status: 'sharing', message: null, lastSentAt: new Date() }));
      } catch (e) {
        if (!stopped) setState((s) => ({ ...s, status: 'error', message: `위치 전송 실패: ${e.message}` }));
      }
    };
    const first = setTimeout(send, 1500);
    const timer = setInterval(() => { refresh(); setTimeout(send, 1500); }, GPS_INTERVAL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') send(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watchId);
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, idsKey]);

  return state;
}
