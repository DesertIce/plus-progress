# Twitch Plus Program Progress Overlay

A transparent OBS Browser Source that shows a broadcaster's publicly shared
Twitch Plus Program goal. It runs entirely in the browser and keeps the last
valid monthly value on screen during temporary Twitch outages.

It does not need Streamer.bot, a backend, OAuth, or any account credentials.

> [!WARNING]
> This overlay uses Twitch's undocumented and unsupported Plus Program GraphQL
> API. Twitch may change the endpoint, headers, operations, response fields, or
> browser access without notice. The Twitch-specific code is isolated as
> described in [Maintenance](#maintenance).

## Add it to OBS

1. Open the [overlay settings](https://desertice.github.io/plus-progress/settings/).
2. Enter the Twitch channel and choose the layout and colors.
3. Select **Copy URL**.
4. Add a **Browser** source in OBS and paste the URL.
5. Set the Browser Source resolution using the table below.

The page background is transparent. Leave **Custom CSS** empty for the default
design, or follow [Customize the overlay with OBS CSS](docs/customizing-with-obs-css.md)
to create a theme or adjust individual elements.

You can also build the URL by hand:

```text
https://desertice.github.io/plus-progress/?channel=<twitch-login>
```

The overlay trims the channel value, removes a leading `@`, and matches the
login without regard to case.

### Browser Source size

The Browser Source aspect ratio selects the composition. Choose a resolution
below, then scale and position the source within the OBS scene.

| Composition | Browser Source resolution | Result |
| --- | --- | --- |
| Horizontal | 800 × 140 | Score beside a marked goal ruler |
| Square | 300 × 300 | Compact information tile without a progress fill |
| Portrait | 300 × 600 | Full-height vertical goal spine |

At small sizes, the overlay simplifies itself to preserve readable text:

- Horizontal sources at `95px` high or less replace the rail with a
  progress-colored background.
- Portrait sources at `110px` wide or less do the same.
- Square sources at `139px` wide or high or less hide secondary metadata. They
  still do not show a progress fill.

Changing the scene-item scale does not reflow the overlay; only the Browser
Source resolution does.

### Text-only mode

Add `&style=text` for a transparent source that displays only the current value
and goal:

```text
https://desertice.github.io/plus-progress/?channel=somechannel&style=text
```

Text-only mode shows a value such as `52 / 100`. It stays blank while loading or
when neither live nor cached progress is available. Values above the goal remain
uncapped, so `115 / 100` appears as written.

### Branding parameters

The settings page adds only values that differ from the defaults. Its default
URL contains `channel` alone; text-only mode also adds `style=text`.

| Parameter | Accepted values | Default |
| --- | --- | --- |
| `accent` | Six-digit hex color; `#` optional | `#a970ff` |
| `background` | Six-digit hex color; `#` optional | `#181521` |
| `text` | Six-digit hex color; `#` optional | `#f7f5ff` |
| `font` | `system`, `rounded`, `serif`, or `mono` | `system` |
| `surface` | `dark`, `light`, or `transparent` | `dark` |
| `progress` | `gradient`, `solid`, or `minimal` | `gradient` |

To edit a URL manually, append parameters with `&`. Hex colors must contain six
digits. Omit the leading `#`, or encode it as `%23`:

```text
https://desertice.github.io/plus-progress/?channel=somechannel&accent=00e5ff&surface=transparent&font=rounded
```

Unsupported values are ignored, leaving that setting at its default.

## How it works

The overlay resolves the channel login to an ID once when the page loads. It
fetches Plus Program status immediately, then refreshes every 10 minutes.

- It selects the current period by UTC year and month, regardless of response
  order.
- A missing entry for the current month counts as `0` points.
- Twitch's `widgetSetting` selects the displayed L1 or L2 threshold. The
  broadcaster's `level` does not select the goal.
- Point totals may exceed the target, but the visual progress stops at 100%.
- **Updated** shows **just now** for the first minute, then counts minutes from
  the local fetch completion time. Twitch may return a null `updatedAt`.
- Requests time out after about 10 seconds, and a refresh cannot overlap one
  already in progress.

Only fully validated results are cached. Cache entries are versioned, keyed by
the normalized channel login, and limited to the current UTC month. If a later
request fails, the overlay shows the cached value, its successful update time,
and a cached-status message.

## Troubleshooting

### Channel needed

Add `?channel=<twitch-login>` to the URL. Use `&channel=<twitch-login>` if the
URL already has a query string.

### Channel not found

Use the channel's Twitch login, not a display name with spaces or a full Twitch
URL.

### Goal not publicly shared

The broadcaster may not be in the Plus Program, may have disabled the Plus
widget, or may still need to enable and publicly share the goal on Twitch.

### Stale value

Twitch could not be reached or returned an API error, so the overlay retained
the last valid value. The update time shows when that value was fetched. Select
**Refresh** to retry now; automatic refresh continues every 10 minutes.

### OBS shows an older deployment

Refresh the Browser Source cache. If that does not help, add or increment a
harmless cache-busting parameter:

```text
https://desertice.github.io/plus-progress/?channel=somechannel&v=2
```

## Run locally

Serve the `site/` directory from the project root:

```bash
python3 -m http.server 8080 --directory site
```

Then open:

```text
http://localhost:8080/?channel=<twitch-login>
```

A local HTTP server matches GitHub Pages and OBS more closely than opening
`site/index.html` directly.

## Test

Use Node.js 20 or newer. The project has no package dependencies to install.

```bash
npm test
```

The tests use Node's built-in test runner and mocked `fetch`, so Twitch does not
need to be online.

## Deploy a fork with GitHub Pages

1. In **Settings → Pages → Build and deployment → Source**, select
   **GitHub Actions**.
2. Push to `main`, or run **Deploy static overlay to Pages** from the Actions
   tab.
3. Wait for the `github-pages` environment deployment to finish.

The workflow tests the project and deploys only `site/`. If your deployment
branch is not `main`, update `.github/workflows/pages.yml`:

```yaml
branches: [main]
```

All assets use relative URLs, so the overlay works from a GitHub Pages project
subpath without extra configuration.

## Maintenance

All undocumented Twitch-specific behavior lives in
[`site/twitch-api.js`](site/twitch-api.js):

- Endpoint: `https://gql.twitch.tv/gql`
- Operations: `ChannelId` and `PartnerPlusPublicQuery`
- Header: the public Twitch web-client `Client-ID`
- Channel fields: `id`, `login`, and `displayName`
- Plus fields: `l1Threshold`, `l2Threshold`, `level`, `canShowWidget`,
  `subPoints`, and `widgetSetting`

If Twitch changes its private web API, update that module and its mocked tests
first. Do not add OAuth credentials as a workaround unless the architecture and
security model are intentionally redesigned.

## Privacy and security

- The overlay sends the configured public channel login to Twitch's GraphQL
  endpoint.
- It stores only normalized progress data in the local browser or OBS profile.
- Simple Analytics records aggregate page views. Clients without JavaScript use
  Simple Analytics' tracking-image fallback.
- The overlay loads no external fonts or other third-party runtime dependencies.
- It needs no OAuth token. Do not add client secrets, access tokens, or
  broadcaster credentials.
- The GitHub Pages source, workflow configuration, and public Twitch web-client
  ID are visible to anyone who can access the repository or site.

## License

MIT. See [`LICENSE`](LICENSE).
