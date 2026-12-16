import Link from "next/link";
import groq from "groq";
import client from "../../client";
import Container from "../../components/container";
import Crosshair from "../../components/Crosshair";

function formatFullDate(dateString) {
  if (!dateString) return "";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function BlogIndexPage({ posts = [] }) {
  const validPosts = Array.isArray(posts)
    ? posts.filter((post) => post && post._id && post.slug && post.slug.current)
    : [];

  return (
    <Container
      title="Blog — Mariano Cocirio"
      description="Insights on Product Management, Engineering, and Life."
    >
      <section className="relative bg-[#F5F0E8]/[0.94] dark:bg-[#0A0D16]/[0.95] backdrop-blur-md">
        {/* Header band */}
        <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-14 sm:py-20">
          <Crosshair className="absolute -bottom-[5px] -left-[5px]" />
          <Crosshair className="absolute -bottom-[5px] -right-[5px]" />

          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#4A4F60] dark:text-[#B0B7CC]">
              01 / Archive
            </p>
            <h1 className="mt-3 font-sans text-4xl sm:text-5xl font-medium tracking-[-0.04em] text-[#0D0F16] dark:text-[#FFFFFF]">
              Writing
            </h1>
            <p className="mt-4 max-w-[46ch] text-[15.5px] leading-[1.65] text-[#323644] dark:text-[#D2D7E6]">
              Insights on Product Management, Engineering, and Life.
            </p>
          </div>

          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC] tabular-nums">
            {validPosts.length} {validPosts.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        {/* Hairline 1px architectural grid */}
        {validPosts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 bg-[#161822]/[0.14] dark:bg-[#DAE2FA]/[0.16] gap-px">
            {validPosts.map(({ _id, title = "", slug, publishedAt = "" }, index) => (
              <Link
                key={_id}
                href="/blog/[slug]"
                as={`/blog/${slug.current}`}
                className="group flex flex-col justify-between min-h-[176px] bg-[#F5F0E8] dark:bg-[#0A0D16] px-5 sm:px-8 py-7 sm:py-8 transition-colors duration-200 hover:bg-[#EBE2D4] dark:hover:bg-[#131A2C] focus:outline-none focus-visible:bg-[#EBE2D4] dark:focus-visible:bg-[#131A2C]"
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono text-[10.5px] tabular-nums tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC] group-hover:text-[#9A4F2B] dark:group-hover:text-[#F2C8A2] transition-colors">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#4A4F60] dark:text-[#B0B7CC]">
                      {formatFullDate(publishedAt)}
                    </span>
                  </div>

                  <h2 className="mt-5 text-[20px] sm:text-[22px] font-medium leading-[1.28] tracking-[-0.025em] text-[#0D0F16] dark:text-[#FFFFFF]">
                    {title}
                  </h2>
                </div>

                <div className="mt-8 flex items-center justify-end">
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC] group-hover:text-[#9A4F2B] dark:group-hover:text-[#F2C8A2] transition-colors"
                  >
                    <span>Read</span>
                    <span className="inline-block transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      &#8599;
                    </span>
                  </span>
                </div>
              </Link>
            ))}
            {/* Keep the 1px hairline grid balanced when post count is odd */}
            {validPosts.length % 2 === 1 && (
              <div
                aria-hidden="true"
                className="hidden md:block bg-[#F5F0E8] dark:bg-[#0A0D16]"
              />
            )}
          </div>
        ) : (
          <div className="px-5 sm:px-8 py-20 text-center">
            <p className="font-mono text-[12px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC]">
              No published entries yet.
            </p>
          </div>
        )}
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
    console.error("Failed to fetch blog posts from Sanity.");
    return {
      props: {
        posts: [],
      },
    };
  }
}
