import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_THEME,
  applyTheme,
  normalizeThemeColor,
  readThemeParams,
  themeStyleProperties,
} from '../site/theme.js';

test('theme colors normalize six-digit hex values with or without a leading hash', () => {
  assert.equal(normalizeThemeColor('#00E5ff'), '#00e5ff');
  assert.equal(normalizeThemeColor('00E5ff'), '#00e5ff');
  for (const value of [null, '', 'red', '#123', '#12345678', ' #123456', 'url(example)']) {
    assert.equal(normalizeThemeColor(value), null);
  }
});

test('theme params retain only supported valid colors', () => {
  const params = new URLSearchParams(
    'accent=00E5FF&background=%23071924&text=white&font=mono&surface=transparent&progress=minimal&unknown=%23ffffff',
  );

  assert.deepEqual(readThemeParams(params), {
    accent: '#00e5ff',
    background: '#071924',
    font: 'mono',
    progress: 'minimal',
    surface: 'transparent',
  });
});

test('theme properties recolor the complete accent, surface, and text treatment', () => {
  const properties = themeStyleProperties({
    accent: '#00e5ff',
    background: '#071924',
    text: '#ffffff',
  });

  assert.equal(properties['--plus-color-accent'], '#00e5ff');
  assert.match(properties['--plus-progress-fill-background'], /#00e5ff/);
  assert.match(properties['--plus-constrained-progress-background'], /#00e5ff/);
  assert.match(properties['--plus-card-background'], /#071924/);
  assert.equal(properties['--plus-color-text'], '#ffffff');
  assert.match(properties['--plus-color-muted'], /#ffffff/);
});

test('preset properties keep current defaults implicit and constrain accepted values', () => {
  assert.deepEqual(
    readThemeParams(new URLSearchParams('font=rounded&surface=light&progress=solid')),
    { font: 'rounded', progress: 'solid', surface: 'light' },
  );
  assert.deepEqual(
    readThemeParams(new URLSearchParams('font=custom&surface=glass&progress=neon')),
    {},
  );

  const light = themeStyleProperties({ surface: 'light' });
  assert.match(light['--plus-card-background'], /white/);
  assert.equal(light['--plus-color-text'], '#18131f');

  const transparent = themeStyleProperties({ surface: 'transparent' });
  assert.equal(transparent['--plus-card-background'], 'transparent');
  assert.equal(transparent['--plus-card-border'], '0');

  const minimal = themeStyleProperties({ progress: 'minimal' });
  assert.equal(minimal['--plus-progress-ticks'], 'none');
  assert.equal(minimal['--plus-portrait-progress-ticks'], 'none');
  assert.equal(minimal['--plus-progress-fill-shadow'], 'none');
  assert.equal(minimal['--plus-progress-fill-completed-background'], 'var(--plus-color-success)');
  assert.equal(minimal['--plus-progress-fill-completed-shadow'], 'none');
  assert.match(minimal['--plus-constrained-progress-completed-background'], /--plus-color-success/);

  const rounded = themeStyleProperties({ font: 'rounded' });
  assert.match(rounded['--plus-font-family'], /ui-rounded/);
});

test('applying an empty theme leaves stylesheet defaults untouched', () => {
  const values = {};
  const element = { style: { setProperty(name, value) { values[name] = value; } } };

  applyTheme(element, {});
  assert.deepEqual(values, {});

  applyTheme(element, DEFAULT_THEME);
  assert.deepEqual(values, {});
});

test('explicit default query values preserve the original stylesheet defaults', () => {
  const params = new URLSearchParams(
    'accent=%23a970ff&background=%23181521&text=%23f7f5ff&font=system&surface=dark&progress=gradient',
  );

  const theme = readThemeParams(params);
  assert.deepEqual(theme, DEFAULT_THEME);
  assert.deepEqual(themeStyleProperties(theme), {});
});

test('explicit default text remains selectable on a light surface', () => {
  const theme = readThemeParams(
    new URLSearchParams('surface=light&text=%23f7f5ff'),
  );
  const properties = themeStyleProperties(theme);

  assert.equal(properties['--plus-color-text'], '#f7f5ff');
  assert.equal(properties['--plus-color-muted'], '#b8b2c8');
});
