import ayuDarkThemeContent from "../themes/ayu-dark.css?raw";
import catppuccinFrappeThemeContent from "../themes/catppuccin-frappe.css?raw";
import catppuccinMochaThemeContent from "../themes/catppuccin-mocha.css?raw";
import defaultDarkThemeContent from "../themes/default-dark.css?raw";
import moonflyDefaultThemeContent from "../themes/moonfly-default.css?raw";
import nightOwlDarkThemeContent from "../themes/night-owl-dark.css?raw";
import nightOwlLightThemeContent from "../themes/night-owl-light.css?raw";
import noctisDefaultThemeContent from "../themes/noctis-default.css?raw";
import noctisMinimusThemeContent from "../themes/noctis-minimus.css?raw";
import noctisObscuroThemeContent from "../themes/noctis-obscuro.css?raw";
import noctisSerenoThemeContent from "../themes/noctis-sereno.css?raw";
import paperThemeContent from "../themes/paper.css?raw";
import shadesOfPurpleDefaultThemeContent from "../themes/shades-of-purple-default.css?raw";
import srceryDefaultThemeContent from "../themes/srcery-default.css?raw";
import tokyoNightDefaultThemeContent from "../themes/tokyo-night-default.css?raw";
import tokyoNightMoonThemeContent from "../themes/tokyo-night-moon.css?raw";
import tokyoNightStormThemeContent from "../themes/tokyo-night-storm.css?raw";
import zenbonesDuckbonesThemeContent from "../themes/zenbones-duckbones.css?raw";
import zenbonesForestbonesDarkThemeContent from "../themes/zenbones-forestbones-dark.css?raw";
import zenbonesNeobonesDarkThemeContent from "../themes/zenbones-neobones-dark.css?raw";
import zenbonesZenburnedThemeContent from "../themes/zenbones-zenburned.css?raw";
import zenbonesZenwrittenDarkThemeContent from "../themes/zenbones-zenwritten-dark.css?raw";

// ============================================================================
// Types and Constants
// ============================================================================

const VALID_THEMES = [
  "system",
  "default",
  "default-dark",
  "paper",
  "ayu-dark",
  "catppuccin-frappe",
  "catppuccin-mocha",
  "moonfly-default",
  "night-owl-dark",
  "night-owl-light",
  "noctis-default",
  "noctis-minimus",
  "noctis-obscuro",
  "noctis-sereno",
  "shades-of-purple-default",
  "srcery-default",
  "tokyo-night-default",
  "tokyo-night-moon",
  "tokyo-night-storm",
  "zenbones-duckbones",
  "zenbones-forestbones-dark",
  "zenbones-neobones-dark",
  "zenbones-zenburned",
  "zenbones-zenwritten-dark",
] as const;

export type Theme = (typeof VALID_THEMES)[number];
export type ResolvedTheme = Exclude<Theme, "system">;

export interface ThemeOption {
  value: Theme;
  label: string;
  group: "App themes" | "Terminal themes";
}

const STORAGE_KEY = "memos-theme";
const STYLE_ELEMENT_ID = "instance-theme";

const THEME_CONTENT: Record<ResolvedTheme, string | null> = {
  default: null,
  "default-dark": defaultDarkThemeContent,
  paper: paperThemeContent,
  "ayu-dark": ayuDarkThemeContent,
  "catppuccin-frappe": catppuccinFrappeThemeContent,
  "catppuccin-mocha": catppuccinMochaThemeContent,
  "moonfly-default": moonflyDefaultThemeContent,
  "night-owl-dark": nightOwlDarkThemeContent,
  "night-owl-light": nightOwlLightThemeContent,
  "noctis-default": noctisDefaultThemeContent,
  "noctis-minimus": noctisMinimusThemeContent,
  "noctis-obscuro": noctisObscuroThemeContent,
  "noctis-sereno": noctisSerenoThemeContent,
  "shades-of-purple-default": shadesOfPurpleDefaultThemeContent,
  "srcery-default": srceryDefaultThemeContent,
  "tokyo-night-default": tokyoNightDefaultThemeContent,
  "tokyo-night-moon": tokyoNightMoonThemeContent,
  "tokyo-night-storm": tokyoNightStormThemeContent,
  "zenbones-duckbones": zenbonesDuckbonesThemeContent,
  "zenbones-forestbones-dark": zenbonesForestbonesDarkThemeContent,
  "zenbones-neobones-dark": zenbonesNeobonesDarkThemeContent,
  "zenbones-zenburned": zenbonesZenburnedThemeContent,
  "zenbones-zenwritten-dark": zenbonesZenwrittenDarkThemeContent,
};

