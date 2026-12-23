import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";

export const metadata: Metadata = {
  title: "Social Ops Command Center",
  description:
    "Self-hosted multi-platform social media automation, moderation, and security command center.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="dark"
    >
      <body className="min-h-screen bg-obsidian font-sans text-primary antialiased cyber-grid-bg">
        <div className="min-h-screen cyber-scanlines">
          <ToastProvider>{children}</ToastProvider>
        </div>
      </body>
    </html>
  );
}
