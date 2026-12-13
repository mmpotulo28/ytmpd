import type { Metadata } from "next"
import "./globals.css"
import { AppProviders } from "@/components/providers"
import { AppShell } from "@/components/layout/app-shell"

export const metadata: Metadata = {
  title: { default: "WaveVault", template: "%s · WaveVault" },
  description: "Your private, local music library.",
}

export const runtime = "nodejs"

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className="antialiased">
      <body>
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  )
}
