import { useId } from "react";

interface AdVisorLogoProps {
  size?: number;
  className?: string;
}

const TAG_PATH =
  "M24.8 7H39.2C40.5 7 41.8 7.5 42.7 8.5L50.5 16.3C51.5 17.2 52 18.5 52 19.8V54.5C52 56.4 50.4 58 48.5 58H15.5C13.6 58 12 56.4 12 54.5V19.8C12 18.5 12.5 17.2 13.5 16.3L21.3 8.5C22.2 7.5 23.5 7 24.8 7Z";

export function AdVisorLogo({ size = 36, className = "" }: AdVisorLogoProps) {
  const uid = useId();
  const maskId = `advisor-mask-${uid}`;
  const clipId = `advisor-clip-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="white" />
          <g transform="translate(29 36) rotate(28) scale(0.84) translate(-32 -32.5)">
            <circle cx="32" cy="15.5" r="2.6" fill="black" />
            <circle cx="32" cy="31.5" r="4.9" fill="black" />
            <path
              d="M22.5 58V49.5C22.5 44.25 26.75 40 32 40C37.25 40 41.5 44.25 41.5 49.5V58H22.5Z"
              fill="black"
            />
          </g>
        </mask>
        <clipPath id={clipId}>
          <path d={TAG_PATH} />
        </clipPath>
      </defs>

      {/* Single asymmetric tag string curving smoothly out of the crown eyelet */}
      <path
        d="M36 22C39.5 14.5 46 8 55 8.5"
        stroke="#F59E0B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="55" cy="8.5" r="2.4" fill="#F59E0B" />

      {/* Dual-facet soft-corner cobalt tag with negative-space buyer and amber ring */}
      <g mask={`url(#${maskId})`}>
        <g transform="translate(29 36) rotate(28) scale(0.84) translate(-32 -32.5)">
          <g clipPath={`url(#${clipId})`}>
            <rect x="12" y="7" width="20" height="51" fill="#1E3A8A" />
            <rect x="32" y="7" width="20" height="51" fill="#2563EB" />
            <path
              d="M12 19.5L32 7L52 19.5L32 14.5L12 19.5Z"
              fill="#60A5FA"
              fillOpacity="0.28"
            />
          </g>
          <circle cx="32" cy="31.5" r="7.7" fill="#F59E0B" />
        </g>
      </g>
    </svg>
  );
}

