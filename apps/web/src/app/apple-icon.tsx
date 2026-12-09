import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** The home-screen icon. The same mark as `components/logo.tsx`, on the dark canvas. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#131518',
      }}
    >
      <svg width="116" height="116" viewBox="0 0 32 32" fill="none">
        <g stroke="#f6f7f8" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 25V9" />
          <path d="M24.5 25V9" />
          <path d="M7.5 19.5C13.5 19.5 18.5 14.5 24.5 14.5" />
        </g>
        <circle cx="24.5" cy="8.5" r="3.4" fill="#ff4b32" />
      </svg>
    </div>,
    size,
  );
}
