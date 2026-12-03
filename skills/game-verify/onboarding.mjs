import { performance } from 'node:perf_hooks';

const need = (ok, message) => { if (!ok) throw new Error(`onboarding: ${message}`); };
const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
const integer = n => Number.isSafeInteger(n) && n > 0;
const text = s => typeof s === 'string' && s.trim().length > 0;

/** Derive completion milestones from measured scripted play, never from a guessed level count. */
export function unlockSchedule(model) {
  need(model?.schemaVersion === 1, 'expected model schemaVersion 1');
  need(integer(model.tutorialLevels), 'tutorialLevels must be a positive integer');
  need([4, 5].includes(model.tutorialLevels) || text(model.tutorialReason), 'explain the tuned tutorial length');
  need(text(model.measurement?.driver) && text(model.measurement?.profile), 'name the measurement driver and profile');
  need(model.measurement?.clock === 'browser-monotonic', 'measurement clock must be browser-monotonic');
  need(Array.isArray(model.levels) && model.levels.length >= model.tutorialLevels, 'missing measured tutorial levels');
  let elapsed = 0;
  const levels = model.levels.map((row, i) => {
    need(row?.level === i + 1 && positive(row.seconds) && integer(row.samples), `invalid measurement for level ${i + 1}`);
    elapsed += row.seconds;
    need(Number.isFinite(elapsed), 'measurement total overflow');
    return { level: row.level, seconds: elapsed };
  });
  need(Array.isArray(model.features), 'features must list every optional feature');
  need(model.features.length > 0 || text(model.noFeaturesReason), 'explain why there are no optional features');
  const names = new Set(), milestones = new Set();
  let previousTarget = 0;
  return model.features.map(feature => {
    need(text(feature?.id) && !names.has(feature.id), 'feature ids must be unique');
    names.add(feature.id);
    need(positive(feature.targetSeconds) && feature.targetSeconds > previousTarget, 'feature targets must increase');
    previousTarget = feature.targetSeconds;
    const row = levels.find(row => row.level >= model.tutorialLevels && row.seconds >= feature.targetSeconds);
    need(row, `unmeasured horizon for ${feature.id}`);
    need(!milestones.has(row.level), `features collide at level ${row.level}; spread the targets`);
    milestones.add(row.level);
    need(feature.afterLevel === row.level, `${feature.id} must unlock after level ${row.level}`);
    return { id: feature.id, afterLevel: row.level, targetSeconds: feature.targetSeconds, measuredSeconds: row.seconds };
  });
}

/** Explicit runtime events are structural evidence. This does not classify pixels or screen text. */
export function assertOnboarding(model, events, { complete = true } = {}) {
  const schedule = unlockSchedule(model), errors = [];
  need(Array.isArray(events) && events.length > 0, 'missing runtime events');
  const fail = message => errors.push(message);
  let first = false, inventory = false, started = 0, completed = 0, active = false, time = -1, startAt;
  const guided = new Set(), unlocked = new Set(), durations = [];
  const types = new Set(['screen', 'inventory', 'start', 'guidance', 'complete', 'unlock']);
  for (const event of events) {
    need(event && types.has(event.type), 'unknown runtime event');
    need(typeof event.at === 'number' && Number.isFinite(event.at) && event.at >= 0 && event.at >= time, 'invalid event clock');
    time = event.at;
    if (event.type === 'screen') {
      need(['loading', 'credit', 'tutorial', 'play', 'transition', 'menu', 'offer'].includes(event.screen), 'unknown screen category');
      if (!first && ['loading', 'credit'].includes(event.screen)) {
        need(event.interactive === false, 'loading/credit must be noninteractive');
        continue;
      }
      if (!first) {
        first = true;
        if (event.screen !== 'tutorial' || event.level !== 1) fail('first game screen must be tutorial level 1');
      }
      if (completed < model.tutorialLevels && !['tutorial', 'play', 'transition'].includes(event.screen)) {
        fail(`${event.screen} before tutorial completion`);
      }
    } else if (event.type === 'inventory') {
      need(!inventory && !started, 'inventory must appear once before level 1 starts');
      need(Array.isArray(event.locked) && Array.isArray(event.unlocked), 'missing initial feature inventory');
      const wanted = schedule.map(f => f.id).sort();
      need(JSON.stringify([...event.locked].sort()) === JSON.stringify(wanted) && event.unlocked.length === 0,
        'every optional feature must start locked');
      inventory = true;
    } else if (event.type === 'start') {
      need(first && inventory && !active && event.level === completed + 1, 'missing first screen/inventory or nonsequential level start');
      started = event.level; active = true; startAt = event.at;
    } else if (event.type === 'guidance') {
      need(active && event.level === started && text(event.step), 'guidance must name an active level and step');
      guided.add(event.level);
    } else if (event.type === 'complete') {
      need(active && event.level === started && event.level === completed + 1, 'nonsequential level completion');
      if (event.level <= model.tutorialLevels && !guided.has(event.level)) fail(`level ${event.level} has no guidance`);
      need(event.at > startAt, 'level duration must be positive');
      const seconds = (event.at - startAt) / 1000;
      const measured = model.levels[event.level - 1];
      need(measured && Math.abs(seconds - measured.seconds) <= measured.seconds * 0.25,
        `level ${event.level} timing drift; remeasure the model (observed ${seconds}s)`);
      durations.push({ level: event.level, seconds, samples: 1 });
      completed = event.level; active = false;
    } else if (event.type === 'unlock') {
      const feature = schedule.find(f => f.id === event.feature);
      need(feature && !unlocked.has(event.feature), 'unknown or duplicate feature unlock');
      if (active || completed !== feature.afterLevel) fail(`${event.feature} unlocked at the wrong completion milestone`);
      unlocked.add(event.feature);
    }
  }
  need(first && inventory && started >= 1, 'first guided level was not observed');
  if (complete) {
    if (completed < Math.max(model.tutorialLevels, ...schedule.map(f => f.afterLevel)) || active) fail('play ended before the required levels completed');
    for (const f of schedule) if (!unlocked.has(f.id)) fail(`${f.id} never unlocked`);
  }
  need(errors.length === 0, errors.join('; '));
  return { ok: true, checkedEvents: events.length, completedLevels: completed, levels: durations, schedule };
}

