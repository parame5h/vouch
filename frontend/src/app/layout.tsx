import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Lockstep - Freelance Escrow",
  description:
    "ERC-20 freelance escrow with arbiter opt-in, delivery deadlines, and timed auto-release on Base Sepolia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-[#0E0E0D] font-sans text-[#EFECE6] antialiased selection:bg-[#E8DFCE] selection:text-[#0E0E0D]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
