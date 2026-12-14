import type { Metadata } from "next";
import AuthForm from "../auth/AuthForm";

export const metadata: Metadata = { title: "Sign up · Clear Trace" };

export default function SignupPage() {
  return <AuthForm mode="signup" />;
}
