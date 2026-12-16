import { useState } from "react";

const SCORES = ["0—0", "15—0", "30—0", "40—0", "DEUCE", "AD", "GAME"];

// Understated minimal tennis seam mark + rally counter in the footer.
// Clicking sends a subtle optic-volt bounce across to the perched cat and advances the score.
export default function TennisRally({ onRally }) {
  const [step, setStep] = useState(0);
  const [bouncing, setBouncing] = useState(false);

  const handleClick = () => {
    setStep((prev) => (prev + 1) % SCORES.length);
    setBouncing(true);
    if (typeof onRally === "function") onRally();
    setTimeout(() => setBouncing(false), 680);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Tennis rally score ${SCORES[step]}. Click to hit a point.`}
      title="Play a point"
      data-no-orbit="true"
      className="group relative inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors duration-200 focus:outline-none focus-visible:underline underline-offset-4"
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className={`h-3.5 w-3.5 transition-colors duration-300 ${
          step > 0 || bouncing
            ? "text-[#7F9409] dark:text-[#D2E72D]"
            : "text-[#4A4F60] dark:text-[#B0B7CC] group-hover:text-[#7F9409] dark:group-hover:text-[#D2E72D]"
        } ${bouncing ? "tennis-hop" : ""}`}
        fill="none"
      >
        <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.1" />
        <path
          d="M3.6 3.7 C6.2 5.7, 6.2 10.3, 3.6 12.3 M12.4 3.7 C9.8 5.7, 9.8 10.3, 12.4 12.3"
          stroke="currentColor"
          strokeWidth="0.95"
          strokeLinecap="round"
        />
      </svg>
      <span className="tabular-nums">{SCORES[step]}</span>
    </button>
  );
}
