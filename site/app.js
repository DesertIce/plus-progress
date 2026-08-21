import { fetchPlusProgram, resolveChannel, TwitchApiError } from './twitch-api.js';
import {
  ProgressDataError,
  cacheKeyForChannel,
  createProgressResult,
  normalizeChannel,
  parseCache,
  serializeCache,
} from './progress.js';
import { applyTheme, readThemeParams } from './theme.js';

const DEFAULT_REFRESH_INTERVAL = 600_000;
const SAFE_ERROR_MESSAGE = 'Progress is temporarily unavailable. Try again shortly.';

const MESSAGE_STATES = {
  loading: {
    title: 'Loading progress',
    body: 'Connecting to Twitch for the latest goal total.',
  },
  missing_channel: {
    title: 'Channel needed',
    body: 'Add ?channel=<twitch-login> to the Browser Source URL.',
  },
  channel_not_found: {
    title: 'Channel not found',
    body: 'Check the Twitch login in the Browser Source URL.',
  },
  widget_unavailable: {
    title: 'Goal not publicly shared',
    body: 'The broadcaster may need to enable and publicly share their monthly goal.',
  },
  plus_status_null: {
    title: 'Goal unavailable',
    body: 'The broadcaster may need to enable and publicly share their monthly goal.',
  },
  unknown_widget_setting: {
    title: 'Goal setting unsupported',
    body: 'This channel uses a goal setting this overlay does not recognize.',
  },
  error: {
    title: 'Progress unavailable',
    body: SAFE_ERROR_MESSAGE,
  },
};

export function normalizeDisplayStyle(value) {
  return value === 'text' ? 'text' : 'default';
}

