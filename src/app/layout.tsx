import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "DocuVerify AI — Contract & Procurement Orchestrator",
  description:
    "Autonomous 4-Way Procurement Matching, AI Contract Redlining, and Industry 5.0 HITL Cockpit.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-screen bg-[#F5F3EF] font-sans text-[#1C1917] antialiased">
        {children}
      </body>
    </html>
  );
}
