// 비교잇 로고: 그릇 위로 솟은 두 개의 비교 막대 (짧은 쪽 = 더 싼 가격)
export function BrandMark({ size = 32, title }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'} aria-label={title}>
      <rect width="32" height="32" rx="9" fill="var(--cobalt)" />
      <rect x="10.2" y="6" width="4.6" height="12" rx="2.3" fill="#fff" opacity=".55" />
      <rect x="17.2" y="10" width="4.6" height="8" rx="2.3" fill="#fff" />
      <path d="M6 16.5h20c0 5.2-4.3 9.5-9.5 9.5h-1C10.3 26 6 21.7 6 16.5Z" fill="#fff" />
      <path d="M11 20.5h10" stroke="var(--cobalt)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <BrandMark />
      <span className="wordmark-text">비교잇</span>
    </span>
  );
}
