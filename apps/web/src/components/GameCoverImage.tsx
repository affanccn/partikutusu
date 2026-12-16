'use client';

import Image from 'next/image';

interface GameCoverImageProps {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  loading?: 'lazy' | 'eager';
  className?: string;
}

export function GameCoverImage({
  src,
  alt,
  sizes,
  priority = false,
  loading,
  className = 'object-cover',
}: GameCoverImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      loading={!priority ? loading : undefined}
      decoding="async"
      unoptimized={src.endsWith('.svg')}
      className={className}
    />
  );
}
