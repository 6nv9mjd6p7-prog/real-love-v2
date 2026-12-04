import type { ReactNode } from "react";

export function AppShell({ children, navigation }: { children: ReactNode; navigation?: ReactNode }) {
  return (
    <>
      <main id="main-content" className="rl-app-shell">{children}</main>
      {navigation}
    </>
  );
}
