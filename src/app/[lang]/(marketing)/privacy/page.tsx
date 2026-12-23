import type { Metadata } from "next";
import { Link } from "@/components/link";
import { LegalArticle } from "@/components/legal/legal-article";
import { JsonLd } from "@/components/seo/json-ld";
import { pageMetadata, webPageLd } from "@/lib/seo";
import { seoCopy } from "@/lib/seo-copy";
import { defaultLocale, isLocale } from "@/i18n/config";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  return pageMetadata({ lang: locale, path: "/privacy", ...seoCopy.privacy[locale] });
}

export default async function PrivacyPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const locale = isLocale(lang) ? lang : defaultLocale;
  return (
    <LegalArticle title="Privacy Policy" updated="December 23, 2026">
      <JsonLd
        id="privacy-page-json-ld"
        data={webPageLd({
          name: "Privacy Policy",
          description: "How CVMaker collects, uses, stores, and protects account and resume data.",
          path: "/privacy",
          lang: locale,
        })}
      />
      <p>
        This Privacy Policy explains what information CVMaker (the &ldquo;Service&rdquo;) collects, how we
        use it, and the choices you have. By using the Service, you agree to the practices described here.
      </p>

      <h2>1. Information we collect</h2>
      <ul>
        <li>
          <strong>Account data:</strong> your email address, name, and authentication details (passwords
          are stored only as salted hashes; two-factor secrets are encrypted).
        </li>
        <li>
          <strong>Resume content:</strong> the CVs you write, including a photo if you add one.
        </li>
        <li>
          <strong>Session and device data:</strong> IP address, user agent, and device labels used to
          show your active sessions and to secure your account.
        </li>
        <li>
          <strong>Usage data:</strong> basic logs needed to operate and improve the Service.
        </li>
      </ul>

      <h2>2. How we use information</h2>
      <ul>
        <li>To provide core features: editing, autosaving, rendering, and exporting your CVs.</li>
        <li>To authenticate you, manage sessions, and protect against abuse.</li>
        <li>To communicate about your account (for example, email verification or password resets).</li>
      </ul>

      <h2>3. Storage and processing</h2>
      <p>
        Your CVs are stored in our database and only your account can open them. PDF, Word and ZIP files
        are generated when you download them and are not kept. We retain your data while your account is
        active.
      </p>

      <h2>4. Sharing with third parties</h2>
      <p>
        We do not sell your personal information. We share data only with service providers that help us
        operate the Service (such as hosting, email delivery, and payment processing) and as required by
        law.
      </p>

      <h2>5. Your choices and rights</h2>
      <ul>
        <li>Access and update your profile from your account settings.</li>
        <li>Revoke active sessions on any device at any time.</li>
        <li>Delete a CV at any time to remove it from our database.</li>
        <li>Contact us to delete your account and the data associated with it.</li>
      </ul>

      <h2>6. Security</h2>
      <p>
        We use industry-standard measures including hashed passwords, encrypted secrets, token rotation,
        and session controls. No method of transmission or storage is completely secure, so we cannot
        guarantee absolute security.
      </p>

      <h2>7. Contact</h2>
      <p>
        Questions about your privacy or this policy? Review our <Link href="/terms">Terms of Service</Link>{" "}
        or contact us through the Service.
      </p>

      <p className="!mt-10 text-xs">
        This document is a starting template and does not constitute legal advice. Have it reviewed by
        qualified counsel before relying on it.
      </p>
    </LegalArticle>
  );
}
