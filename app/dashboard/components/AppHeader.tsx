import Link from "next/link";
import { logOut } from "../../auth/actions";

// Top bar for logged-in pages (task 7). Desktop layout.
export default function AppHeader({ email }: { email: string | null }) {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-8">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="inline-block h-5 w-5 rounded-md bg-zinc-900" aria-hidden />
          Clear Trace
        </Link>
        <div className="flex items-center gap-4 text-sm">
          {email ? (
            <>
              <span className="text-zinc-600">{email}</span>
              <form action={logOut}>
                <button
                  type="submit"
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 font-medium hover:bg-zinc-100"
                >
                  Log out
                </button>
              </form>
            </>
          ) : (
            <span className="h-4 w-40 animate-pulse rounded bg-zinc-200" />
          )}
        </div>
      </div>
    </header>
  );
}
