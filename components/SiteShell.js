import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { useTheme } from "next-themes";
import Crosshair from "./Crosshair";
import ThemeToggle from "./ThemeToggle";
import BlackCat from "./BlackCat";
import TennisRally from "./TennisRally";

const GpuBackdrop = dynamic(() => import("./gpu/GpuBackdrop"), { ssr: false });

const GpuSceneContext = createContext({
  setFocusActive: () => {},
  triggerPulse: () => {},
});

export function useGpuScene() {
  return useContext(GpuSceneContext);
}

export default function SiteShell({ children }) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [focusActive, setFocusActive] = useState(false);
  const [externalPulse, setExternalPulse] = useState(0);
  const [catWatchingBall, setCatWatchingBall] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const triggerPulse = useCallback(() => {
    setExternalPulse((n) => n + 1);
  }, []);

  const handleRally = useCallback(() => {
    triggerPulse();
    setCatWatchingBall(true);
    setTimeout(() => setCatWatchingBall(false), 950);
  }, [triggerPulse]);

  const isHome = router.pathname === "/";
  const isBlog = router.pathname === "/blog" || router.pathname.startsWith("/blog/");
  const isReading = !isHome;
  const isLight = mounted && resolvedTheme === "light";

  return (
    <GpuSceneContext.Provider value={{ setFocusActive, triggerPulse }}>
      <div className="relative min-h-screen flex flex-col bg-[#F5F0E8] dark:bg-[#070910] text-[#0D0F16] dark:text-[#FFFFFF] transition-colors duration-500 overflow-x-clip">
        {/* Persistent full-viewport GPU shader backdrop across all routes */}
        <GpuBackdrop
          isLight={isLight}
          isReading={isReading}
          focusActive={focusActive}
          externalPulse={externalPulse}
        />

        {/* Sticky architectural header aligned to the main 1200px vertical rails */}
        <header className="sticky top-0 z-30 border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] bg-[#F5F0E8]/90 dark:bg-[#070910]/90 backdrop-blur-md transition-colors duration-500">
          <div className="relative mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between border-x border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8">
            <Crosshair className="absolute -bottom-[5px] -left-[5px]" />
            <Crosshair className="absolute -bottom-[5px] -right-[5px]" />

            <Link
              href="/"
              className="group inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#0D0F16] dark:text-[#FFFFFF] transition-opacity duration-200 hover:opacity-80"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 18 18"
                className="h-4 w-4 text-[#0D0F16] dark:text-[#FFFFFF]"
                fill="none"
              >
                <path
                  d="M9 1.75L15.75 9L9 16.25L2.25 9L9 1.75Z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
                <circle
                  cx="9"
                  cy="9"
                  r="1.4"
                  className="fill-[#9A4F2B] dark:fill-[#F2C8A2]"
                />
              </svg>
              <span>Mariano Cocirio</span>
            </Link>

            <nav aria-label="Primary" className="flex items-center gap-5 sm:gap-7">
              <Link
                href="/blog"
                className={`font-mono text-[11px] uppercase tracking-[0.16em] transition-colors duration-200 ${
                  isBlog
                    ? "text-[#0D0F16] dark:text-[#FFFFFF]"
                    : "text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF]"
                }`}
              >
                Blog
              </Link>
              <Link
                href="/#connect"
                className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors duration-200"
              >
                Contact
              </Link>
              <span
                aria-hidden="true"
                className="h-3.5 w-px bg-[#161822]/20 dark:bg-[#DAE2FA]/25"
              />
              <ThemeToggle />
            </nav>
          </div>
        </header>

        {/* Main framed page content */}
        <div className="relative z-10 flex-1 w-full">
          <div className="mx-auto w-full max-w-[1200px] border-x border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] min-h-[calc(100svh-3.5rem)]">
            {children}
          </div>
        </div>

        {/* Unified architectural footer with the perched black cat & subtle tennis rally */}
        <footer className="relative z-20 border-t border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] bg-[#F5F0E8]/90 dark:bg-[#070910]/95 backdrop-blur-md transition-colors duration-500">
          <div className="relative mx-auto flex w-full max-w-[1200px] flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-x border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-5">
            <Crosshair className="absolute -top-[5px] -left-[5px]" />
            <Crosshair className="absolute -top-[5px] -right-[5px]" />

            {/* Little black cat perched quietly on the top hairline of the footer */}
            <div className="absolute -top-[23px] right-8 sm:right-12">
              <BlackCat lookLeft={catWatchingBall} onPet={triggerPulse} />
            </div>

            <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC]">
              Mariano Fernandez Cocirio &copy; 2026
            </span>

            <TennisRally onRally={handleRally} />
          </div>
        </footer>
      </div>
    </GpuSceneContext.Provider>
  );
}
