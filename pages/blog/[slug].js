import Link from "next/link";
import groq from "groq";
import imageUrlBuilder from "@sanity/image-url";
import { PortableText } from "@portabletext/react";
import { CodeBlock, vs2015 } from "react-code-blocks";
import client from "../../client";
import Container from "../../components/container";
import Crosshair from "../../components/Crosshair";

function urlFor(source) {
  return imageUrlBuilder(client).image(source);
}

// Guard CMS link URLs against javascript:/data: protocols
function getSafeHref(rawHref) {
  if (typeof rawHref !== "string") return "#";
  const trimmed = rawHref.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.toString();
    }
  } catch {
    return "#";
  }
  return "#";
}

function formatFullDate(dateString) {
  if (!dateString) return "";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

const ptComponents = {
  marks: {
    link: ({ value, children }) => {
      const href = getSafeHref(value?.href);
      const isExternal = href.startsWith("http://") || href.startsWith("https://");
      return (
        <a
          className="text-[#0D0F16] dark:text-[#FFFFFF] underline decoration-[#9A4F2B]/65 dark:decoration-[#F2C8A2]/70 underline-offset-4 hover:decoration-[#9A4F2B] dark:hover:decoration-[#F2C8A2] transition-colors duration-200 font-medium"
          href={href}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noindex nofollow noopener noreferrer" : undefined}
        >
          {children}
        </a>
      );
    },
    em: ({ children }) => (
      <em className="italic text-[#181B26] dark:text-[#F0F2FA]">{children}</em>
    ),
    strong: ({ children }) => (
      <strong className="font-semibold text-[#0D0F16] dark:text-[#FFFFFF]">
        {children}
      </strong>
    ),
    code: ({ children }) => (
      <code className="font-mono text-[0.875em] rounded border border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.18] bg-[#161822]/[0.05] dark:bg-[#DAE2FA]/[0.08] px-1.5 py-0.5 text-[#0D0F16] dark:text-[#FFFFFF]">
        {children}
      </code>
    ),
  },
  block: {
    h2: ({ children }) => (
      <h2 className="font-sans text-2xl sm:text-[1.75rem] font-medium tracking-[-0.03em] leading-[1.2] mt-14 mb-5 text-[#0D0F16] dark:text-[#FFFFFF] pt-8 border-t border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16]">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3 className="font-sans text-xl sm:text-2xl font-medium tracking-[-0.025em] leading-[1.25] mt-10 mb-4 text-[#0D0F16] dark:text-[#FFFFFF]">
        {children}
      </h3>
    ),
    normal: ({ children }) => (
      <p className="font-sans text-[16.5px] sm:text-[17px] leading-[1.8] mb-6 text-[#252836] dark:text-[#E2E6F2] font-normal">
        {children}
      </p>
    ),
    blockquote: ({ children }) => (
      <blockquote className="my-9 border-l-2 border-[#9A4F2B]/70 dark:border-[#F2C8A2]/70 bg-[#161822]/[0.04] dark:bg-[#DAE2FA]/[0.05] pl-6 pr-5 py-5 italic text-[17px] leading-[1.75] text-[#181B26] dark:text-[#F0F2FA]">
        {children}
      </blockquote>
    ),
  },
  list: {
    bullet: ({ children }) => (
      <ul className="list-disc list-outside ml-6 mb-6 space-y-2 text-[16.5px] leading-[1.78] text-[#252836] dark:text-[#E2E6F2] marker:text-[#9A4F2B]/75 dark:marker:text-[#F2C8A2]/75">
        {children}
      </ul>
    ),
    number: ({ children }) => (
      <ol className="list-decimal list-outside ml-6 mb-6 space-y-2 text-[16.5px] leading-[1.78] text-[#252836] dark:text-[#E2E6F2] marker:text-[#4A4F60] dark:marker:text-[#B0B7CC] marker:font-mono marker:text-sm">
        {children}
      </ol>
    ),
  },
  types: {
    image: ({ value }) => {
      if (!value?.asset?._ref) {
        return null;
      }
      return (
        <figure className="my-10">
          <div className="overflow-hidden border border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.18] bg-[#161822]/[0.02] dark:bg-[#DAE2FA]/[0.02]">
            <img
              className="w-full h-auto block"
              alt={value.alt || ""}
              loading="lazy"
              src={urlFor(value).url()}
            />
          </div>
          {value.caption && (
            <figcaption className="mt-3 text-center font-mono text-[11px] tracking-[0.04em] text-[#4A4F60] dark:text-[#B0B7CC]">
              {value.caption}
            </figcaption>
          )}
        </figure>
      );
    },
    code: ({ value }) => {
      return (
        <div className="my-8 overflow-hidden border border-[#161822]/[0.16] dark:border-[#DAE2FA]/[0.18] bg-[#0B0F1A]">
          <div className="flex items-center justify-between border-b border-[#DAE2FA]/[0.14] px-4 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#B0B7CC]">
              {value.language || "code"}
            </span>
          </div>
          <div className="font-mono text-[13px] overflow-x-auto">
            <CodeBlock
              text={value.code}
              language={value.language}
              showLineNumbers
              theme={vs2015}
              customStyle={{
                margin: 0,
                padding: "1.25rem",
                borderRadius: 0,
                backgroundColor: "#0B0F1A",
                fontFamily: "var(--font-geist-mono), monospace",
                lineHeight: "1.65",
              }}
            />
          </div>
        </div>
      );
    },
  },
};

const Post = ({ post }) => {
  if (!post) {
    return (
      <Container>
        <div className="flex justify-center items-center min-h-[60vh] bg-[#F5F0E8]/85 dark:bg-[#0A0D16]/85">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#646878] dark:text-[#8890A8]">
            Loading&hellip;
          </p>
        </div>
      </Container>
    );
  }

  const { title = "Missing title", body = [], mainImage, publishedAt } = post;
  const formattedDate = formatFullDate(publishedAt);

  return (
    <Container
      title={`${title} — Mariano Cocirio`}
      image={mainImage && urlFor(mainImage).url()}
    >
      <div className="bg-[#F9F5EE]/95 dark:bg-[#0A0D16]/[0.96] backdrop-blur-md">
        {/* Top breadcrumb bar */}
        <div className="relative flex items-center justify-between border-b border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] px-5 sm:px-8 py-4">
          <Crosshair className="absolute -bottom-[5px] -left-[5px]" />
          <Crosshair className="absolute -bottom-[5px] -right-[5px]" />

          <Link
            href="/blog"
            className="group inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors"
          >
            <span
              aria-hidden="true"
              className="inline-block transition-transform duration-200 group-hover:-translate-x-0.5"
            >
              &larr;
            </span>
            <span>All writing</span>
          </Link>

          {formattedDate && (
            <time
              dateTime={publishedAt}
              className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#4A4F60] dark:text-[#B0B7CC]"
            >
              {formattedDate}
            </time>
          )}
        </div>

        <article className="mx-auto max-w-[740px] px-5 sm:px-8 pt-14 pb-20 sm:pt-20 sm:pb-28">
          <header className="mb-12">
            <h1 className="font-sans text-3xl sm:text-5xl font-medium tracking-[-0.04em] leading-[1.08] text-[#0D0F16] dark:text-[#FFFFFF]">
              {title}
            </h1>

            {mainImage && (
              <div className="mt-10 overflow-hidden border border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.18] bg-[#161822]/[0.02] dark:bg-[#DAE2FA]/[0.02]">
                <img
                  className="w-full h-auto aspect-video object-cover block"
                  src={urlFor(mainImage).url()}
                  alt={title}
                />
              </div>
            )}
          </header>

          <div className="max-w-none">
            <PortableText value={body} components={ptComponents} />
          </div>

          <div className="mt-16 border-t border-[#161822]/[0.14] dark:border-[#DAE2FA]/[0.16] pt-8 flex items-center justify-between">
            <Link
              href="/blog"
              className="group inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#323644] dark:text-[#D2D7E6] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors"
            >
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover:-translate-x-0.5"
              >
                &larr;
              </span>
              <span>Back to writing</span>
            </Link>
            <Link
              href="/"
              className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#4A4F60] dark:text-[#B0B7CC] hover:text-[#0D0F16] dark:hover:text-[#FFFFFF] transition-colors"
            >
              Home
            </Link>
          </div>
        </article>
      </div>
    </Container>
  );
};

const query = groq`*[_type == "post" && slug.current == $slug][0]{
  title,
  body,
  mainImage,
  publishedAt,
}`;

export async function getStaticPaths() {
  const paths = await client.fetch(
    `*[_type == "post" && defined(slug.current)][].slug.current`
  );
  return {
    paths: paths.map((slug) => ({ params: { slug } })),
    fallback: true,
  };
}

export async function getStaticProps(context) {
  const { slug = "" } = context.params;
  const post = await client.fetch(query, { slug });

  if (!post) {
    return {
      notFound: true,
    };
  }

  return {
    props: {
      post,
    },
  };
}

export default Post;
