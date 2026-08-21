import { normalizeThemeColor } from '../theme.js';

const COLOR_LABELS = Object.freeze({
  accent: 'Accent',
  background: 'Background',
  text: 'Text',
});

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, Number(value)));
}

export function hexToHsl(value) {
  const hex = normalizeThemeColor(value);
  if (hex === null) return null;

  const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  let hue = 0;

  if (delta !== 0) {
    if (maximum === red) hue = 60 * (((green - blue) / delta) % 6);
    if (maximum === green) hue = 60 * ((blue - red) / delta + 2);
    if (maximum === blue) hue = 60 * ((red - green) / delta + 4);
  }
  if (hue < 0) hue += 360;

  const saturation = delta === 0
    ? 0
    : delta / (1 - Math.abs(2 * lightness - 1));

  return {
    hue,
    saturation: saturation * 100,
    lightness: lightness * 100,
  };
}

export function hslToHex(hue, saturation, lightness) {
  const normalizedHue = ((Number(hue) % 360) + 360) % 360;
  const normalizedSaturation = clamp(saturation, 0, 100) / 100;
  const normalizedLightness = clamp(lightness, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * normalizedLightness - 1)) * normalizedSaturation;
  const segment = normalizedHue / 60;
  const secondary = chroma * (1 - Math.abs((segment % 2) - 1));
  const offset = normalizedLightness - chroma / 2;
  let channels;

  if (segment < 1) channels = [chroma, secondary, 0];
  else if (segment < 2) channels = [secondary, chroma, 0];
  else if (segment < 3) channels = [0, chroma, secondary];
  else if (segment < 4) channels = [0, secondary, chroma];
  else if (segment < 5) channels = [secondary, 0, chroma];
  else channels = [chroma, 0, secondary];

  return `#${channels
    .map((channel) => Math.round((channel + offset) * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

export function setupColorMixer({ documentRoot, windowRoot, controls }) {
  const editor = documentRoot.getElementById('color-editor');
  const editorHeading = documentRoot.getElementById('color-editor-heading');
  const editorSample = documentRoot.querySelector('[data-editor-sample]');
  const hexInput = documentRoot.getElementById('color-hex');
  const hueInput = documentRoot.getElementById('color-hue');
  const saturationInput = documentRoot.getElementById('color-saturation');
  const lightnessInput = documentRoot.getElementById('color-lightness');
  const hueOutput = documentRoot.getElementById('color-hue-value');
  const saturationOutput = documentRoot.getElementById('color-saturation-value');
  const lightnessOutput = documentRoot.getElementById('color-lightness-value');
  const triggers = [...documentRoot.querySelectorAll('[data-color-key]')];
  const presets = [...documentRoot.querySelectorAll('[data-preset-color]')];
  let activeKey = 'accent';
  let preserveEditorState = false;

  function currentHex() {
    return normalizeThemeColor(controls[activeKey].value);
  }

  function updatePickerAppearance(hex, color) {
    editor.style.setProperty('--picker-color', hex);
    editor.style.setProperty('--picker-hue', color.hue);
    editor.style.setProperty('--picker-saturation', `${color.saturation}%`);
    editorSample.style.backgroundColor = hex;
  }

  function sync() {
    for (const trigger of triggers) {
      const key = trigger.dataset.colorKey;
      const hex = normalizeThemeColor(controls[key].value);
      const isActive = key === activeKey;
      trigger.setAttribute('aria-pressed', String(isActive));
      trigger.closest('.color-field').classList.toggle('is-active', isActive);
      trigger.querySelector('[data-color-swatch]').style.backgroundColor = hex;
    }

    const hex = currentHex();
    const color = hexToHsl(hex);
    editorHeading.textContent = COLOR_LABELS[activeKey];
    hexInput.value = hex.toUpperCase();
    hexInput.removeAttribute('aria-invalid');
    if (!preserveEditorState) {
      hueInput.value = String(Math.round(color.hue));
      saturationInput.value = String(Math.round(color.saturation));
      lightnessInput.value = String(Math.round(color.lightness));
    }
    preserveEditorState = false;
    hueOutput.textContent = `${hueInput.value}°`;
    saturationOutput.textContent = `${saturationInput.value}%`;
    lightnessOutput.textContent = `${lightnessInput.value}%`;
    updatePickerAppearance(hex, {
      hue: Number(hueInput.value),
      saturation: Number(saturationInput.value),
    });

    for (const preset of presets) {
      preset.setAttribute(
        'aria-pressed',
        String(normalizeThemeColor(preset.dataset.presetColor) === hex),
      );
    }
  }

  function commit(hex, { preserveSliders = false } = {}) {
    preserveEditorState = preserveSliders;
    controls[activeKey].value = hex;
    controls[activeKey].dispatchEvent(new windowRoot.Event('input', { bubbles: true }));
  }

  for (const trigger of triggers) {
    trigger.addEventListener('click', () => {
      activeKey = trigger.dataset.colorKey;
      sync();
    });
  }

  for (const input of [hueInput, saturationInput, lightnessInput]) {
    input.addEventListener('input', () => {
      commit(
        hslToHex(hueInput.value, saturationInput.value, lightnessInput.value),
        { preserveSliders: true },
      );
    });
    input.addEventListener('change', (event) => event.stopPropagation());
  }

  hexInput.addEventListener('input', (event) => {
    event.stopPropagation();
    const hex = normalizeThemeColor(hexInput.value);
    if (hex === null) {
      hexInput.setAttribute('aria-invalid', 'true');
      return;
    }
    commit(hex);
  });
  hexInput.addEventListener('blur', () => {
    if (normalizeThemeColor(hexInput.value) === null) sync();
  });
  hexInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    sync();
    documentRoot.querySelector(`[data-color-key="${activeKey}"]`).focus();
  });

  for (const preset of presets) {
    preset.style.backgroundColor = preset.dataset.presetColor;
    preset.addEventListener('click', () => commit(normalizeThemeColor(preset.dataset.presetColor)));
  }

  sync();
  return { sync };
}
