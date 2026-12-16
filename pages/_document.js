import { Html, Head, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head>
        <link rel="icon" type="image/svg+xml" href="/icon.svg" />
      </Head>
      <body className="bg-[#F5F0E8] dark:bg-[#070910] text-[#0D0F16] dark:text-[#FFFFFF] min-h-screen antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
