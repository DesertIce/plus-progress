export const DEFAULT_THEME = Object.freeze({
  accent: '#a970ff',
  background: '#181521',
  text: '#f7f5ff',
  font: 'system',
  surface: 'dark',
  progress: 'gradient',
});

export const THEME_PRESETS = Object.freeze({
  font: Object.freeze(['system', 'rounded', 'serif', 'mono']),
  surface: Object.freeze(['dark', 'light', 'transparent']),
  progress: Object.freeze(['gradient', 'solid', 'minimal']),
});

const FONT_STACKS = Object.freeze({
  rounded: 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Cascadia Mono", "SFMono-Regular", Consolas, "Liberation Mono", monospace',
});

const COLOR_KEYS = ['accent', 'background', 'text'];
const PRESET_KEYS = ['font', 'surface', 'progress'];

export function normalizeThemeColor(value) {
  if (typeof value !== 'string' || !/^#?[0-9a-f]{6}$/i.test(value)) return null;
  return `${value.startsWith('#') ? '' : '#'}${value.toLowerCase()}`;
}

function normalizePreset(key, value) {
  return THEME_PRESETS[key].includes(value) ? value : null;
}

export function readThemeParams(params) {
  const theme = {};
  for (const key of COLOR_KEYS) {
    const value = normalizeThemeColor(params.get(key));
    if (value !== null) theme[key] = value;
  }
  for (const key of PRESET_KEYS) {
    const value = normalizePreset(key, params.get(key));
    if (value !== null) theme[key] = value;
  }
  return theme;
}

function accentProperties(accent) {
  return {
    '--plus-color-accent': accent,
    '--plus-color-accent-bright': `color-mix(in srgb, ${accent} 65%, white)`,
    '--plus-progress-fill-background': `linear-gradient(90deg, color-mix(in srgb, ${accent} 72%, black), ${accent} 72%, color-mix(in srgb, ${accent} 68%, white))`,
    '--plus-portrait-progress-fill-background': `linear-gradient(0deg, color-mix(in srgb, ${accent} 72%, black), ${accent} 72%, color-mix(in srgb, ${accent} 68%, white))`,
    '--plus-constrained-progress-background': `linear-gradient(135deg, color-mix(in srgb, ${accent} 72%, black), color-mix(in srgb, ${accent} 44%, transparent))`,
  };
}

function darkSurfaceProperties(background) {
  return {
    '--plus-card-background': `linear-gradient(100deg, color-mix(in srgb, ${background} 88%, var(--plus-color-accent)) 0%, color-mix(in srgb, ${background} 95%, transparent) 48%, color-mix(in srgb, ${background} 82%, black) 100%)`,
  };
}

function textProperties(text) {
  return {
    '--plus-color-text': text,
    '--plus-color-muted': `color-mix(in srgb, ${text} 70%, transparent)`,
  };
}

export function themeStyleProperties(theme) {
  const properties = {};
  const parsedAccent = normalizeThemeColor(theme.accent);
  const parsedBackground = normalizeThemeColor(theme.background);
  const parsedText = normalizeThemeColor(theme.text);
  const accent = parsedAccent === DEFAULT_THEME.accent ? null : parsedAccent;
  const background = parsedBackground === DEFAULT_THEME.background ? null : parsedBackground;
  const hasExplicitText = Object.hasOwn(theme, 'text') && parsedText !== null;
  const text = parsedText === DEFAULT_THEME.text ? null : parsedText;
  const font = normalizePreset('font', theme.font);
  const surface = normalizePreset('surface', theme.surface);
  const progress = normalizePreset('progress', theme.progress);

  if (accent !== null) Object.assign(properties, accentProperties(accent));
  if (background !== null) Object.assign(properties, darkSurfaceProperties(background));
  if (font !== null && font !== DEFAULT_THEME.font) {
    properties['--plus-font-family'] = FONT_STACKS[font];
  }

  if (surface === 'light') {
    const base = background ?? DEFAULT_THEME.background;
    Object.assign(properties, {
      '--plus-card-background': `linear-gradient(100deg, color-mix(in srgb, ${base} 16%, white), color-mix(in srgb, ${base} 8%, white))`,
      '--plus-card-border': `1px solid color-mix(in srgb, ${base} 26%, white)`,
      '--plus-card-shadow': '0 14px 35px #08060d2e, inset 0 1px 0 #ffffffb8',
      '--plus-card-texture': 'repeating-linear-gradient(108deg, transparent 0 34px, #00000005 35px 36px)',
    });
    if (!hasExplicitText) Object.assign(properties, textProperties('#18131f'));
  } else if (surface === 'transparent') {
    Object.assign(properties, {
      '--plus-card-background': 'transparent',
      '--plus-card-border': '0',
      '--plus-card-shadow': 'none',
      '--plus-card-texture': 'none',
    });
  }

  if (text !== null) {
    Object.assign(properties, textProperties(text));
  } else if (hasExplicitText && surface === 'light') {
    Object.assign(properties, {
      '--plus-color-text': DEFAULT_THEME.text,
      '--plus-color-muted': '#b8b2c8',
    });
  }

  if (progress === 'solid' || progress === 'minimal') {
    const progressAccent = accent ?? DEFAULT_THEME.accent;
    Object.assign(properties, {
      '--plus-progress-fill-background': progressAccent,
      '--plus-portrait-progress-fill-background': progressAccent,
      '--plus-progress-fill-completed-background': 'var(--plus-color-success)',
      '--plus-constrained-progress-background': `color-mix(in srgb, ${progressAccent} 56%, transparent)`,
      '--plus-constrained-progress-completed-background': 'color-mix(in srgb, var(--plus-color-success) 56%, transparent)',
    });
  }
  if (progress === 'minimal') {
    Object.assign(properties, {
      '--plus-progress-fill-shadow': 'none',
      '--plus-progress-fill-completed-shadow': 'none',
      '--plus-progress-ticks': 'none',
      '--plus-portrait-progress-ticks': 'none',
      '--plus-constrained-progress-shadow': 'none',
    });
  }

  return properties;
}

export function applyTheme(element, theme) {
  for (const [name, value] of Object.entries(themeStyleProperties(theme))) {
    element.style.setProperty(name, value);
  }
}
