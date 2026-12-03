import Link from "next/link";

export default function PasswordResetErrorPage() {
  return (
    <main id="main-content" className="page-shell">
      <div className="intro">
        <p className="eyebrow">REAL LOVE V2</p>
        <h1>Password reset unsuccessful</h1>
        <p>Your link may have expired or been used already. Request a fresh email to try again.</p>
        <p><Link href="/forgot-password">Request another reset link</Link></p>
      </div>
    </main>
  );
}
