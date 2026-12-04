// 고객 화면 라이더 현재 위치 지도 (Leaflet + OpenStreetMap 타일)
import { useEffect, useRef } from 'react';
import L from 'leaflet';

export default function RiderMap({ latitude, longitude, label }) {
  const el = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);

  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([latitude, longitude], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map.current);
    marker.current = L.circleMarker([latitude, longitude], {
      radius: 10, color: '#0f766e', weight: 3, fillColor: '#14b8a6', fillOpacity: 0.85,
    }).addTo(map.current);
    return () => { map.current.remove(); map.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map.current) return;
    marker.current.setLatLng([latitude, longitude]);
    if (label) marker.current.bindTooltip(label, { permanent: false });
    map.current.panTo([latitude, longitude]);
  }, [latitude, longitude, label]);

  return <div ref={el} className="map" role="img" aria-label={`라이더 위치 지도: 위도 ${latitude}, 경도 ${longitude}`} />;
}
