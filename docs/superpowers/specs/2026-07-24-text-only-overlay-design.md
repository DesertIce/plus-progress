# Text-Only Overlay Design

## Goal

Add an optional text-only presentation for OBS that shows the current monthly
point value over the configured goal. Preserve the existing overlay as the
default.

## URL contract

The existing `channel` query parameter remains required. A new
`style=text` query parameter selects the text-only presentation:

```text
https://desertice.github.io/plus-progress/?channel=somechannel&style=text
```

Missing or unsupported `style` values continue to use the existing responsive
overlay.

## Presentation

When valid current-month progress is available, text mode shows only the
formatted current and target values separated by a slash:

```text
52 / 100
```

The Browser Source background remains transparent. Text mode removes the
visible card, padding, border, texture, shadow, month, status copy, progress
rail, update time, and refresh button. It uses the existing score typography
and tabular numerals so values remain stable as they change.

Current points are not capped at the target. A completed goal may therefore
render as `115 / 100`.

## States and data flow

Text mode reuses the existing Twitch request, validation, cache, refresh, and
completion logic. It does not introduce a second endpoint or application.

Loading, missing-channel, unavailable-widget, unsupported-setting, and error
states render no visible content in text mode. A valid cached current-month
result remains valid progress and displays its numeric values without cached
status copy.

The normal overlay keeps its existing state messages and visual behavior.

## Accessibility

The visible text remains real DOM text. The score exposes an accessible
description in the form `52 of 100 points`, including when the current value
exceeds the target. Decorative and hidden progress elements do not remain in
the text-mode accessibility tree.

## Verification

Use Node's built-in test runner and add no dependencies. Tests cover:

- selecting text mode with `style=text`;
- retaining the default mode for missing or unsupported style values;
- showing only current value, slash, and target for live, completed, and cached
  progress;
- preserving uncapped completed values;
- rendering loading and every non-progress state blank;
- preserving all existing responsive-overlay behavior.
