import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "濠校匯",
  description:
    "濠校匯是面向 CityU 圈子的答题准入社区，提供留言墙、个人主页和社区治理能力。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  openGraph: {
    title: "濠校匯",
    description:
      "答题准入、公开留言墙、个人主页和社区治理能力正在从零部署。",
    siteName: "濠校匯",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hans">
      <body>{children}</body>
    </html>
  );
}