const THEME_COLORS: Record<ResolvedTheme, string> = {
  default: "#faf9f5",
  "default-dark": "#1d1f23",
  paper: "#f5ede4",
  "ayu-dark": "#0b0e14",
  "catppuccin-frappe": "#303446",
  "catppuccin-mocha": "#1e1e2e",
  "moonfly-default": "#080808",
  "night-owl-dark": "#011627",
  "night-owl-light": "#f6f6f6",
  "noctis-default": "#03191b",
  "noctis-minimus": "#0e1920",
  "noctis-obscuro": "#020c0e",
  "noctis-sereno": "#041d20",
  "shades-of-purple-default": "#1e1e3f",
  "srcery-default": "#1c1b19",
  "tokyo-night-default": "#1a1b26",
  "tokyo-night-moon": "#222436",
  "tokyo-night-storm": "#24283b",
  "zenbones-duckbones": "#0e101a",
  "zenbones-forestbones-dark": "#2c343a",
  "zenbones-neobones-dark": "#0f191f",
  "zenbones-zenburned": "#404040",
  "zenbones-zenwritten-dark": "#191919",
};

export const APP_THEME_OPTIONS: ThemeOption[] = [
  { value: "system", label: "Sync with system", group: "App themes" },
  { value: "default", label: "Light", group: "App themes" },
  { value: "default-dark", label: "Dark", group: "App themes" },
  { value: "paper", label: "Paper", group: "App themes" },
];

export const TERMINAL_THEME_OPTIONS: ThemeOption[] = [
  { value: "ayu-dark", label: "Ayu Dark", group: "Terminal themes" },
  { value: "catppuccin-frappe", label: "Catppuccin Frappé", group: "Terminal themes" },
  { value: "catppuccin-mocha", label: "Catppuccin Mocha", group: "Terminal themes" },
  { value: "moonfly-default", label: "Moonfly", group: "Terminal themes" },
  { value: "night-owl-dark", label: "Night Owl Dark", group: "Terminal themes" },
  { value: "night-owl-light", label: "Night Owl Light", group: "Terminal themes" },
  { value: "noctis-default", label: "Noctis", group: "Terminal themes" },
  { value: "noctis-minimus", label: "Noctis Minimus", group: "Terminal themes" },
  { value: "noctis-obscuro", label: "Noctis Obscuro", group: "Terminal themes" },
  { value: "noctis-sereno", label: "Noctis Sereno", group: "Terminal themes" },
  { value: "shades-of-purple-default", label: "Shades of Purple", group: "Terminal themes" },
  { value: "srcery-default", label: "Srcery", group: "Terminal themes" },
  { value: "tokyo-night-default", label: "Tokyo Night", group: "Terminal themes" },
  { value: "tokyo-night-moon", label: "Tokyo Night Moon", group: "Terminal themes" },
  { value: "tokyo-night-storm", label: "Tokyo Night Storm", group: "Terminal themes" },
  { value: "zenbones-duckbones", label: "Duckbones", group: "Terminal themes" },
  { value: "zenbones-forestbones-dark", label: "Forestbones Dark", group: "Terminal themes" },
  { value: "zenbones-neobones-dark", label: "Neobones Dark", group: "Terminal themes" },
  { value: "zenbones-zenburned", label: "Zenburned", group: "Terminal themes" },
  { value: "zenbones-zenwritten-dark", label: "Zenwritten Dark", group: "Terminal themes" },
];

export const THEME_OPTIONS: ThemeOption[] = [...APP_THEME_OPTIONS, ...TERMINAL_THEME_OPTIONS];

// ============================================================================
// Theme Validation and Detection
// ============================================================================

/**
 * Validates and normalizes a theme string to a valid theme.
 * Falls back to "default" for invalid themes.
 */
const validateTheme = (theme: string): Theme => {
  return VALID_THEMES.includes(theme as Theme) ? (theme as Theme) : "default";
};

/**
 * Detects the system's preferred color scheme.
 * @returns "default-dark" for dark mode, "default" for light mode
 */
export const getSystemTheme = (): ResolvedTheme => {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
    return "default-dark";
  }
  return "default";
};

/**
 * Resolves "system" theme to the actual theme based on OS preference.
 * Other themes are returned as-is after validation.
 */
export const resolveTheme = (theme: string): ResolvedTheme => {
  const validTheme = validateTheme(theme);
  return validTheme === "system" ? getSystemTheme() : validTheme;
};

// ============================================================================
// LocalStorage Helpers
// ============================================================================

/**
 * Safely reads the theme from localStorage.
 * @returns The stored theme, or null if not found or unavailable
 */
const getStoredTheme = (): Theme | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && VALID_THEMES.includes(stored as Theme) ? (stored as Theme) : null;
  } catch {
    return null;
  }
};

/**
 * Safely stores the theme to localStorage.
 */
const setStoredTheme = (theme: Theme): void => {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // localStorage might not be available (SSR, private browsing, etc.)
  }
};

// ============================================================================
// Theme Selection with Fallbacks
// ============================================================================

/**
 * Gets the theme for initial page load (before user settings are available).
 * Priority: localStorage -> system preference
 */
export const getInitialTheme = (): Theme => {
  return getStoredTheme() ?? "system";
};

/**
 * Gets the theme with full fallback chain.
 * Priority:
 * 1. User setting (if logged in and has preference)
 * 2. localStorage (from previous session)
 * 3. System preference
 */
