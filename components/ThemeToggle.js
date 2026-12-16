import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

export default function ThemeToggle() {
  const [mounted, setMounted] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <span
        aria-hidden="true"
        className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] opacity-0 select-none"
      >
        <span className="h-2 w-2 rounded-full border border-current" />
        Dusk
      </span>
    );
  }

  const isLight = resolvedTheme === "light";
  const nextTheme = isLight ? "dark" : "light";
  // Shows the atmosphere you are switching into: Dawn (light) / Dusk (dark)
  const label = isLight ? "Dusk" : "Dawn";

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      aria-label={`Switch to ${label.toLowerCase()} theme`}
      title={`Switch to ${label}`}
      className="group inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors duration-200 focus:outline-none focus-visible:underline underline-offset-4"
    >
      <span
        aria-hidden="true"
        className={`relative block h-2.5 w-2.5 rounded-full border transition-all duration-300 ${
          isLight
            ? "border-[#0D0F16] bg-[#0D0F16] group-hover:scale-90"
            : "border-[#F2C8A2]/85 bg-transparent group-hover:border-[#F2C8A2] group-hover:bg-[#F2C8A2]"
        }`}
      />
      <span>{label}</span>
    </button>
  );
}
