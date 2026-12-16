// Crisp 9x9 registration crosshair (+) placed at architectural grid intersections.
export default function Crosshair({ className = "" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 9 9"
      className={`pointer-events-none h-[9px] w-[9px] text-[#161822]/40 dark:text-[#DAE2FA]/45 ${className}`}
      fill="none"
    >
      <path d="M4.5 0V9M0 4.5H9" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}
