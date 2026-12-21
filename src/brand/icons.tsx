import type { ReactNode } from 'react';

/** 직접 그린 단순한 선 아이콘(저작권 문제가 없는 원본). 색은 currentColor를 쓴다. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const GameIcon = () => (
  <Icon>
    <rect x="3" y="7" width="18" height="11" rx="5" />
    <path d="M8 10.5v4M6 12.5h4" />
    <circle cx="15.5" cy="11.5" r="0.8" fill="currentColor" />
    <circle cx="17.5" cy="13.5" r="0.8" fill="currentColor" />
  </Icon>
);

export const TeamIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
    <circle cx="17" cy="9" r="2.4" />
    <path d="M16.5 14.2c2.6 0 4.5 1.7 4.5 4.3" />
  </Icon>
);

export const SeatIcon = () => (
  <Icon>
    <path d="M6 4h9a2 2 0 0 1 2 2v8H6z" />
    <path d="M4 14h15v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
  </Icon>
);

export const ClockIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

export const KeyIcon = () => (
  <Icon>
    <circle cx="8" cy="12" r="3.5" />
    <path d="M11.5 12H20M17 12v3M20 12v2" />
  </Icon>
);
