import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE } from "@/lib/i18n/locale";
import { localeFromPath, negotiateLocale, stripLocale } from "@/lib/i18n/paths";

const SESSION_COOKIE = "session_active";
const PUBLIC_ROUTES = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/set-password",
];

function isPublicRoute(pathname: string) {
  return PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Puts the language into the address bar before anything renders: a visitor
 * who arrives without one is sent to the language they chose last time, or to
 * the one their browser asks for. Every page below is then server-rendered
 * with the right `lang` and `dir`, so nothing flips after the first paint.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const locale = negotiateLocale(
    request.headers.get("accept-language"),
    request.cookies.get(LOCALE_COOKIE)?.value ?? null,
  );

  const inPath = localeFromPath(pathname);

  if (!inPath) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? `/${locale}` : `/${locale}${pathname}`;
    return NextResponse.redirect(url);
  }

  const hasSession = request.cookies.has(SESSION_COOKIE);
  if (!hasSession && !isPublicRoute(stripLocale(pathname))) {
    const url = request.nextUrl.clone();
    // The language in the address wins over the browser's preference: someone
    // opening a shared /ar/... link must not be dropped into English at the
    // sign-in page.
    url.pathname = `/${inPath}/login`;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|.*\\..*).*)"],
};
