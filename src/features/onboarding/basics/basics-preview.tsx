"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Notice } from "@/components/ui";
import { BasicsForm } from "./basics-form";

export function BasicsPreview() {
  const router = useRouter();
  const [completed, setCompleted] = useState(false);
  if (completed) {
    return (
      <section className="rl-basics rl-stack" aria-label="Basics preview completed">
        <Card className="rl-stack">
          <h1 className="rl-section-title">Basics validated</h1>
          <Notice tone="success">Your answers passed the browser-only checks. Nothing was saved. The next onboarding stage is not yet connected.</Notice>
          <Button onClick={() => setCompleted(false)}>Try Basics again</Button>
          <Link href="/ui-kit">Return to UI kit</Link>
        </Card>
      </section>
    );
  }
  return <BasicsForm onBack={() => router.push("/ui-kit")} onContinue={() => setCompleted(true)} />;
}
