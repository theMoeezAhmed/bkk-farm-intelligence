'use client'

import Image from 'next/image'

interface HeaderProps {
  locale: string
  onToggleSidebar: () => void
  isSidebarOpen: boolean
}

export default function Header({
  locale,
  onToggleSidebar,
  isSidebarOpen,
}: HeaderProps) {
  return (
    <header className="h-14 border-b border-gray-200 bg-white flex items-center gap-3 px-4 flex-shrink-0">
      {/* Hamburger toggle */}
      <button
        onClick={onToggleSidebar}
        className="p-2 rounded-lg hover:bg-gray-100 transition-colors flex-shrink-0"
        aria-label="Toggle sidebar"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
          stroke="currentColor"
          className="w-5 h-5 text-gray-600"
        >
          {isSidebarOpen ? (
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5" />
          )}
        </svg>
      </button>

      {/* Clickable logo */}
      <a
        href={`/${locale}`}
        className="hover:opacity-80 transition-opacity duration-150"
        aria-label="Go to home"
      >
        <Image
          src="/bkk-logo.png"
          alt="BKK Farm Intelligence"
          width={80}
          height={40}
          className="object-contain"
          priority
        />
      </a>
    </header>
  )
}
