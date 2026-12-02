import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export function SafeImage({ src, alt, className = 'w-full h-full object-cover' }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-rose-50 via-stone-50 to-amber-50 dark:from-neutral-900 dark:via-neutral-900 dark:to-rose-950/30 p-4 text-center">
        <Sparkles className="w-7 h-7 text-rose-400 dark:text-rose-300 mb-2 opacity-75" />
        <span className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 max-w-[160px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
