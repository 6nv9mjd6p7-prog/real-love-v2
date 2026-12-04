import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("global stylesheet imports centralized frontend tokens", () => {
  assert.match(read("src/app/globals.css"), /@import "\.\.\/components\/ui\/tokens\.css"/);
  const css = read("src/components/ui/tokens.css");
  for (const token of ["--rl-color-primary", "--rl-color-focus", "--rl-space-4", "--rl-touch-target"]) {
    assert.ok(css.includes(token), "missing token: " + token);
  }
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /min-width: 48rem/);
});

test("form controls support labels, linked errors, native requirements and forwarded refs", () => {
  const code = read("src/components/ui/fields.tsx");
  for (const feature of ["htmlFor={inputId}", "aria-describedby={details}", "aria-invalid={Boolean(error)}", "required={required}", "forwardRef"]) {
    assert.ok(code.includes(feature), "missing form contract: " + feature);
  }
});

test("button has loading and disabled semantics, and navigation has only approved MVP areas", () => {
  const button = read("src/components/ui/button.tsx");
  assert.match(button, /aria-busy=\{loading/);
  assert.match(button, /disabled=\{disabled \|\| loading\}/);
  const navigation = read("src/components/ui/navigation.tsx");
  for (const name of ['label: "Discover"', 'label: "Chats"', 'label: "Profile"']) {
    assert.ok(navigation.includes(name));
  }
  assert.doesNotMatch(navigation, /label: "Circles"|label: "Plan"/);
  assert.match(navigation, /aria-current=/);
});

test("UI-only components do not import backend authorization or Supabase services", () => {
  for (const path of ["button.tsx", "fields.tsx", "card.tsx", "avatar.tsx", "chip.tsx", "feedback.tsx", "navigation.tsx", "shell.tsx"]) {
    const source = read("src/components/ui/" + path);
    assert.doesNotMatch(source, /supabase|service.role|\/api\/auth|from ["']@\/lib\/auth/i, path);
  }
});

test("component preview is restricted to development", () => {
  assert.match(read("src/app/ui-kit/page.tsx"), /process\.env\.NODE_ENV !== "development"\) notFound\(\)/);
});
