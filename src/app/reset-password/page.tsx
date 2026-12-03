import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reset password | Real Love", referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash: hash, type } = await searchParams;
  const valid = type === "recovery" && typeof hash === "string" && /^[a-f0-9]{32,128}$/i.test(hash);
  return (
    <main id="main-content" className="page-shell">
      <div className="intro">
        <p className="eyebrow">REAL LOVE V2</p>
        <h1>Choose a new password</h1>
        {valid ? (
          <form className="auth-form" method="post" action="/api/auth/password/reset">
            <input type="hidden" name="token_hash" value={hash} />
            <label htmlFor="new-password">New password</label>
            <input id="new-password" name="password" type="password"
              autoComplete="new-password" minLength={12} maxLength={128} required />
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" name="confirmation" type="password"
              autoComplete="new-password" minLength={12} maxLength={128} required />
            <button type="submit">Change password</button>
          </form>
        ) : (
          <p>This password reset link is invalid. Request another email.</p>
        )}
        <p><Link href="/forgot-password">Request a new link</Link></p>
      </div>
    </main>
  );
}