export function formatUtcMonth(year, month) {
  return new Intl.DateTimeFormat('en', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatUpdatedAt(value, now = new Date()) {
  const elapsedMinutes = Math.max(
    0,
    Math.floor((new Date(now).getTime() - new Date(value).getTime()) / 60_000),
  );
  if (elapsedMinutes === 0) return 'Updated just now';
  const relative = new Intl.RelativeTimeFormat('en', { numeric: 'always' })
    .format(-elapsedMinutes, 'minute');
  return `Updated ${relative}`;
}

function formatPoints(value) {
  return new Intl.NumberFormat('en').format(value);
}

function formatGoalDistance(data) {
  const remaining = Math.max(0, data.target - data.points);
  const unit = remaining === 1 ? 'point' : 'points';
  return `${formatPoints(remaining)} ${unit} to goal`;
}

export function createDomRenderer(documentRoot = document, {
  displayStyle = 'default',
  now = () => new Date(),
  scheduleRelativeUpdate = (callback, delay) => globalThis.setInterval(callback, delay),
  cancelRelativeUpdate = (timer) => globalThis.clearInterval(timer),
} = {}) {
  const style = normalizeDisplayStyle(displayStyle);
  const isText = style === 'text';
  const element = (id) => documentRoot.getElementById(id);
  const elements = {
    overlay: element('overlay'),
    progressView: element('progress-view'),
    messageView: element('message-view'),
    monthLabel: element('month-label'),
    score: element('score'),
    pointsCurrent: element('points-current'),
    pointsTarget: element('points-target'),
    progressRail: element('progress-rail'),
    statusText: element('status-text'),
    updatedText: element('updated-text'),
    messageTitle: element('message-title'),
    messageBody: element('message-body'),
    refreshButton: element('refresh-button'),
  };
  elements.overlay.dataset.style = style;
  elements.overlay.hidden = isText;
  let fetchedAt = null;
  let relativeUpdateTimer = null;

  function updateRelativeTime() {
    if (fetchedAt === null) return;
    elements.updatedText.textContent = formatUpdatedAt(fetchedAt, now());
  }

  function startRelativeUpdates() {
    if (relativeUpdateTimer !== null) return;
    relativeUpdateTimer = scheduleRelativeUpdate(updateRelativeTime, 60_000);
  }

  function stopRelativeUpdates() {
    if (relativeUpdateTimer === null) return;
    cancelRelativeUpdate(relativeUpdateTimer);
    relativeUpdateTimer = null;
  }

  function render(state) {
    const hasProgress = ['success', 'completed', 'stale'].includes(state.kind);
    elements.overlay.dataset.state = state.kind;
    elements.overlay.hidden = isText && !hasProgress;
    elements.progressView.hidden = !hasProgress;
    elements.messageView.hidden = hasProgress;
    elements.refreshButton.hidden = isText || !state.canRefresh;

    if (hasProgress) {
      const { data } = state;
      const displayedNow = Math.min(data.points, data.target);
      const scoreLabel = `${formatPoints(data.points)} of ${formatPoints(data.target)} points`;
      elements.monthLabel.textContent = formatUtcMonth(data.year, data.month);
      elements.pointsCurrent.textContent = formatPoints(data.points);
      elements.pointsTarget.textContent = formatPoints(data.target);
      if (isText) elements.score.setAttribute('aria-label', scoreLabel);
      elements.overlay.style.setProperty('--progress', `${data.visualPercentage}%`);
      elements.progressRail.setAttribute('aria-valuemin', '0');
      elements.progressRail.setAttribute('aria-valuemax', data.target);
      elements.progressRail.setAttribute('aria-valuenow', displayedNow);
      elements.progressRail.setAttribute('aria-valuetext', scoreLabel);
      const fetchedAtChanged = fetchedAt !== data.fetchedAt;
      fetchedAt = data.fetchedAt;
      updateRelativeTime();
      if (fetchedAtChanged) stopRelativeUpdates();
      startRelativeUpdates();

      if (state.kind === 'completed') {
        elements.statusText.textContent = 'Target reached';
      } else if (state.kind === 'stale') {
        elements.statusText.textContent = data.points >= data.target
          ? 'Cached · target reached'
          : `Cached · ${formatGoalDistance(data)}`;
      } else {
        elements.statusText.textContent = formatGoalDistance(data);
      }
      return;
    }

    const copy = MESSAGE_STATES[state.kind] ?? MESSAGE_STATES.error;
    elements.messageTitle.textContent = copy.title;
    elements.messageBody.textContent = state.message || copy.body;
    fetchedAt = null;
    stopRelativeUpdates();
    elements.updatedText.textContent = '';
  }

  render.stop = stopRelativeUpdates;
  return render;
}

function readMatchingCache(storage, channel, now) {
  if (!storage) return null;
  try {
    const data = parseCache(storage.getItem(cacheKeyForChannel(channel)), channel);
    if (!data) return null;
    if (data.year !== now.getUTCFullYear() || data.month !== now.getUTCMonth() + 1) return null;
    return data;
  } catch {
    return null;
  }
}

function writeCache(storage, channel, data) {
  if (!storage) return;
  try {
    storage.setItem(cacheKeyForChannel(channel), serializeCache(channel, data));
  } catch {
    // Storage can be disabled in OBS; live progress should still render.
  }
}

export function createOverlayController({
  channel,
  api = { resolveChannel, fetchPlusProgram },
  storage = null,
  now = () => new Date(),
  render = () => {},
  schedule = globalThis.setTimeout,
  cancelSchedule = globalThis.clearTimeout,
  refreshInterval = DEFAULT_REFRESH_INTERVAL,
}) {
  const normalizedChannel = normalizeChannel(channel);
  let resolvedChannel;
  let inFlight = null;
  let timer = null;
  let stopped = false;

  async function loadProgress() {
    try {
      if (resolvedChannel === undefined) {
        resolvedChannel = await api.resolveChannel(normalizedChannel);
      }

      if (resolvedChannel === null) {
        render({ kind: 'channel_not_found', channel: normalizedChannel });
        return;
      }

      const plusStatus = await api.fetchPlusProgram(resolvedChannel.id);
      if (plusStatus === null) {
        render({ kind: 'plus_status_null', channel: normalizedChannel });
        return;
      }

      const program = plusStatus.partnerPlusProgram;
      if (program === null || program?.canShowWidget !== true) {
        render({ kind: 'widget_unavailable', channel: normalizedChannel });
        return;
      }

      const fetchedAt = now();
      const data = createProgressResult({ channel: normalizedChannel, program, now: fetchedAt });
      writeCache(storage, normalizedChannel, data);
      render({ kind: data.points >= data.target ? 'completed' : 'success', data });
    } catch (error) {
      if (error instanceof ProgressDataError && error.code === 'unsupported_widget_setting') {
        render({ kind: 'unknown_widget_setting', channel: normalizedChannel });
        return;
      }

      const currentTime = now();
      const cached = readMatchingCache(storage, normalizedChannel, currentTime);
      if (cached) {
        render({
          kind: 'stale',
          data: cached,
          message: error instanceof TwitchApiError ? error.message : SAFE_ERROR_MESSAGE,
          canRefresh: true,
        });
        return;
      }

      render({
        kind: 'error',
        message: error instanceof TwitchApiError ? error.message : SAFE_ERROR_MESSAGE,
        canRefresh: true,
      });
    }
  }

  function refresh() {
    if (!normalizedChannel) {
      render({ kind: 'missing_channel' });
      return Promise.resolve();
    }
    if (inFlight) return inFlight;

    inFlight = loadProgress().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  function scheduleNext() {
    if (stopped || timer !== null) return;
    timer = schedule(async () => {
      timer = null;
      await refresh();
      scheduleNext();
    }, refreshInterval);
  }

  async function start() {
    stopped = false;
    if (!normalizedChannel) {
      render({ kind: 'missing_channel' });
      return;
    }

    render({ kind: 'loading', channel: normalizedChannel });
    await refresh();
    scheduleNext();
  }

  function stop() {
    stopped = true;
    if (timer !== null) {
      cancelSchedule(timer);
      timer = null;
    }
  }

  return { start, refresh, stop };
}

export function bootstrapOverlay(windowRoot = window, documentRoot = document) {
  const params = new URLSearchParams(windowRoot.location.search);
  const overlay = documentRoot.getElementById('overlay');
  applyTheme(overlay, readThemeParams(params));
  const render = createDomRenderer(documentRoot, {
    displayStyle: normalizeDisplayStyle(params.get('style')),
  });
  let storage = null;
  try {
    storage = windowRoot.localStorage;
  } catch {
    // A restrictive Browser Source can disable storage without blocking live data.
  }

  const controller = createOverlayController({
    channel: params.get('channel') ?? '',
    storage,
    render,
  });

  documentRoot.getElementById('refresh-button').addEventListener('click', () => {
    void controller.refresh();
  });
  windowRoot.addEventListener('pagehide', () => {
    render.stop();
    controller.stop();
  }, { once: true });
  void controller.start();
  return controller;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  bootstrapOverlay();
}
