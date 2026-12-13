import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { DatasetProvider } from "@/components/DatasetProvider";
import {
  getAssociationsData,
  getCampaignsData,
  getClustersData,
  getOverviewData,
} from "@/lib/data";
import "./globals.css";

const firaSans = Fira_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-fira-sans",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fira-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AdVisor | Clear Vision for Precise Advertising",
  description:
    "Clear vision for precise advertising: customer personas, product association graphs, and propensity-scored campaign audiences.",
  icons: {
    icon: [
      { url: "/favicon-advisor.svg?v=2", type: "image/svg+xml" },
      { url: "/favicon-advisor.png?v=2", type: "image/png", sizes: "64x64" },
    ],
    shortcut: "/favicon-advisor.png?v=2",
    apple: "/apple-icon.png?v=2",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [overview, clusters, associations, campaigns] = await Promise.all([
    getOverviewData(),
    getClustersData(),
    getAssociationsData(),
    getCampaignsData(),
  ]);

  return (
    <html lang="en" className={`${firaSans.variable} ${firaCode.variable}`}>
      <body>
        <DatasetProvider
          initialData={{ overview, clusters, associations, campaigns }}
        >
          <AppShell>{children}</AppShell>
        </DatasetProvider>
      </body>
    </html>
  );
}
