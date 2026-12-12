export const choices = [
  "I prefer direct, specific questions.",
  "I may need time to think before responding.",
  "Ask before offering advice.",
  "Ask what I mean when something is unclear.",
  "Say what you mean rather than relying on hints.",
  "I prefer discussing one topic at a time.",
] as const;
export const audiences = ["private", "connections_only", "discover"] as const;
export type Audience = (typeof audiences)[number];
export type Preference = (typeof choices)[number];
