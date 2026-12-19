import { BASE_SITE_TITLE } from "@/constants";
import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: BASE_SITE_TITLE,
  description: BASE_SITE_TITLE,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-black text-white">{children}</body>
    </html>
  );
}
