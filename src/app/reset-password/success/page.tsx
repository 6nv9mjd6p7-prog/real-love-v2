import Link from "next/link";

export default function PasswordResetSuccessPage() {
  return (
    <main id="main-content" className="page-shell">
      <div className="intro">
        <p className="eyebrow">REAL LOVE V2</p>
        <h1>Password changed</h1>
        <p>Your password has been updated. Sign in using your new password.</p>
        <p><Link href="/login">Go to sign in</Link></p>
      </div>
    </main>
  );
}
