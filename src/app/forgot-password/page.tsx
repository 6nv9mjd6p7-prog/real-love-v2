"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/password/recover", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }), cache: "no-store",
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) { setError(result.error ?? "Recovery request failed."); return; }
      setMessage(result.message ?? "Check your email for instructions.");
    } catch {
      setError("Unable to reach password recovery.");
    } finally { setBusy(false); }
  }
  return (
    <main id="main-content" className="page-shell">
      <div className="intro">
        <p className="eyebrow">REAL LOVE V2</p>
        <h1>Reset your password</h1>
        <p>Enter your account email address to request recovery instructions.</p>
        <form onSubmit={submit} className="auth-form">
          <label htmlFor="recovery-email">Email address</label>
          <input id="recovery-email" type="email" autoComplete="email" maxLength={254} required
            value={email} onChange={event => setEmail(event.target.value)} />
          <button type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset instructions"}</button>
        </form>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success" role="status">{message}</p>}
        <p><Link href="/login">Back to sign in</Link></p>
      </div>
    </main>
  );
}
