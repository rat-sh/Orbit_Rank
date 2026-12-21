import React from 'react';

type AvatarProps = {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
};

const sizeClasses = { sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-xs', lg: 'h-14 w-14 text-base' };

/** Avatar with a deterministic initials fallback when no profile image is available. */
export function Avatar({ name, src, size = 'md', className = '' }: AvatarProps) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';

  return (
    <span
      className={`ui-avatar ${sizeClasses[size]} ${className}`}
      role="img"
      aria-label={name}
      style={src ? { backgroundImage: `url("${src.replaceAll('"', '%22')}")`, backgroundPosition: 'center', backgroundSize: 'cover' } : undefined}
    >
      {!src && initials}
    </span>
  );
}
