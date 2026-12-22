import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "UNIC Academy — GATE · IIT JAM · JEE · NEET coaching, Tirunelveli", template: "%s" },
  description: "UNIC Academy, Tirunelveli — since 2012. Coaching for GATE, IIT JAM, JEE, NEET and Engineering subjects, with online tests, results analysis and attendance for students.",
  openGraph: { title: "UNIC Academy", description: "CLARITY 🧠 CONFIDENCE 💪🏽 CONQUER 🏆", type: "website" },
};
export const viewport: Viewport = { themeColor: "#091545", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