export const getThemeWithFallback = (userTheme?: string): Theme => {
  // Priority 1: User setting
  if (userTheme && VALID_THEMES.includes(userTheme as Theme)) {
    return userTheme as Theme;
  }

  // Priority 2: localStorage
  const stored = getStoredTheme();
  if (stored) {
    return stored;
  }

  // Priority 3: System preference
  return "system";
};

// ============================================================================
// DOM Manipulation
// ============================================================================

/**
 * Removes the existing theme style element from the DOM.
 */
const removeThemeStyle = (): void => {
  document.getElementById(STYLE_ELEMENT_ID)?.remove();
};

/**
 * Injects theme CSS into the document head.
 * Skips injection for the default theme (uses base CSS).
 */
const injectThemeStyle = (theme: ResolvedTheme): void => {
  removeThemeStyle();

  if (theme === "default") {
    return; // Use base CSS for default theme
  }

  const css = THEME_CONTENT[theme];
  if (css) {
    const style = document.createElement("style");
    style.id = STYLE_ELEMENT_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }
};

/**
 * Sets the data-theme attribute on the document element.
 * This allows CSS to react to the current theme.
 */
const setThemeAttribute = (theme: ResolvedTheme): void => {
  document.documentElement.setAttribute("data-theme", theme);
};

/**
 * Updates the theme-color meta tag to match the current theme background.
 * This colors the browser/status bar on mobile devices.
 */
const updateThemeColorMeta = (theme: Theme): void => {
  const lightMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][media*="light"]');
  const darkMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][media*="dark"]');

  if (theme === "system") {
    if (lightMeta) {
      lightMeta.content = THEME_COLORS.default;
    }
    if (darkMeta) {
      darkMeta.content = THEME_COLORS["default-dark"];
    }
    return;
  }

  const resolvedTheme = resolveTheme(theme);
  const color = THEME_COLORS[resolvedTheme];
  if (lightMeta) {
    lightMeta.content = color;
  }
  if (darkMeta) {
    darkMeta.content = color;
  }
};

const DARK_THEMES = new Set<ResolvedTheme>([
  "default-dark",
  "ayu-dark",
  "catppuccin-frappe",
  "catppuccin-mocha",
  "moonfly-default",
  "night-owl-dark",
  "noctis-default",
  "noctis-minimus",
  "noctis-obscuro",
  "noctis-sereno",
  "shades-of-purple-default",
  "srcery-default",
  "tokyo-night-default",
  "tokyo-night-moon",
  "tokyo-night-storm",
  "zenbones-duckbones",
  "zenbones-forestbones-dark",
  "zenbones-neobones-dark",
  "zenbones-zenburned",
  "zenbones-zenwritten-dark",
]);

export const isDarkTheme = (theme: ResolvedTheme): boolean => DARK_THEMES.has(theme);

/**
 * Updates the browser native control color scheme to match the current theme.
 */
const updateColorScheme = (theme: ResolvedTheme): void => {
  document.documentElement.style.colorScheme = isDarkTheme(theme) ? "dark" : "light";
};

// ============================================================================
// Main Theme Loading
// ============================================================================

/**
 * Loads and applies a theme.
 * This function:
 * 1. Validates the theme
 * 2. Resolves "system" to actual theme
 * 3. Injects theme CSS
 * 4. Sets data-theme attribute
 * 5. Updates browser native UI colors
 * 6. Persists to localStorage
 */
export const loadTheme = (themeName: string): void => {
  const validTheme = validateTheme(themeName);
  const resolvedTheme = resolveTheme(validTheme);

  injectThemeStyle(resolvedTheme);
  setThemeAttribute(resolvedTheme);
  updateThemeColorMeta(validTheme);
  updateColorScheme(resolvedTheme);
  setStoredTheme(validTheme); // Store original theme preference (not resolved)
};

/**
 * Applies theme early during initial page load to prevent FOUC.
 * Uses only localStorage and system preference (no user settings yet).
 */
export const applyThemeEarly = (): void => {
  const theme = getInitialTheme();
  loadTheme(theme);
};

// ============================================================================
// System Theme Listener
// ============================================================================

/**
 * Sets up a listener for OS-level theme preference changes.
 * Supports both modern (addEventListener) and legacy (addListener) APIs.
 *
 * @param onThemeChange - Callback invoked when system theme changes
 * @returns Cleanup function to remove the listener
 */
export const setupSystemThemeListener = (onThemeChange: () => void): (() => void) => {
  // Guard against SSR
  if (typeof window === "undefined" || !window.matchMedia) {
    return () => {};
  }

  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

  // Modern API (preferred)
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener("change", onThemeChange);
    return () => mediaQuery.removeEventListener("change", onThemeChange);
  }

  // Legacy API (Safari < 14)
  if (mediaQuery.addListener) {
    mediaQuery.addListener(onThemeChange);
    return () => mediaQuery.removeListener(onThemeChange);
  }

  return () => {};
};
