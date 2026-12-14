import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "../auth/AuthForm";

export const metadata: Metadata = { title: "Log in · Clear Trace" };

// The form shows instantly. The ?next= value (where to go after logging in)
// is read from the URL inside <Suspense>, as Next.js requires.
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<AuthForm mode="login" />}>
      <LoginWithNext searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginWithNext({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { next } = await searchParams;
  return <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />;
}
