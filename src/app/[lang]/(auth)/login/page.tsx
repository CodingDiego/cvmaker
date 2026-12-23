import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your CVMaker account.",
  robots: { index: false, follow: true },
};

export default async function LoginPage() {
  // Signing in sets cookies, which re-renders this page in the same response.
  // Leave that navigation to the form: only it knows the `?next=` destination.
  const signingIn = (await headers()).has("next-action");
  if (!signingIn && (await getCurrentUser())) redirect("/dashboard");
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <LoginForm />
    </Suspense>
  );
}
