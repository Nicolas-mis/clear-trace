import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// Runs before every page request: keeps the login session fresh, sends
// logged-out visitors from /dashboard to /login, and logged-in owners from
// /login or /signup to /dashboard. Pages and server actions still check the
// user themselves; this is not the only line of defense.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static files and images so they always load.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
