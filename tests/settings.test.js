import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  buildOverlayUrl,
  buildPreviewUrl,
  hexToHsl,
  hslToHex,
  restoreThemeDefaults,
} from '../site/settings/settings.js';

const [html, previewHtml, settingsSource] = await Promise.all([
  readFile(new URL('../site/settings/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../site/settings/preview.html', import.meta.url), 'utf8'),
  readFile(new URL('../site/settings/settings.js', import.meta.url), 'utf8'),
]);

test('settings page exposes channel, layout, color, preview, and URL controls', () => {
  for (const id of [
    'channel',
    'style-default',
    'style-text',
    'accent',
    'background',
    'text',
    'font',
    'surface',
    'progress-style',
    'preview-frame',
    'overlay-url',
    'copy-url',
    'open-overlay',
  ]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(previewHtml, /\.\.\/styles\.css/);
  assert.match(previewHtml, /id="overlay"/);
});

test('settings page uses the in-page color mixer instead of native color dialogs', () => {
  assert.doesNotMatch(html, /type="color"/);
  assert.match(html, /id="color-editor"/);
  assert.match(html, /id="color-hex"/);
  assert.match(html, /id="color-hue"[^>]*type="range"/);
  assert.match(html, /id="color-saturation"[^>]*type="range"/);
  assert.match(html, /id="color-lightness"[^>]*type="range"/);
  assert.equal((html.match(/data-color-key=/g) ?? []).length, 3);
});

test('color mixer converts between canonical hex and HSL without losing color values', () => {
  assert.deepEqual(hexToHsl('#ff0000'), { hue: 0, saturation: 100, lightness: 50 });
  assert.deepEqual(hexToHsl('00ff00'), { hue: 120, saturation: 100, lightness: 50 });
  assert.equal(hslToHex(240, 100, 50), '#0000ff');

  const currentAccent = hexToHsl('#a970ff');
  assert.equal(
    hslToHex(currentAccent.hue, currentAccent.saturation, currentAccent.lightness),
    '#a970ff',
  );
});

test('reset restores color controls after programmatic picker changes', () => {
  const controls = {
    accent: { value: '#00e5ff' },
    background: { value: '#ffffff' },
    text: { value: '#000000' },
  };

  restoreThemeDefaults(controls);

  assert.deepEqual(
    Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.value])),
    {
      accent: '#a970ff',
      background: '#181521',
      text: '#f7f5ff',
    },
  );
});

test('overlay URL builder works under a GitHub Pages project subpath', () => {
  const url = buildOverlayUrl(
    'https://desertice.github.io/plus-progress/settings/',
    {
      channel: '  @SomeChannel ',
      style: 'text',
      accent: '#00e5ff',
      background: '#071924',
      text: '#ffffff',
      font: 'mono',
      surface: 'transparent',
      progress: 'minimal',
    },
  );

  assert.equal(
    url,
    'https://desertice.github.io/plus-progress/?channel=SomeChannel&style=text&accent=%2300e5ff&background=%23071924&text=%23ffffff&font=mono&surface=transparent&progress=minimal',
  );
});

test('overlay URL builder omits defaults, invalid values, and empty channel', () => {
  assert.equal(
    buildOverlayUrl('http://localhost:8080/settings/', {
      channel: '   ',
      style: 'default',
      accent: '#a970ff',
      background: '#181521',
      text: 'white',
      font: 'system',
      surface: 'dark',
      progress: 'gradient',
    }),
    'http://localhost:8080/',
  );
});

test('light surface serializes an explicit default text color override', () => {
  assert.equal(
    buildOverlayUrl('http://localhost:8080/settings/', {
      surface: 'light',
      text: '#f7f5ff',
    }),
    'http://localhost:8080/?text=%23f7f5ff&surface=light',
  );
});

test('preview URL stays within settings and never includes the channel', () => {
  const url = buildPreviewUrl('http://localhost:8080/settings/', {
    channel: 'private-name-is-not-needed',
    style: 'text',
    accent: '#00e5ff',
      background: '#071924',
      text: '#ffffff',
      font: 'rounded',
      surface: 'light',
      progress: 'solid',
  });

  assert.equal(
    url,
    'http://localhost:8080/settings/preview.html?style=text&accent=%2300e5ff&background=%23071924&text=%23ffffff&font=rounded&surface=light&progress=solid',
  );
});

test('URL builders tolerate direct index and unslashed settings paths', () => {
  assert.equal(
    buildOverlayUrl('https://desertice.github.io/plus-progress/settings', {}),
    'https://desertice.github.io/plus-progress/',
  );
  assert.equal(
    buildOverlayUrl('https://desertice.github.io/plus-progress/settings/index.html', {}),
    'https://desertice.github.io/plus-progress/',
  );
  assert.equal(
    buildPreviewUrl('https://desertice.github.io/plus-progress/settings', {}),
    'https://desertice.github.io/plus-progress/settings/preview.html',
  );
  assert.equal(
    buildPreviewUrl('https://desertice.github.io/plus-progress/settings/index.html', {}),
    'https://desertice.github.io/plus-progress/settings/preview.html',
  );
});

test('open action keeps link semantics and blocks activation until a channel exists', () => {
  assert.match(html, /<a id="open-overlay"[^>]*href="\.\.\/"/);
  assert.match(settingsSource, /openOverlay\.setAttribute\('aria-disabled', 'true'\)/);
  assert.match(
    settingsSource,
    /openOverlay\.addEventListener\('click',[\s\S]*?if \(openOverlay\.getAttribute\('aria-disabled'\) === 'true'\) event\.preventDefault\(\)/,
  );
});

test('settings form prevents implicit Enter-key submission', () => {
  assert.match(
    settingsSource,
    /form\.addEventListener\('submit', \(event\) => event\.preventDefault\(\)\)/,
  );
});
