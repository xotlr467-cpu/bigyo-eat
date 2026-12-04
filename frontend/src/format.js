export const won = (n) => (n === null || n === undefined ? '-' : `${Number(n).toLocaleString('ko-KR')}원`);

export function dateTime(s) {
  if (!s) return '-';
  // 서버는 'YYYY-MM-DD HH:MM:SS(.ffffff)' (Asia/Seoul) 문자열
  return String(s).replace('T', ' ').slice(0, 16);
}

/** 서버 시각 문자열 두 개의 차이(초) */
export function secondsBetween(later, earlier) {
  const p = (s) => Date.parse(String(s).replace(' ', 'T'));
  return Math.max(0, Math.round((p(later) - p(earlier)) / 1000));
}

export function ago(seconds) {
  if (seconds < 60) return `${seconds}초 전`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 전`;
  return `${Math.floor(seconds / 3600)}시간 전`;
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
