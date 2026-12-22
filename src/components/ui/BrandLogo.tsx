import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  compact?: boolean;
  onClick?: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  compact = false,
  onClick,
}) => {
  const iconDim = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textClass = size === 'sm' ? 'text-base' : 'text-lg';

  const content = (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        className={`${iconDim} relative flex items-center justify-center rounded-lg bg-[#B6F23A]/12 border border-[#B6F23A]/30`}
      >
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-4/5 h-4/5"
          aria-hidden="true"
        >
          <path
            d="M4 20.5L11.2 7.5L15.4 15.2L19.1 10.2L24 20.5"
            stroke="#B6F23A"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 20.5H19.5"
            stroke="#F5F7F2"
            strokeOpacity="0.88"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {!compact && (
        <span
          className={`${textClass} font-bold tracking-tight text-[#F5F7F2]`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          FITMIND <span className="text-[#B6F23A] italic">AI</span>
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B6F23A] rounded-lg"
      >
        {content}
      </button>
    );
  }

  return content;
};
