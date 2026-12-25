import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { person } from "@/data/site";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font" });
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const title = `${person.name}, ${person.role.toLowerCase()}`;

export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title,
  description: person.intro,
  openGraph: { title, description: person.intro, type: "website" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#0d1013" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
