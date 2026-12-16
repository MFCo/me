import { useEffect, useRef, useState } from "react";

// Minimalist seated black cat perched quietly on the footer hairline.
// Eyes subtly track the cursor (or an active tennis rally), blink periodically,
// and squint happily with a quiet "purr" on click.
export default function BlackCat({ lookLeft = false, onPet }) {
  const ref = useRef(null);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);
  const [purring, setPurring] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !ref.current) return undefined;

    let rafId = 0;
    let listening = false;

    const onMove = (e) => {
      if (rafId) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (!ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.48;
        const cy = rect.top + rect.height * 0.42;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const mag = Math.min(1.05, dist / 220);
        const nx = (dx / dist) * mag;
        const ny = (dy / dist) * mag * 0.65;
        setPupil((prev) =>
          Math.abs(prev.x - nx) < 0.05 && Math.abs(prev.y - ny) < 0.05
            ? prev
            : { x: nx, y: ny }
        );
      });
    };

    const setListening = (active) => {
      if (active === listening) return;
      listening = active;
      if (active) {
        window.addEventListener("pointermove", onMove, { passive: true });
      } else {
        window.removeEventListener("pointermove", onMove);
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }
    };

    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          setListening(Boolean(entries[0] && entries[0].isIntersecting));
        },
        { rootMargin: "120px" }
      );
      observer.observe(ref.current);
      return () => {
        observer.disconnect();
        setListening(false);
      };
    }

    setListening(true);
    return () => setListening(false);
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return undefined;

    let timeoutA;
    let timeoutB;
    const schedule = (delay) => {
      timeoutA = setTimeout(() => {
        setBlinking(true);
        timeoutB = setTimeout(() => {
          setBlinking(false);
          schedule(5200);
        }, 140);
      }, delay);
    };
    schedule(3600);
    return () => {
      clearTimeout(timeoutA);
      clearTimeout(timeoutB);
    };
  }, []);

  const handleClick = () => {
    setPurring(true);
    if (typeof onPet === "function") onPet();
    setTimeout(() => setPurring(false), 1450);
  };

  const ex = lookLeft ? -1.15 : pupil.x;
  const ey = lookLeft ? 0.35 : pupil.y;

  return (
    <button
      ref={ref}
      type="button"
      onClick={handleClick}
      aria-label="A tiny black cat resting on the footer line. Click to pet."
      className="group relative inline-flex items-end focus:outline-none cursor-pointer"
      data-no-orbit="true"
    >
      <span
        aria-live="polite"
        className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 font-mono text-[9px] uppercase tracking-[0.2em] text-[#323644] dark:text-[#D2D7E6] transition-all duration-300 ${
          purring ? "opacity-100 -translate-y-0.5" : "opacity-0 translate-y-1"
        }`}
      >
        purr
      </span>

      <svg
        viewBox="0 0 38 28"
        className="h-[24px] w-[32px] overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        {/* Softly swaying curved tail */}
        <path
          d="M24.5 24.5 C31.5 24.5, 34 19, 31.5 14.5 C30 11.8, 32 9.5, 34 10"
          className="cat-tail stroke-[#09090B] dark:stroke-[#111113]"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M24.5 24.5 C31.5 24.5, 34 19, 31.5 14.5 C30 11.8, 32 9.5, 34 10"
          className="cat-tail stroke-transparent dark:stroke-white/25"
          strokeWidth="0.7"
          strokeLinecap="round"
        />

        {/* Seated silhouette body + pointed ears */}
        <path
          d="M8.5 26 C7.5 21, 9 15.5, 11 13.5 L10 6.5 L14.5 10 C16 9.5, 18.5 9.5, 20 10 L24.5 6.5 L23.5 13.5 C25.5 15.5, 26.5 21, 25.5 26 Z"
          className="fill-[#0D0F16] dark:fill-[#070910] stroke-transparent dark:stroke-[#DAE2FA]/50 dark:group-hover:stroke-[#DAE2FA]/75 transition-colors duration-300"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />

        {/* Eyes */}
        {purring ? (
          <>
            <path
              d="M12.6 15.2 Q14.3 13.4 16 15.2"
              className="stroke-[#D2E72D] dark:stroke-[#E5D399]"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <path
              d="M18.6 15.2 Q20.3 13.4 22 15.2"
              className="stroke-[#D2E72D] dark:stroke-[#E5D399]"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </>
        ) : blinking ? (
          <>
            <line
              x1="12.8"
              y1="14.9"
              x2="15.8"
              y2="14.9"
              className="stroke-[#D2E72D] dark:stroke-[#E5D399]"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            <line
              x1="18.8"
              y1="14.9"
              x2="21.8"
              y2="14.9"
              className="stroke-[#D2E72D] dark:stroke-[#E5D399]"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <circle
              cx={14.3 + ex}
              cy={14.8 + ey}
              r="1.25"
              className="fill-[#B7CC18] dark:fill-[#E8D59B]"
            />
            <circle
              cx={20.3 + ex}
              cy={14.8 + ey}
              r="1.25"
              className="fill-[#B7CC18] dark:fill-[#E8D59B]"
            />
          </>
        )}
      </svg>
    </button>
  );
}
