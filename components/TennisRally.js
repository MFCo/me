import { useEffect, useRef, useState } from "react";

const POINTS = ["0", "15", "30", "40"];

function nextScore(left, right, winner, side) {
  // Starting a fresh point right after a game ends begins the new game immediately
  let l = winner ? 0 : left;
  let r = winner ? 0 : right;

  if (side === "left") {
    if (l >= 3 && r === 4) {
      // Opponent had advantage -> back to deuce
      return { left: 3, right: 3, winner: null };
    }
    l += 1;
    if (l >= 4 && l - r >= 2) {
      return { left: l, right: r, winner: "left" };
    }
    return { left: l, right: r, winner: null };
  }

  if (r >= 3 && l === 4) {
    // Opponent had advantage -> back to deuce
    return { left: 3, right: 3, winner: null };
  }
  r += 1;
  if (r >= 4 && r - l >= 2) {
    return { left: l, right: r, winner: "right" };
  }
  return { left: l, right: r, winner: null };
}

// Understated two-sided tennis game scoreboard in the footer.
// Click the left or right score to award a point (real 0/15/30/40/Deuce/Ad/Game rules);
// click the center ball to reset back to 0—0.
export default function TennisRally({ onRally }) {
  const [score, setScore] = useState({ left: 0, right: 0, winner: null });
  const [bouncing, setBouncing] = useState(false);
  const bounceTimerRef = useRef(null);
  const resetTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const triggerBounce = () => {
    setBouncing(false);
    requestAnimationFrame(() => setBouncing(true));
    if (bounceTimerRef.current) clearTimeout(bounceTimerRef.current);
    bounceTimerRef.current = setTimeout(() => setBouncing(false), 680);
  };

  const handlePoint = (side) => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    const updated = nextScore(score.left, score.right, score.winner, side);
    setScore(updated);
    triggerBounce();
    if (typeof onRally === "function") onRally(side);

    if (updated.winner) {
      resetTimerRef.current = setTimeout(() => {
        setScore({ left: 0, right: 0, winner: null });
        resetTimerRef.current = null;
      }, 1700);
    }
  };

  const handleReset = () => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setScore({ left: 0, right: 0, winner: null });
    triggerBounce();
    if (typeof onRally === "function") onRally("reset");
  };

  const { left, right, winner } = score;
  const isDeuce = !winner && left === 3 && right === 3;
  const isActive = left > 0 || right > 0 || Boolean(winner) || bouncing;

  let leftLabel = POINTS[Math.min(left, 3)];
  let rightLabel = POINTS[Math.min(right, 3)];
  if (winner === "left") {
    leftLabel = "GAME";
    rightLabel = "\u00b7";
  } else if (winner === "right") {
    leftLabel = "\u00b7";
    rightLabel = "GAME";
  } else if (left === 4 && right === 3) {
    leftLabel = "AD";
    rightLabel = "40";
  } else if (right === 4 && left === 3) {
    leftLabel = "40";
    rightLabel = "AD";
  }

  const leftHighlight = winner === "left" || (left === 4 && right === 3);
  const rightHighlight = winner === "right" || (right === 4 && left === 3);

  return (
    <div
      role="group"
      aria-label="Tennis game score"
      data-no-orbit="true"
      className="relative inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC] select-none"
    >
      <span
        aria-live="polite"
        className={`pointer-events-none absolute left-full ml-2.5 sm:left-auto sm:ml-0 sm:right-full sm:mr-2.5 whitespace-nowrap font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#7F9409] dark:text-[#D2E72D] transition-opacity duration-200 ${
          isDeuce ? "opacity-100" : "opacity-0"
        }`}
      >
        Deuce
      </span>

      <button
        type="button"
        onClick={() => handlePoint("left")}
        aria-label={`Left side ${isDeuce ? "deuce" : leftLabel}. Click to add a point.`}
        title="Point left"
        className={`w-10 shrink-0 whitespace-nowrap py-0.5 pr-1 text-right tabular-nums transition-colors duration-200 hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] focus:outline-none focus-visible:underline underline-offset-4 ${
          leftHighlight
            ? "text-[#7F9409] dark:text-[#D2E72D]"
            : "text-[#4A4F60] dark:text-[#B0B7CC]"
        }`}
      >
        {leftLabel}
      </button>

      <button
        type="button"
        onClick={handleReset}
        aria-label="Reset tennis score to love all"
        title={left > 0 || right > 0 ? "Reset score" : "Serve"}
        className="group inline-flex shrink-0 items-center justify-center p-0.5 focus:outline-none"
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className={`h-3.5 w-3.5 transition-colors duration-300 ${
            isActive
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
      </button>

      <button
        type="button"
        onClick={() => handlePoint("right")}
        aria-label={`Right side ${isDeuce ? "deuce" : rightLabel}. Click to add a point.`}
        title="Point right"
        className={`w-10 shrink-0 whitespace-nowrap py-0.5 pl-1 text-left tabular-nums transition-colors duration-200 hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] focus:outline-none focus-visible:underline underline-offset-4 ${
          rightHighlight
            ? "text-[#7F9409] dark:text-[#D2E72D]"
            : "text-[#4A4F60] dark:text-[#B0B7CC]"
        }`}
      >
        {rightLabel}
      </button>
    </div>
  );
}
