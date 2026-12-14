"use client";

import Link from "next/link";
import { useActionState } from "react";
import { logIn, signUp, type AuthState } from "./actions";

type Mode = "login" | "signup";

const COPY = {
  login: {
    title: "Log in",
    button: "Log in",
    pending: "Logging in…",
    switchText: "No account yet?",
    switchLink: "Create one",
    switchHref: "/signup",
  },
  signup: {
    title: "Create your account",
    button: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
} as const;

const inputClass =
  "mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base shadow-sm focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900";

export default function AuthForm({ mode, next }: { mode: Mode; next?: string }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    mode === "login" ? logIn : signUp,
    {},
  );
  const copy = COPY[mode];

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <Link href="/" className="text-sm font-medium text-zinc-500 hover:text-zinc-900">
        ← Clear Trace
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{copy.title}</h1>

      <form action={formAction} className="mt-6 space-y-4" noValidate>
        {next && <input type="hidden" name="next" value={next} />}

        <label className="block text-sm font-medium text-zinc-700">
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.email}
            className={inputClass}
          />
        </label>

        <label className="block text-sm font-medium text-zinc-700">
          Password
          <input
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "signup" ? 8 : undefined}
            className={inputClass}
          />
          {mode === "signup" && (
            <span className="mt-1 block text-xs font-normal text-zinc-500">
              At least 8 characters.
            </span>
          )}
        </label>

        {mode === "signup" && (
          <label className="block text-sm font-medium text-zinc-700">
            Confirm password
            <input
              name="confirm"
              type="password"
              autoComplete="new-password"
              required
              className={inputClass}
            />
          </label>
        )}

        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white hover:bg-zinc-700 disabled:opacity-60"
        >
          {pending ? copy.pending : copy.button}
        </button>
      </form>

      <p className="mt-6 text-sm text-zinc-600">
        {copy.switchText}{" "}
        <Link href={copy.switchHref} className="font-medium text-zinc-900 underline">
          {copy.switchLink}
        </Link>
      </p>
    </main>
  );
}
