import Head from "next/head";
import { useRouter } from "next/router";

export default function Container({ children, title, description, image, className = "" }) {
  const router = useRouter();
  const safePath = typeof router.asPath === "string" ? router.asPath.split("#")[0] : "/";
  const meta = {
    title: title || "Mariano Cocirio",
    description:
      description ||
      "Product Manager & Systems Engineer building the future of agents at Google DeepMind. Based in Berlin, from Rauch.",
    type: "website",
  };

  return (
    <>
      <Head>
        <title>{meta.title}</title>
        <meta name="robots" content="follow, index" />
        <meta content={meta.description} name="description" />
        <meta property="og:url" content={`https://mcocirio.com${safePath}`} />
        <link rel="canonical" href={`https://mcocirio.com${safePath}`} />
        <meta property="og:type" content={meta.type} />
        <meta property="og:site_name" content="Mariano Cocirio" />
        <meta property="og:description" content={meta.description} />
        <meta property="og:title" content={meta.title} />
        {image ? <meta property="og:image" content={image} /> : null}
        <meta name="twitter:site" content="@mcocirio" />
        <meta name="twitter:title" content={meta.title} />
        <meta name="twitter:description" content={meta.description} />
      </Head>
      <main className={`w-full ${className}`}>{children}</main>
    </>
  );
}
