// 카테고리 버튼용 소형 음식 일러스트 (자체 제작 벡터). 알 수 없는 카테고리는 기본 그릇.
const INK = '#16181D';
const s = { stroke: INK, strokeWidth: 1.7, strokeLinejoin: 'round', strokeLinecap: 'round' };

function All() {
  return (
    <g {...s}>
      <rect x="6" y="6" width="12" height="12" rx="4" fill="#FFD866" />
      <rect x="22" y="6" width="12" height="12" rx="4" fill="#E2553A" />
      <rect x="6" y="22" width="12" height="12" rx="4" fill="#3FA34D" />
      <rect x="22" y="22" width="12" height="12" rx="4" fill="var(--cobalt)" />
    </g>
  );
}

function Bunsik() {
  // 떡볶이 접시 + 꼬치
  return (
    <g {...s}>
      <path d="M8 31 L30 9" stroke={INK} strokeWidth="2.2" />
      <ellipse cx="20" cy="26" rx="15" ry="7" fill="#fff" />
      <path d="M8 24c3-6 21-6 24 0" fill="#D9412A" />
      <rect x="11" y="18" width="9" height="4.4" rx="2.2" fill="#F07A4F" transform="rotate(-18 15.5 20)" />
      <rect x="20" y="17" width="9" height="4.4" rx="2.2" fill="#F07A4F" transform="rotate(14 24.5 19)" />
      <rect x="15" y="21" width="9" height="4.4" rx="2.2" fill="#F48B63" />
    </g>
  );
}

function Chicken() {
  return (
    <g {...s}>
      <path d="M9 23c-3-8 4-16 12-14 7 2 9 10 5 15-3 4-14 6-17-1Z" fill="#E5A23A" />
      <path d="M25 23l6 6" />
      <circle cx="32.5" cy="28" r="2.6" fill="#FFF7EA" />
      <circle cx="30" cy="31.5" r="2.6" fill="#FFF7EA" />
      <path d="M13 15c2-2 5-3 8-2" stroke="#FFE4A8" strokeWidth="2.2" />
    </g>
  );
}

function Korean() {
  // 밥 공기 + 숟가락
  return (
    <g {...s}>
      <path d="M10 18c0-6 20-6 20 0" fill="#fff" />
      <path d="M7 19h26c0 7-5.8 12.5-13 12.5S7 26 7 19Z" fill="var(--cobalt)" />
      <path d="M31 8l-6 9" />
      <ellipse cx="32" cy="7" rx="2.2" ry="3" fill="#C9D3F5" transform="rotate(35 32 7)" />
    </g>
  );
}

function Chinese() {
  // 짜장면
  return (
    <g {...s}>
      <path d="M26 6l-8 14M31 7l-10 13" />
      <path d="M6 19h28c0 7-6.3 12.5-14 12.5S6 26 6 19Z" fill="#fff" />
      <path d="M9 19c2-4 20-4 22 0" fill="#4A2A18" />
      <path d="M12 23c3 2 13 2 16 0" stroke="#F2C14E" strokeWidth="1.6" fill="none" />
      <circle cx="21" cy="17.5" r="1.8" fill="#3FA34D" />
    </g>
  );
}

function Japanese() {
  // 초밥
  return (
    <g {...s}>
      <rect x="7" y="20" width="26" height="10" rx="5" fill="#fff" />
      <path d="M8 21c2-6 22-7 25-1-6 3-19 4-25 1Z" fill="#F27E57" />
      <path d="M14 16.5l2 5M20 15.5l2 5.5M26 16l2 5" stroke="#FFD2BF" strokeWidth="1.5" />
    </g>
  );
}

function Pizza() {
  return (
    <g {...s}>
      <path d="M20 33L7 11c8-4 18-4 26 0Z" fill="#FFD866" />
      <path d="M7 11c8-4 18-4 26 0l-2 3.6c-7-3.2-15-3.2-22 0Z" fill="#D58A35" />
      <circle cx="17" cy="18" r="2.4" fill="#D9412A" />
      <circle cx="23" cy="23" r="2.2" fill="#D9412A" />
      <circle cx="20" cy="28" r="1.6" fill="#D9412A" />
    </g>
  );
}

function Western() {
  // 햄버거
  return (
    <g {...s}>
      <path d="M8 18c0-6 5.4-9 12-9s12 3 12 9Z" fill="#E5A23A" />
      <path d="M7 21h26" stroke="#3FA34D" strokeWidth="3" />
      <rect x="8" y="22" width="24" height="4" rx="2" fill="#6B3A22" />
      <path d="M8 28h24c0 2.2-1.8 4-4 4H12c-2.2 0-4-1.8-4-4Z" fill="#E5A23A" />
    </g>
  );
}

function Cafe() {
  return (
    <g {...s}>
      <path d="M9 14h18l-2 17c-.2 1.4-1.3 2-2.6 2h-8.8c-1.3 0-2.4-.6-2.6-2Z" fill="#fff" />
      <path d="M10 19h16l-1.2 10H11.2Z" fill="#8A5636" />
      <path d="M27 17h2.5a3.5 3.5 0 0 1 0 7H26" fill="none" />
      <path d="M15 10c-1.5-2 1.5-3 0-5M20 10c-1.5-2 1.5-3 0-5" stroke="#9DB0F0" />
    </g>
  );
}

function Jokbal() {
  return (
    <g {...s}>
      <ellipse cx="20" cy="26" rx="15" ry="7" fill="#fff" />
      <path d="M9 25c1-5 5-8 9-7l12-2c2 3 1 7-2 9-6 3-14 3-19 0Z" fill="#9A5A33" />
      <path d="M14 22c3-2 9-3 14-3" stroke="#D69B6D" strokeWidth="1.6" />
      <path d="M26 10c3 0 5 2 5 5" fill="none" />
      <path d="M25 13c2-.5 3 .5 3.4 2" stroke="#3FA34D" strokeWidth="2" />
    </g>
  );
}

function Bowl() {
  return (
    <g {...s}>
      <path d="M15 12c-1.5-2 1.5-3 0-5M20 12c-1.5-2 1.5-3 0-5M25 12c-1.5-2 1.5-3 0-5" stroke="#9DB0F0" />
      <path d="M6 18h28c0 7-6.3 13-14 13S6 25 6 18Z" fill="var(--cobalt)" />
      <path d="M8 16c4-2 20-2 24 0v2H8Z" fill="#fff" />
    </g>
  );
}

const MAP = [
  [/분식|떡볶이|김밥/, Bunsik],
  [/치킨|닭/, Chicken],
  [/중식|중국|짜장|짬뽕/, Chinese],
  [/일식|초밥|돈까스|돈가스|회/, Japanese],
  [/피자/, Pizza],
  [/양식|버거|햄버거|패스트/, Western],
  [/카페|디저트|커피|베이커리/, Cafe],
  [/족발|보쌈/, Jokbal],
  [/한식|백반|국밥|찌개|덮밥/, Korean],
];

export default function CategoryArt({ category }) {
  const Art = category === '' ? All : (MAP.find(([re]) => re.test(category))?.[1] || Bowl);
  return (
    <svg className="category-art" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
      <Art />
    </svg>
  );
}
