import { notFound } from "next/navigation";
import { BasicsPreview } from "@/features/onboarding/basics/basics-preview";

export default function BasicsPreviewPage() {
  // No active account flow exists yet; production must not collect sensitive DOB.
  if (process.env.NODE_ENV !== "development") notFound();
  return <main id="main-content" className="rl-app-shell"><BasicsPreview /></main>;
}
