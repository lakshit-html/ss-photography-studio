'use client';

import React from 'react';

interface VowLensLogoProps {
  variant?: 'full' | 'icon';
  theme?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  className?: string;
}

export default function VowLensLogo({
  variant = 'full',
  theme = 'dark',
  size = 'md',
  subtitle = 'Every moment. Every guest. Found.',
  className = '',
}: VowLensLogoProps) {
  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 48 : 40;
  const isDark = theme === 'dark';

  const iconSvg = (
    <svg
      width={iconSize}
      height={iconSize}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        width="128"
        height="128"
        rx="28"
        fill={isDark ? '#181C26' : '#F5F1E8'}
      />
      <rect
        x="3"
        y="3"
        width="122"
        height="122"
        rx="25"
        stroke={isDark ? '#C9A96E' : '#10131C'}
        strokeOpacity={isDark ? 0.35 : 0.14}
        strokeWidth="2"
      />
      <circle
        cx="56"
        cy="64"
        r="30"
        stroke={isDark ? '#C9A96E' : '#9E7B42'}
        strokeWidth="5"
      />
      <circle
        cx="78"
        cy="64"
        r="22"
        stroke={isDark ? '#F5F1E8' : '#10131C'}
        strokeWidth="4"
      />
      <path
        d="M39 50C43.5 43.5 50.5 40 58 40.5"
        stroke="#B98591"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle
        cx="56"
        cy="64"
        r="9"
        fill={isDark ? '#10131C' : '#F5F1E8'}
        stroke={isDark ? '#C9A96E' : '#9E7B42'}
        strokeWidth="2.5"
      />
      <circle cx="56" cy="64" r="3.5" fill={isDark ? '#C9A96E' : '#9E7B42'} />
      <path
        d="M90 44L93 39L96 44L93 47L90 44Z"
        fill={isDark ? '#C9A96E' : '#9E7B42'}
      />
    </svg>
  );

  if (variant === 'icon') {
    return <span className={`inline-flex items-center ${className}`}>{iconSvg}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      {iconSvg}
      <span className="flex flex-col leading-none">
        <span
          className={`font-serif font-bold tracking-[0.16em] ${
            size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg'
          } ${isDark ? 'text-[#F5F1E8]' : 'text-[#10131C]'}`}
        >
          VowLens
        </span>
        {subtitle && (
          <span
            className={`text-[10px] font-sans tracking-[0.06em] mt-1 ${
              isDark ? 'text-[#C9A96E]' : 'text-[#7C5E2C]'
            }`}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
