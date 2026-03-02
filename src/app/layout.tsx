import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MemorySpark",
  description:
    "Family-powered adaptive games from personal memories for mild-moderate dementia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
