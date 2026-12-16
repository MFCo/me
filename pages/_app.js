import "../styles/globals.css";
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { Analytics } from "@vercel/analytics/react";
import { Geist, Geist_Mono } from "next/font/google";
import SiteShell from "../components/SiteShell";

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--font-geist-mono",
  display: "swap",
});

export default function App({ Component, pageProps }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <MotionConfig reducedMotion="user">
        <div
          className={`${geistSans.variable} ${geistMono.variable} font-sans`}
        >
          <SiteShell>
            <Component {...pageProps} />
          </SiteShell>
        </div>
      </MotionConfig>
      <Analytics />
    </ThemeProvider>
  );
}
