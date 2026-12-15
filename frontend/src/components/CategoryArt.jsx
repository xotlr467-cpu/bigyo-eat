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
  // 돌솥비빔밥: 검은 돌솥 + 나물 + 달걀
  return (
    <g {...s}>
      <path d="M5 19h30c0 7.5-6.7 13-15 13S5 26.5 5 19Z" fill="#2B2E36" />
      <path d="M7 19c1.5-5 24.5-5 26 0Z" fill="#FFF7EA" />
      <path d="M9 18.5c1-2.4 4-3.4 6-2.6" stroke="#3FA34D" strokeWidth="2.2" fill="none" />
      <path d="M25 15.6c2.4-.4 5 .8 6 2.8" stroke="#F07A2F" strokeWidth="2.2" fill="none" />
      <ellipse cx="20" cy="16.4" rx="5.4" ry="3.2" fill="#fff" />
      <circle cx="20.4" cy="16.2" r="1.9" fill="#FFB41F" stroke="none" />
      <path d="M33 21h3.5" />
      <path d="M3.5 21H7" />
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
  // 딸기 생크림 케이크 조각
  return (
    <g {...s}>
      <path d="M6 20l24-8v18H6Z" fill="#FFE7A8" />
      <path d="M6 20l24-8 4 2-24 8Z" fill="#fff" />
      <path d="M6 20v10h4V22Z" fill="#fff" />
      <path d="M10 25.5h20" stroke="#F4B6C0" strokeWidth="2.4" />
      <circle cx="14" cy="25.5" r="1.4" fill="#E5374A" stroke="none" />
      <circle cx="21" cy="25.5" r="1.4" fill="#E5374A" stroke="none" />
      <path d="M27 13.6c-2.4-1-3.2-4-1.2-5.8 1.4 1.1 3.4 1.2 4.6.1 1 2.4-.6 5.5-3.4 5.7Z" fill="#E5374A" />
      <path d="M27 8l-.6-2.4M27.2 7.4l2.2-1.4" stroke="#3FA34D" />
    </g>
  );
}

function Salad() {
  // 닭가슴살 샐러드 볼
  return (
    <g {...s}>
      <path d="M10 17c-1-4.5 3.5-7 6-4.5 1-3.6 6.6-3.6 7.6 0 2.4-2.4 7.4 0 6.4 4.5Z" fill="#62B85A" />
      <path d="M14 15.8c2-1.6 3.6-1.6 5 .2" stroke="#2F7F3A" strokeWidth="1.3" fill="none" />
      <rect x="18" y="11.5" width="11" height="4.6" rx="2.3" fill="#F2D3A6" transform="rotate(-12 23.5 13.8)" />
      <circle cx="12.6" cy="15" r="2.6" fill="#E5374A" />
      <path d="M5 18h30c0 7.2-6.7 13-15 13S5 25.2 5 18Z" fill="#fff" />
      <path d="M11 24.5c5 1.6 13 1.6 18 0" stroke="#9DB0F0" strokeWidth="1.4" fill="none" />
    </g>
  );
}

function Asian() {
  // 쌀국수: 맑은 국물 + 고수 + 라임 + 젓가락
  return (
    <g {...s}>
      <path d="M22 4l-4 13M28 5l-7 12" />
      <path d="M5 18h30c0 7.2-6.7 13-15 13S5 25.2 5 18Z" fill="#fff" />
      <path d="M7.5 18.4c3-2.2 22-2.2 25 0" fill="#F4E3B5" />
      <path d="M11 18c2.5 1.4 5 1.4 7.5 0s5-1.4 7.5 0" stroke="#E6D29A" strokeWidth="1.3" fill="none" />
      <circle cx="13" cy="16.2" r="1.7" fill="#3FA34D" />
      <path d="M27 14.4a3.4 3.4 0 0 1 5.4 3.4Z" fill="#B7DB4E" />
      <path d="M10 25h20" stroke="#E2553A" strokeWidth="1.8" />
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
  [/샐러드|포케|비건/, Salad],
  [/아시안|쌀국수|베트남|태국|팟타이/, Asian],
  [/치킨|닭/, Chicken],
  [/중식|중국|짜장|짬뽕/, Chinese],
  [/일식|초밥|돈까스|돈가스|회/, Japanese],
  [/피자/, Pizza],
  [/양식|버거|햄버거|패스트/, Western],
  [/카페|디저트|커피|베이커리|케이크/, Cafe],
  [/족발|보쌈/, Jokbal],
  [/한식|백반|국밥|찌개|덮밥|비빔밥/, Korean],
];

export function categoryArtFor(category) {
  if (category === '') return All;
  return MAP.find(([re]) => re.test(category || ''))?.[1] || Bowl;
}

export default function CategoryArt({ category, size = 40, className = '' }) {
  const Art = categoryArtFor(category);
  return (
    <svg className={`category-art ${className}`.trim()} viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" focusable="false">
      <Art />
    </svg>
  );
}
