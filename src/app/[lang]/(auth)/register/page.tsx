import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { RegisterForm } from "@/components/auth/register-form";
import { Skeleton } from "@/components/ui/skeleton";
import { pageMetadata } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-copy";
import { defaultLocale, isLocale } from "@/i18n/config";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  return pageMetadata({ lang: locale, path: "/register", ...seoCopy.register[locale] });
}

export default async function RegisterPage() {
  // Signing in sets cookies, which re-renders this page in the same response.
  // Leave that navigation to the form: only it knows the `?next=` destination.
  const signingIn = (await headers()).has("next-action");
  if (!signingIn && (await getCurrentUser())) redirect("/dashboard");
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <RegisterForm />
    </Suspense>
  );
}
