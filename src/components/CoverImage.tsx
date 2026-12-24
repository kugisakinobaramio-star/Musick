import { useEffect, useState } from 'react';
import { ARTWORK } from '../data/catalog';
import { apiUrl } from '../utils/apiUrl';
import { toProxiedImageUrl } from '../utils/playerEngine';

interface CoverImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackSrc?: string;
  initials?: string;
}

export function CoverImage({
  src,
  alt,
  className = '',
  fallbackSrc = ARTWORK.englishVinyl,
  initials,
}: CoverImageProps) {
  const [failed, setFailed] = useState(false);
  const resolved = toProxiedImageUrl(src) || (initials ? '' : fallbackSrc);
  const [imgSrc, setImgSrc] = useState(resolved);

  useEffect(() => {
    setFailed(false);
    setImgSrc(toProxiedImageUrl(src) || (initials ? '' : fallbackSrc));
  }, [src, fallbackSrc, initials]);

  if (initials && (!imgSrc || failed)) {
    return (
      <div
        aria-label={alt}
        className={`flex select-none items-center justify-center bg-gradient-to-br from-[#2a1752] via-[#1c1138] to-[#120d1f] font-extrabold tracking-tight text-violet-200 ${className}`}
      >
        <span>{initials}</span>
      </div>
    );
  }

  return (
    <img
      src={imgSrc || fallbackSrc}
      alt={alt}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (src && /^https?:\/\//i.test(src) && !src.includes('/api/music/image?') && imgSrc === src) {
          setImgSrc(
            apiUrl(`/api/music/image?url=${encodeURIComponent(src)}${alt ? `&title=${encodeURIComponent(alt)}` : ''}`)
          );
        } else if (initials) {
          setFailed(true);
        } else if (imgSrc !== fallbackSrc) {
          setImgSrc(fallbackSrc);
        }
      }}
      className={`bg-[#1f1f24] ${className}`}
    />
  );
}
