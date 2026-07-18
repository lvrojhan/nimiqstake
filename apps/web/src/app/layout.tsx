import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NimiqStake - Stake NIM, Earn Rewards",
  description: "Stake your NIM tokens and earn 2.5% APY rewards on the Nimiq blockchain.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="min-h-screen relative overflow-hidden">
          {/* Background gradients */}
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-[500px] -left-[300px] w-[900px] h-[900px] rounded-full opacity-[0.03]" style={{ background: "radial-gradient(circle, #6366f1 0%, transparent 70%)" }} />
            <div className="absolute -bottom-[400px] -right-[200px] w-[800px] h-[800px] rounded-full opacity-[0.02]" style={{ background: "radial-gradient(circle, #10b981 0%, transparent 70%)" }} />
          </div>
          <div className="relative z-10">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
