import React from 'react';
import { GibolMark } from '../pickem/components/Logo4a.jsx';

/**
 * Gibol Brand Components for Sport Hubs (`/nba-playoff-2026`, `/formula-1-2026`,
 * `/premier-league-2025-26`, `/super-league-2025-26`, `/tennis`) — unified 1:1
 * with Gibol v4.0's Athletic Ribbon logogram (`<GibolMark />` + `gibol.`).
 */

export function PulseMark({
  size = 24,
  title = 'Gibol',
  className,
  style,
}) {
  return (
    <span className={className} title={title} style={{ display: 'inline-flex', flexShrink: 0, ...style }}>
      <GibolMark size={size} />
    </span>
  );
}

export function Wordmark({
  height = 24,
  mode = 'auto',
  className,
  style,
  title = 'gibol',
}) {
  const iconPx = Math.max(22, Math.round(height * 1.12));
  const wordPx = Math.max(16, Math.round(iconPx * 0.72));
  const letterColor =
    mode === 'cream' ? '#0B0F17' :
    mode === 'ink'   ? '#F8FAFC' :
    'currentColor';

  return (
    <span
      role="img"
      aria-label={title}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: Math.max(7, Math.round(iconPx * 0.28)),
        verticalAlign: 'middle',
        ...style,
      }}
    >
      <GibolMark size={iconPx} />
      <span
        style={{
          fontFamily: '"Space Grotesk", system-ui, sans-serif',
          fontWeight: 800,
          fontSize: wordPx,
          letterSpacing: '-0.045em',
          lineHeight: 1,
          color: letterColor,
        }}
      >
        gibol<span style={{ color: '#FF5238' }}>.</span>
      </span>
    </span>
  );
}

export function Glyph({ size = 24, title = 'Gibol' }) {
  return <GibolMark size={size} style={{ flexShrink: 0 }} aria-label={title} />;
}

export default function Logo({
  size = 'md',
  glyphOnly = false,
  color,
  className,
  style,
  mode,
}) {
  const sizing =
    size === 'sm' ? 18 :
    size === 'lg' ? 32 :
    24;
  const px = typeof size === 'number' ? size : sizing;

  if (glyphOnly) {
    return (
      <span className={className} style={{ color: color || 'inherit', display: 'inline-flex', ...style }}>
        <GibolMark size={Math.max(18, px)} />
      </span>
    );
  }

  return (
    <Wordmark
      height={Math.max(18, px)}
      mode={mode || 'auto'}
      className={className}
      style={{ color: color || 'inherit', ...style }}
    />
  );
}