/** Caller supplies a browser and a real-input player. No installed user's storage is read or cleared. */
export async function playOnboarding({ browser, url, model, play, timeoutMs = 120000, contextOptions = {} }) {
  unlockSchedule(model);
  need(typeof play === 'function' && positive(timeoutMs) && timeoutMs <= 600000, 'invalid player or deadline');
  need(!('storageState' in contextOptions), 'fresh play cannot use storageState');
  let context, timer, expired = false;
  try {
    const work = async () => {
      const created = await browser.newContext({ ...contextOptions, storageState: { cookies: [], origins: [] }, serviceWorkers: 'block' });
      if (expired) { await created.close(); throw new Error('onboarding: context arrived after deadline'); }
      context = created;
      const page = await context.newPage(), events = [], pageErrors = [];
      // Count documents, not 'framenavigated': that event also fires for a same-page history entry
      // (history.pushState for the phone's back key, a hash change), which neither reloads nor leaves the game.
      let documents = 0;
      page.on('pageerror', error => pageErrors.push(error.message));
      await page.exposeBinding('__ongameRecordDocument', ({ frame }) => { if (frame === page.mainFrame()) documents++; });
      await page.exposeBinding('__ongameRecordOnboarding', ({ frame }, event) => {
        if (frame !== page.mainFrame()) { pageErrors.push('onboarding events from another frame'); return; }
        if (event?.type !== 'barrier') events.push(event);
      });
      await page.addInitScript(() => {
        // Init scripts run once in each new document: the first load, every reload and every move to another page.
        window.__ongameRecordDocument();
        window.addEventListener('ongame:onboarding', event => {
          window.__ongameRecordOnboarding({ ...event.detail, at: window.performance.now() });
        });
      });
      const start = performance.now();
      await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
      const remaining = () => Math.max(1, timeoutMs - (performance.now() - start));
      await page.waitForFunction(() => window.__game?.onboardingReady === true, null, { timeout: remaining() });
      // A binding round trip drains events emitted before the ready flag.
      await page.evaluate(() => window.__ongameRecordOnboarding({ type: 'barrier' }));
      assertOnboarding(model, events, { complete: false });
      await play(page);
      await page.evaluate(() => window.__ongameRecordOnboarding({ type: 'barrier' }));
      need(documents === 1, 'navigation/reload invalidates the run');
      need(pageErrors.length === 0, `page errors: ${pageErrors.join('; ')}`);
      return { ...assertOnboarding(model, events), events, measurement: model.measurement };
    };
    return await Promise.race([work(), new Promise((_, reject) => {
      timer = setTimeout(() => { expired = true; reject(new Error('onboarding: play deadline exceeded')); }, timeoutMs);
    })]);
  } finally {
    clearTimeout(timer);
    if (context) await context.close();
  }
}
