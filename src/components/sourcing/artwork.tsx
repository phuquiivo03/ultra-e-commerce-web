// Local, lightweight technical artwork; all colors inherit existing store tokens.
export function SourcingArtwork() {
  return (
    <svg
      className="sourcing-art"
      viewBox="0 0 440 300"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="sourcing-grid"
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <path d="M22 0H0V22" stroke="currentColor" strokeOpacity=".12" />
        </pattern>
      </defs>
      <rect
        x="10"
        y="10"
        width="420"
        height="280"
        rx="12"
        fill="url(#sourcing-grid)"
      />
      <g transform="translate(50 36) rotate(-8 150 110)">
        <rect
          x="10"
          y="10"
          width="290"
          height="218"
          rx="14"
          fill="var(--foreground)"
          stroke="var(--secondary)"
          strokeWidth="2"
        />
        <g stroke="var(--secondary)" strokeWidth="2" opacity=".6">
          <path d="M10 56H72L97 81H120M10 102H52L90 140H120M10 186H73L104 155M300 51H249L218 82M300 107H264L236 135H212M300 192H250L217 159M87 10V39L120 72M166 10V67M230 228V197L208 175M100 228V198L133 166M166 228V178" />
        </g>
        <g fill="var(--accent)">
          {Array.from({ length: 9 }, (_, n) => (
            <g key={n}>
              <rect x={126 + n * 9} y="61" width="4" height="16" rx="1" />
              <rect x={126 + n * 9} y="163" width="4" height="16" rx="1" />
              <rect x="109" y={80 + n * 9} width="16" height="4" rx="1" />
              <rect x="203" y={80 + n * 9} width="16" height="4" rx="1" />
            </g>
          ))}
        </g>
        <rect
          x="124"
          y="76"
          width="80"
          height="88"
          rx="5"
          fill="var(--foreground)"
          stroke="var(--background)"
          strokeOpacity=".65"
        />
        <path
          d="M142 98H184M142 106H169"
          stroke="var(--background)"
          strokeOpacity=".5"
          strokeWidth="2"
        />
        <text
          x="164"
          y="132"
          textAnchor="middle"
          fill="var(--background)"
          fontSize="12"
          fontFamily="monospace"
        >
          STM32
        </text>
        <circle cx="137" cy="151" r="3" fill="var(--accent)" />
        <g fill="var(--secondary)">
          {[
            [32, 32],
            [277, 32],
            [32, 206],
            [277, 206],
            [65, 80],
            [247, 157],
          ].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="5" />
          ))}
        </g>
        <rect
          x="34"
          y="123"
          width="22"
          height="37"
          rx="3"
          stroke="var(--background)"
          strokeOpacity=".5"
        />
        <path d="M40 134H50M40 142H50" stroke="var(--accent)" strokeWidth="3" />
      </g>
      <g transform="translate(275 153) rotate(-15)">
        <path
          d="M46 46L97 100"
          stroke="var(--background)"
          strokeWidth="18"
          strokeLinecap="round"
        />
        <path
          d="M68 69L97 100"
          stroke="var(--primary)"
          strokeWidth="19"
          strokeLinecap="round"
        />
        <circle
          r="62"
          fill="var(--foreground)"
          fillOpacity=".78"
          stroke="var(--background)"
          strokeWidth="7"
        />
        <circle r="49" stroke="var(--primary)" strokeWidth="2" />
        <path
          d="M-27-9V-27H-9M27 9V27H9"
          stroke="var(--accent)"
          strokeWidth="3"
        />
        <path
          d="M-12 0H12M0-12V12"
          stroke="var(--background)"
          strokeWidth="2"
        />
      </g>
      <path d="M44 268H154" stroke="var(--secondary)" strokeWidth="2" />
      <text
        x="44"
        y="285"
        fill="currentColor"
        fontSize="9"
        letterSpacing="2"
        fontFamily="monospace"
      >
        TÌM ĐÚNG LINH KIỆN.
      </text>
    </svg>
  );
}
