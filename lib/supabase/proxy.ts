import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabasePublishableKey, supabaseUrl } from "./env";

// Pages that need a logged-in owner.
const PROTECTED_PREFIXES = ["/dashboard"];
// Pages a logged-in owner doesn't need (sent to the dashboard instead).
const AUTH_PAGES = ["/login", "/signup"];

// Refreshes the Supabase session cookie and redirects based on login state.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  let authHeaders: Record<string, string> = {};

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // No-cache headers so a CDN never serves one user's session to another.
        authHeaders = { ...authHeaders, ...headers };
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Don't put code between createServerClient and getClaims(): this call
  // refreshes the session if needed.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (!loggedIn && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return redirectKeepingCookies(url, response, authHeaders);
  }

  if (loggedIn && AUTH_PAGES.includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return redirectKeepingCookies(url, response, authHeaders);
  }

  return response;
}

// A redirect must carry over any refreshed session cookies.
function redirectKeepingCookies(
  url: URL,
  from: NextResponse,
  headers: Record<string, string>,
) {
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  Object.entries(headers).forEach(([k, v]) => redirect.headers.set(k, v));
  return redirect;
}
