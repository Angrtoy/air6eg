import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SoftBank Air6 5G CPE Pro · 智能管理控制台",
  description:
    "SoftBank Air6 (MediaTek T830 / MT6990 / RG620T-CN) 5G SA 载波聚合、Wi-Fi 7 MLO 与智能分流管理平台",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="theme-light bg-[#F4F6F9] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
