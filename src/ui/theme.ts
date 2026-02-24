export type ThemeMode = "light";
export type ResolvedTheme = "light";

export function getSystemTheme(): ResolvedTheme {
  return "light";
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode;
}
