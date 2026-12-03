import { notFound } from "next/navigation";
import Link from "next/link";
import {
  Avatar, Button, Card, CardTitle, Chip, EmptyState, LoadingState, Notice,
  TextAreaField, TextField,
} from "@/components/ui";

export default function UIComponentPreview() {
  // This route is for local inspection only. It is not an MVP destination.
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main id="main-content" className="rl-app-shell rl-stack">
      <p className="eyebrow">LOCAL PREVIEW ONLY</p>
      <h1 className="rl-section-title">Real Love V2 · Shared UI</h1>
      <p className="rl-muted">Illustrative components, not real members or a functioning social feed. Visual tokens await full Chat 02 reconciliation.</p>
      <p><Link href="/onboarding/basics">Try the Basics onboarding preview</Link></p>

      <Card className="rl-stack">
        <CardTitle>Buttons</CardTitle>
        <div className="rl-chip-group">
          <Button disabled>Primary</Button>
          <Button variant="secondary" disabled>Secondary</Button>
          <Button variant="ghost" disabled>Ghost</Button>
          <Button variant="danger" disabled>Destructive</Button>
          <Button loading>Processing…</Button>
        </div>
      </Card>

      <Card className="rl-stack">
        <CardTitle>Forms</CardTitle>
        <TextField label="Display name" placeholder="Your chosen name" required description="The name people will see." />
        <TextField label="Email address" type="email" placeholder="you@example.com" error="Enter a valid email address." />
        <TextAreaField label="Introduction (optional)" maxLength={300} description="A brief note can make it easier to start a conversation." />
      </Card>

      <Card className="rl-stack">
        <CardTitle>People-first building blocks</CardTitle>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <Avatar name="Sample Member" size="lg" />
          <div><strong>Sample Member</strong><p className="rl-muted" style={{ margin: 0 }}>Illustrative only — not a real profile</p></div>
        </div>
        <div className="rl-chip-group"><Chip>Conversation</Chip><Chip>Art</Chip><Chip tone="neutral">Curiosity</Chip></div>
      </Card>

      <Card className="rl-stack">
        <CardTitle>Feedback states</CardTitle>
        <Notice title="A note">You decide what you share.</Notice>
        <Notice tone="success" title="Saved">Your changes have been stored.</Notice>
        <Notice tone="error" title="Please try again">The action could not be completed.</Notice>
        <LoadingState label="Loading people…" />
        <EmptyState title="No recommendations yet" description="You can adjust your discovery preferences when this feature is available." />
      </Card>
    </main>
  );
}
