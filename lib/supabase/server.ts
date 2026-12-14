import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabasePublishableKey, supabaseUrl } from "./env";

// Supabase client for Server Components, Server Actions and Route Handlers.
// It acts as the logged-in user (publishable key + session cookie), so Row
// Level Security applies. Create a new one for every request.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components can't set cookies. That's fine: proxy.ts
          // refreshes the session cookie on every request.
        }
      },
    },
  });
}

// Returns the logged-in user's id and email, or null. getClaims() verifies
// the session token, so this is safe to use for access checks.
// Call it inside a <Suspense> boundary.
export async function getCurrentUser() {
  // getClaims() reads the current time (Date.now()) to check token expiry.
  // Next.js 16 requires `await io()` before synchronous time reads that follow
  // request data (cookies), so this runs per request and is never prerendered.
  // See node_modules/next/dist/docs/app/api-reference/functions/io.md
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? "" };
}
