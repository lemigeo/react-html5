import type { CSSProperties } from 'react';

/**
 * Dango Hiroba 마스코트(경단). 이 프로젝트를 위해 직접 그린 원본 SVG이다.
 * 세 가지 색 경단을 꼬치에 꿴 모양이며, 얼굴은 가운데 경단에 있다.
 */
export function Dango({ size = 160, style }: { size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={(size * 160) / 120} viewBox="0 0 120 160" role="img" aria-label="경단 마스코트" style={style}>
      <rect x="57" y="6" width="6" height="148" rx="3" fill="#c98f5a" />
      <circle cx="60" cy="30" r="24" fill="#ff8fb8" />
      <circle cx="60" cy="78" r="26" fill="#fff4e6" stroke="#f0dcc4" strokeWidth="2" />
      <circle cx="60" cy="128" r="24" fill="#8fdc4d" />
      <circle cx="50" cy="74" r="3.4" fill="#3c3c3c" />
      <circle cx="70" cy="74" r="3.4" fill="#3c3c3c" />
      <circle cx="42" cy="84" r="4.5" fill="#ffb3c7" opacity="0.8" />
      <circle cx="78" cy="84" r="4.5" fill="#ffb3c7" opacity="0.8" />
      <path d="M52 84 Q60 92 68 84" fill="none" stroke="#3c3c3c" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="50" cy="20" rx="7" ry="4" fill="#fff" opacity="0.5" />
      <ellipse cx="50" cy="118" rx="7" ry="4" fill="#fff" opacity="0.4" />
    </svg>
  );
}

export const SERVICE_NAME = 'Dango Hiroba';

/** 상단 로고: 작은 경단과 서비스 이름 */
export function Logo({ onClick }: { onClick?: () => void }) {
  const content = (
    <>
      <Dango size={26} />
      <span>{SERVICE_NAME}</span>
    </>
  );
  return onClick ? (
    <button className="logo" onClick={onClick} aria-label={`${SERVICE_NAME} 홈`}>
      {content}
    </button>
  ) : (
    <span className="logo">{content}</span>
  );
}
