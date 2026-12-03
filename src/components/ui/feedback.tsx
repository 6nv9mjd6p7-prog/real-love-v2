import type { ReactNode } from "react";

type NoticeTone = "info" | "success" | "error";
export function Notice({ tone = "info", title, children }: { tone?: NoticeTone; title?: string; children: ReactNode }) {
  return (
    <div className={["rl-notice", tone !== "info" && "rl-notice--" + tone].filter(Boolean).join(" ")} role={tone === "error" ? "alert" : "status"}>
      {title && <strong className="rl-notice__title">{title}</strong>}
      <p className="rl-notice__body">{children}</p>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="rl-state"><h2 className="rl-state__title">{title}</h2><p className="rl-state__description">{description}</p>{action}</div>;
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return <div className="rl-state" role="status" aria-live="polite"><span className="rl-state__spinner" aria-hidden="true" /><span>{label}</span></div>;
}
