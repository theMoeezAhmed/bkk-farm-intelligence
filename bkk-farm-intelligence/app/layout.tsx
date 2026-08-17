import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'BKK Farm Intelligence',
  description: 'Agricultural Advisory Platform',
  icons: {
    icon: '/bkk-logo.png',
    apple: '/bkk-logo.png',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
