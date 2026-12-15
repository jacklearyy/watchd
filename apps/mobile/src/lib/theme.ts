/** Mirrors the web app's dark tokens (apps/web/src/app/globals.css). */
export const colours = {
  background: "#0b0b0c",
  surface: "#141416",
  surfaceRaised: "#1c1c1f",
  border: "#26262a",
  foreground: "#ededef",
  muted: "#9a9aa3",
  accent: "#f5a524",
  accentForeground: "#0b0b0c",
  danger: "#f06363",
} as const;

export const radius = { card: 12, control: 8 } as const;
export const space = (n: number) => n * 4;
