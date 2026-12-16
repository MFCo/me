import Link from "next/link";
import Container from "../components/container";

export default function Custom404() {
  return (
    <Container title="404 — Mariano Cocirio">
      <section className="flex min-h-[calc(100svh-8rem)] flex-col items-start justify-center px-5 sm:px-8 py-24">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#4A4F60] dark:text-[#B0B7CC]">
          404 / Out of bounds
        </p>
        <h1 className="mt-4 font-sans text-4xl sm:text-6xl font-medium tracking-[-0.045em] leading-[1.02] text-[#0D0F16] dark:text-[#FFFFFF]">
          Page not{" "}
          <span className="font-light text-[#323644] dark:text-[#D2D7E6]">
            found.
          </span>
        </h1>
        <p className="mt-5 max-w-[40ch] text-[15.5px] leading-[1.68] text-[#252836] dark:text-[#E2E6F2]">
          That shot landed just past the baseline. The page may have moved or no
          longer exists.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-[#0D0F16] dark:bg-[#FFFFFF] px-5 py-2.5 text-[13px] font-medium text-[#F5F0E8] dark:text-[#070910] transition-opacity hover:opacity-90"
          >
            <span>Return home</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
          <Link
            href="/blog"
            className="inline-flex items-center rounded-full border border-[#161822]/30 dark:border-[#DAE2FA]/30 px-5 py-2.5 text-[13px] font-medium text-[#0D0F16] dark:text-[#FFFFFF] transition-colors hover:border-[#161822]/60 dark:hover:border-[#F2C8A2]/70"
          >
            Visit blog
          </Link>
        </div>
      </section>
    </Container>
  );
}
