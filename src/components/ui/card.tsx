import type { HTMLAttributes, PropsWithChildren } from "react";

export function Card({ className = "", children, ...props }: PropsWithChildren<HTMLAttributes<HTMLDivElement>>) {
  return <div className={["rl-card", className].filter(Boolean).join(" ")} {...props}>{children}</div>;
}

export function CardTitle({ className = "", children, ...props }: PropsWithChildren<HTMLAttributes<HTMLHeadingElement>>) {
  return <h2 className={["rl-card__title", className].filter(Boolean).join(" ")} {...props}>{children}</h2>;
}
