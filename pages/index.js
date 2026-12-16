import Link from "next/link";
import groq from "groq";
import { motion } from "framer-motion";
import client from "../client";
import Container from "../components/container";
import Crosshair from "../components/Crosshair";
import { useGpuScene } from "../components/SiteShell";

const SOCIAL_LINKS = [
  { name: "X / Twitter", handle: "@mcocirio", url: "https://x.com/mcocirio" },
  { name: "GitHub", handle: "MFCo", url: "https://github.com/MFCo" },
  { name: "LinkedIn", handle: "in/mcocirio", url: "https://www.linkedin.com/in/mcocirio" },
  { name: "Email", handle: "Direct mail", url: "mailto:marianococirio@gmail.com" },
];

const EASE = [0.22, 1, 0.36, 1];

function formatShortDate(dateString) {
  if (!dateString) return "";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

export default function IndexPage({ posts = [] }) {
  const { setFocusActive } = useGpuScene();
  const featuredPosts = Array.isArray(posts)
    ? posts.filter((p) => p && p._id && p.slug && p.slug.current).slice(0, 5)
    : [];

  return (
    <Container>
      {/* HERO BAND */}
      <section className="relative flex min-h-[calc(100svh-3.5rem)] flex-col justify-between">
        {/* Soft feathered readability scrim keeping the warm horizon glow intact while sharpening hero copy */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 hidden md:block w-[68%] bg-gradient-to-r from-[#F5F0E8]/75 via-[#F5F0E8]/40 to-transparent dark:from-[#070910]/80 dark:via-[#070910]/45 dark:to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 md:hidden h-[62%] bg-gradient-to-t from-[#F5F0E8]/85 via-[#F5F0E8]/55 to-transparent dark:from-[#070910]/90 dark:via-[#070910]/60 dark:to-transparent"
        />

        <div className="relative z-10 flex flex-1 items-end md:items-center px-5 sm:px-8 pt-[38vh] pb-12 sm:pt-[42vh] md:py-24">
          <div className="grid w-full grid-cols-1 md:grid-cols-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.85, ease: EASE }}
              className="md:col-span-7 lg:col-span-6"
            >
              <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#323644] dark:text-[#D2D7E6] mb-6">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#9A4F2B] dark:bg-[#F2C8A2]"
                />
                Berlin &middot; 52.52&deg;N 13.40&deg;E
              </p>

              <h1 className="font-sans text-[clamp(3.1rem,8.5vw,5.6rem)] font-medium leading-[0.94] tracking-[-0.048em] text-[#0D0F16] dark:text-[#FFFFFF]">
                Mariano
                <br />
                <span className="font-light text-[#323644] dark:text-[#D8DDEA]">
                  Cocirio
                </span>
              </h1>

              <p className="mt-7 max-w-[42ch] text-[15.5px] sm:text-[16.5px] leading-[1.68] font-normal text-[#252836] dark:text-[#E2E6F2]">
                Product Manager &amp; Systems Engineer. Building the future of
                agents at{" "}
                <a
                  href="https://deepmind.google/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0D0F16] dark:text-[#FFFFFF] font-medium underline decoration-[#9A4F2B]/65 dark:decoration-[#F2C8A2]/70 underline-offset-4 hover:decoration-[#9A4F2B] dark:hover:decoration-[#F2C8A2] transition-colors duration-200"
                >
                  Google DeepMind
                </a>
                . Based in{" "}
                <a
                  href="https://www.google.com/maps/search/Berlin,%20Germany"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0D0F16] dark:text-[#FFFFFF] font-medium underline decoration-[#161822]/40 dark:decoration-[#DAE2FA]/45 underline-offset-4 hover:decoration-[#9A4F2B] dark:hover:decoration-[#F2C8A2] transition-colors duration-200"
                >
                  Berlin
                </a>
                , from{" "}
                <a
                  href="https://www.google.com/maps/place/Rauch,+Buenos+Aires+Province,+Argentina"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0D0F16] dark:text-[#FFFFFF] font-medium underline decoration-[#161822]/40 dark:decoration-[#DAE2FA]/45 underline-offset-4 hover:decoration-[#9A4F2B] dark:hover:decoration-[#F2C8A2] transition-colors duration-200"
                >
                  Rauch
                </a>
                .
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link
                  href="/blog"
                  className="group inline-flex items-center gap-2 rounded-full bg-[#0D0F16] dark:bg-[#FFFFFF] px-5 py-2.5 text-[13px] font-medium tracking-[-0.01em] text-[#F5F0E8] dark:text-[#070910] transition-opacity duration-200 hover:opacity-90"
                >
                  <span>Read blog</span>
                  <span
                    aria-hidden="true"
                    className="inline-block transition-transform duration-200 group-hover:translate-x-0.5"
                  >
                    &rarr;
                  </span>
                </Link>

                <a
                  href="#connect"
                  className="inline-flex items-center rounded-full border border-[#161822]/30 dark:border-[#DAE2FA]/30 bg-[#F5F0E8]/75 dark:bg-[#070910]/65 backdrop-blur-sm px-5 py-2.5 text-[13px] font-medium tracking-[-0.01em] text-[#0D0F16] dark:text-[#FFFFFF] transition-colors duration-200 hover:border-[#161822]/60 dark:hover:border-[#F2C8A2]/70"
                >
                  Get in touch
                </a>
              </div>
            </motion.div>

            {/* Open stage reserved for the interactive 3D ferrofluid & prism canvas */}
            <div className="hidden md:block md:col-span-5 lg:col-span-6" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* WRITING BAND */}
      <section
        id="writing"
        className="relative border-t border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] bg-[#F5F0E8]/[0.92] dark:bg-[#0A0D16]/[0.94] backdrop-blur-md"
      >
        <Crosshair className="absolute -top-[5px] -left-[5px]" />
        <Crosshair className="absolute -top-[5px] -right-[5px]" />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-12 sm:py-16">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#4A4F60] dark:text-[#B0B7CC]">
              01 / Writing
            </p>
            <h2 className="mt-3 font-sans text-2xl sm:text-3xl font-medium tracking-[-0.035em] text-[#0D0F16] dark:text-[#FFFFFF]">
              Selected posts
            </h2>
          </div>

          <Link
            href="/blog"
            className="group inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors duration-200"
          >
            <span>All entries</span>
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 group-hover:translate-x-0.5"
            >
              &rarr;
            </span>
          </Link>
        </div>

        <div>
          {featuredPosts.length > 0 ? (
            featuredPosts.map((post, index) => (
              <motion.div
                key={post._id}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{
                  duration: 0.55,
                  delay: Math.min(index * 0.04, 0.16),
                  ease: EASE,
                }}
              >
                <Link
                  href="/blog/[slug]"
                  as={`/blog/${post.slug.current}`}
                  onMouseEnter={() => setFocusActive(true)}
                  onMouseLeave={() => setFocusActive(false)}
                  onFocus={() => setFocusActive(true)}
                  onBlur={() => setFocusActive(false)}
                  className="group grid grid-cols-12 items-baseline gap-4 border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-6 sm:py-7 transition-colors duration-200 hover:bg-[#161822]/[0.045] dark:hover:bg-[#DAE2FA]/[0.06] focus:outline-none focus-visible:bg-[#161822]/[0.05] dark:focus-visible:bg-[#DAE2FA]/[0.07]"
                >
                  <span className="col-span-2 sm:col-span-1 font-mono text-[11px] tabular-nums tracking-[0.14em] text-[#4A4F60] dark:text-[#B0B7CC] group-hover:text-[#9A4F2B] dark:group-hover:text-[#F2C8A2] transition-colors">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <h3 className="col-span-10 sm:col-span-8 text-[17px] sm:text-[19px] font-normal tracking-[-0.02em] text-[#0D0F16] dark:text-[#FFFFFF] transition-transform duration-200 group-hover:translate-x-1">
                    {post.title}
                  </h3>

                  <div className="col-span-10 col-start-3 sm:col-span-3 sm:col-start-auto flex items-center justify-between sm:justify-end gap-4 mt-1.5 sm:mt-0">
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#4A4F60] dark:text-[#B0B7CC] whitespace-nowrap">
                      {formatShortDate(post.publishedAt)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-sm text-[#4A4F60] dark:text-[#B0B7CC] transition-all duration-200 group-hover:text-[#9A4F2B] dark:group-hover:text-[#F2C8A2] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    >
                      &#8599;
                    </span>
                  </div>
                </Link>
              </motion.div>
            ))
          ) : (
            <div className="border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-12">
              <Link
                href="/blog"
                className="text-[15px] text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors"
              >
                Browse the blog archive &rarr;
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* CONNECT BAND */}
      <section
        id="connect"
        className="relative bg-[#F5F0E8]/[0.92] dark:bg-[#0A0D16]/[0.94] backdrop-blur-md"
      >
        <div className="border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-14 sm:py-20">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#4A4F60] dark:text-[#B0B7CC]">
            02 / Connect
          </p>
          <h2 className="mt-3 max-w-[18ch] font-sans text-3xl sm:text-4xl font-medium tracking-[-0.038em] leading-[1.08] text-[#0D0F16] dark:text-[#FFFFFF]">
            Always open to a{" "}
            <span className="font-light text-[#323644] dark:text-[#D2D7E6]">
              good conversation.
            </span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {SOCIAL_LINKS.map((social, idx) => {
            const isExternal = social.url.startsWith("https://");
            return (
              <a
                key={social.name}
                href={social.url}
                target={isExternal ? "_blank" : undefined}
                rel={isExternal ? "noopener noreferrer" : undefined}
                className={`group flex flex-col justify-between gap-8 px-5 sm:px-8 py-7 transition-colors duration-200 hover:bg-[#161822]/[0.045] dark:hover:bg-[#DAE2FA]/[0.06] border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] ${
                  idx < SOCIAL_LINKS.length - 1 ? "border-b lg:border-b-0" : ""
                } ${idx % 2 === 0 ? "sm:border-r" : ""} ${
                  idx < 3 ? "lg:border-r" : ""
                } ${idx === 2 ? "sm:border-b-0" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC]">
                    {social.handle}
                  </span>
                  <span
                    aria-hidden="true"
                    className="text-sm text-[#4A4F60] dark:text-[#B0B7CC] transition-all duration-200 group-hover:text-[#9A4F2B] dark:group-hover:text-[#F2C8A2] group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  >
                    &#8599;
                  </span>
                </div>
                <span className="text-[18px] font-medium tracking-[-0.025em] text-[#0D0F16] dark:text-[#FFFFFF]">
                  {social.name}
                </span>
              </a>
            );
          })}
        </div>
      </section>
    </Container>
  );
}

export async function getStaticProps() {
  try {
    const posts = await client.fetch(groq`
      *[_type == "post" && publishedAt < now()] | order(publishedAt desc) {
        _id,
        title,
        slug,
        publishedAt
      }
    `);
    return {
      props: {
        posts: Array.isArray(posts) ? posts : [],
      },
    };
  } catch {
    console.error("Failed to fetch posts from Sanity.");
    return {
      props: {
        posts: [],
      },
    };
  }
}
