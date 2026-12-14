"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; email?: string };

const MIN_PASSWORD = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readForm(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
    next: safeNext(formData.get("next")),
  };
}

// Only allow redirects to pages on this site (blocks "//evil.com" etc.).
function safeNext(value: FormDataEntryValue | null): string {
  const s = typeof value === "string" ? value : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\")
    ? s
    : "/dashboard";
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password } = readForm(formData);

  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address.", email };
  if (password.length < MIN_PASSWORD) {
    return { error: `Password must be at least ${MIN_PASSWORD} characters.`, email };
  }
  if (password !== String(formData.get("confirm") ?? "")) {
    return { error: "Passwords don't match.", email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error) return { error: friendlyError(error.message), email };
  // With "Confirm email" turned off, Supabase logs the new user in right away.
  if (!data.session) {
    return {
      error:
        "Account created, but Supabase didn't log you in. Check that \"Confirm email\" is turned off in Supabase.",
      email,
    };
  }

  redirect("/dashboard");
}

export async function logIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password, next } = readForm(formData);

  if (!email || !password) return { error: "Enter your email and password.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) return { error: friendlyError(error.message), email };

  redirect(next);
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

function friendlyError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Wrong email or password.";
  if (m.includes("already registered") || m.includes("already exists")) {
    return "An account with this email already exists. Try logging in.";
  }
  if (m.includes("rate limit")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("password")) return message; // e.g. Supabase password strength rules
  return "Something went wrong. Please try again.";
}
