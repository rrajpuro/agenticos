import { readPublicConfig } from "@/lib/public-config";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { LoginForm } from "@/components/auth";
import type { Locale } from "@/i18n";
import { readBranding } from "@/lib/branding-server";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("pages.meta");
  const { appName } = await readBranding();
  return pageMetadata({
    brand: appName,
    title: t("loginTitle"),
    description: t("loginDescription"),
    path: "/login",
    locale,
    noindex: true,
  });
}

export default async function LoginPage() {
  if (!readPublicConfig(process.env).svelteFrontendEnabled) return <LoginForm />;
  const t = await getTranslations("appearance");
  return (
    <>
      <LoginForm />
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- SvelteKit owns this route and needs a document navigation. */}
      <a
        className="text-muted-foreground mt-4 block text-center text-sm underline underline-offset-4"
        href="/svelte/login"
      >
        {t("openSvelte")}
      </a>
    </>
  );
}
