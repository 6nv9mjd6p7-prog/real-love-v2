import Link from "next/link";
export default function Home() {
  return (
    <main id="main-content" className="page-shell">
      <div className="intro">
        <p className="eyebrow">REAL LOVE V2</p>
        <h1>Meet people you actually enjoy talking to.</h1>
        <p>Start with a few interests and a question worth discussing. Discovery is not enabled yet.</p>
        <p><Link href="/register">Create an account</Link> · <Link href="/login">Sign in</Link></p>
      </div>
    </main>
  );
}
