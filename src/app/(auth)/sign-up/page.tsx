import type { Metadata } from "next";
import { AuthPage } from "@/features/auth/components/auth-page";

export const metadata: Metadata = { title: "Create account" };

export default function SignUpPage() {
  return <AuthPage mode="sign-up" />;
}
