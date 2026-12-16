'use client';

import Image from 'next/image';

interface GameCoverImageProps {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}

export function GameCoverImage({
  src,
  alt,
  sizes,
  priority = false,
  className = 'object-cover',
}: GameCoverImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={src.endsWith('.svg')}
      className={className}
    />
  );
}
