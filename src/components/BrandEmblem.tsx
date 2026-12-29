export function BrandEmblem({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="60" height="60" rx="2" stroke="#E2BF78" strokeWidth="1.5" strokeOpacity="0.65" />
      {/* Diamond above crown */}
      <polygon points="32,7 36,13 32,17 28,13" fill="#E2BF78" />
      {/* Refined Crown */}
      <path d="M18 24L24 16L32 21L40 16L46 24H18Z" stroke="#E2BF78" strokeWidth="1.8" strokeLinejoin="round" />
      {/* EG Monogram */}
      <text
        x="32"
        y="47"
        textAnchor="middle"
        fill="#E2BF78"
        fontFamily="Georgia, serif"
        fontSize="23"
        fontWeight="700"
        letterSpacing="1"
      >
        EG
      </text>
    </svg>
  );
}
