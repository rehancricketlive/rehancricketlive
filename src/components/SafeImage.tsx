import { useState } from 'react';
import { sanitizeHttpUrl } from '../types/auction';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  fallbackText: string;
  accentColor?: string;
  className?: string;
}

export function SafeImage({
  src,
  alt,
  fallbackText,
  accentColor = '#1D4ED8',
  className = 'w-12 h-12 rounded-lg',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeHttpUrl(src);

  if (!safeSrc || failed) {
    const initials = fallbackText
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 3) || 'RC';

    return (
      <div
        role="img"
        aria-label={alt}
        style={{ backgroundColor: accentColor }}
        className={`${className} flex items-center justify-center font-display font-bold text-white select-none shrink-0`}
      >
        <span className="text-xs tracking-wide">{initials}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover shrink-0 bg-slate-100 dark:bg-slate-800`}
    />
  );
}
