import createMiddleware from 'next-intl/middleware'
import { NextRequest, NextResponse } from 'next/server'

const intlMiddleware = createMiddleware({
  locales: ['en', 'ur', 'roman-ur'],
  defaultLocale: 'en',
})

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Let auth page through always
  if (pathname.includes('/auth')) {
    return intlMiddleware(req)
  }

  // Protect chat routes
  if (pathname.includes('/chat')) {
    const token = req.cookies.get('bkk_token')
    if (!token) {
      const url = req.nextUrl.clone()
      url.pathname = '/en/auth'
      return NextResponse.redirect(url)
    }
  }

  return intlMiddleware(req)
}

export const config = {
  matcher: ['/((?!api|_next|.*\\..*).*)'],
}
