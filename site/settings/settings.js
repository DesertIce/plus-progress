import {
  DEFAULT_THEME,
  THEME_PRESETS,
  normalizeThemeColor,
} from '../theme.js';
import { setupColorMixer } from './color-picker.js';

export { hexToHsl, hslToHex } from './color-picker.js';

const COLOR_KEYS = ['accent', 'background', 'text'];
const PRESET_KEYS = ['font', 'surface', 'progress'];

export function restoreThemeDefaults(controls) {
  for (const key of COLOR_KEYS) controls[key].value = DEFAULT_THEME[key];
}

function themeParams(values) {
  const params = new URLSearchParams();
  for (const key of COLOR_KEYS) {
    const value = normalizeThemeColor(values[key]);
    const overridesLightText = key === 'text' && values.surface === 'light';
    if (value !== null && (value !== DEFAULT_THEME[key] || overridesLightText)) {
      params.set(key, value);
    }
  }
  for (const key of PRESET_KEYS) {
    const value = values[key];
    if (THEME_PRESETS[key].includes(value) && value !== DEFAULT_THEME[key]) {
      params.set(key, value);
    }
  }
  return params;
}

function settingsDirectoryUrl(pageUrl) {
  const url = new URL(pageUrl);
  if (url.pathname.endsWith('/settings')) url.pathname += '/';
  return new URL('./', url);
}

export function buildOverlayUrl(pageUrl, values) {
  const url = new URL('../', settingsDirectoryUrl(pageUrl));
  const channel = typeof values.channel === 'string'
    ? values.channel.trim().replace(/^@/, '').trim()
    : '';
  if (channel) url.searchParams.set('channel', channel);
  if (values.style === 'text') url.searchParams.set('style', 'text');
  for (const [key, value] of themeParams(values)) url.searchParams.set(key, value);
  return url.href;
}

export function buildPreviewUrl(pageUrl, values) {
  const url = new URL('./preview.html', settingsDirectoryUrl(pageUrl));
  if (values.style === 'text') url.searchParams.set('style', 'text');
  for (const [key, value] of themeParams(values)) url.searchParams.set(key, value);
  return url.href;
}

function bootstrapSettings(windowRoot = window, documentRoot = document) {
  const element = (id) => documentRoot.getElementById(id);
  const controls = {
    channel: element('channel'),
    styleDefault: element('style-default'),
    styleText: element('style-text'),
    accent: element('accent'),
    background: element('background'),
    text: element('text'),
    font: element('font'),
    surface: element('surface'),
    progress: element('progress-style'),
  };
  const output = element('overlay-url');
  const preview = element('preview-frame');
  const openOverlay = element('open-overlay');
  const copyButton = element('copy-url');
  const copyStatus = element('copy-status');
  const form = element('settings-form');
  const colorMixer = setupColorMixer({ documentRoot, windowRoot, controls });

  function values() {
    return {
      channel: controls.channel.value,
      style: controls.styleText.checked ? 'text' : 'default',
      accent: controls.accent.value,
      background: controls.background.value,
      text: controls.text.value,
      font: controls.font.value,
      surface: controls.surface.value,
      progress: controls.progress.value,
    };
  }

  let previewTimer;
  function updatePreview(current = values()) {
    previewTimer = undefined;
    const previewUrl = buildPreviewUrl(windowRoot.location.href, current);
    if (preview.src !== previewUrl) preview.src = previewUrl;
  }

  function render(event) {
    const isSlider = event?.target.type === 'range';
    windowRoot.clearTimeout(previewTimer);
    if (isSlider && event.type === 'change') return updatePreview();

    const current = values();
    const overlayUrl = buildOverlayUrl(windowRoot.location.href, current);
    const hasChannel = new URL(overlayUrl).searchParams.has('channel');
    output.value = overlayUrl;
    copyButton.disabled = !hasChannel;
    openOverlay.href = overlayUrl;
    if (hasChannel) {
      openOverlay.removeAttribute('aria-disabled');
      openOverlay.tabIndex = 0;
    } else {
      openOverlay.setAttribute('aria-disabled', 'true');
      openOverlay.tabIndex = -1;
    }
    if (isSlider) previewTimer = windowRoot.setTimeout(updatePreview, 100);
    else updatePreview(current);
    for (const key of COLOR_KEYS) {
      const label = documentRoot.querySelector(`[data-color-value="${key}"]`);
      label.textContent = current[key].toUpperCase();
    }
    colorMixer.sync();
    copyStatus.textContent = '';
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('reset', () => {
    windowRoot.clearTimeout(previewTimer);
    windowRoot.setTimeout(() => {
      restoreThemeDefaults(controls);
      render();
    }, 0);
  });
  controls.surface.addEventListener('change', () => {
    if (controls.surface.value === 'light' && controls.text.value === DEFAULT_THEME.text) {
      controls.text.value = '#18131f';
    } else if (controls.surface.value !== 'light' && controls.text.value === '#18131f') {
      controls.text.value = DEFAULT_THEME.text;
    }
  });
  openOverlay.addEventListener('click', (event) => {
    if (openOverlay.getAttribute('aria-disabled') === 'true') event.preventDefault();
  });
  copyButton.addEventListener('click', async () => {
    try {
      await windowRoot.navigator.clipboard.writeText(output.value);
      copyStatus.textContent = 'Copied';
    } catch {
      output.focus();
      output.select();
      copyStatus.textContent = 'Select and copy the URL';
    }
  });
  render();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  bootstrapSettings();
}
