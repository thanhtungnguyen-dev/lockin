import assert from 'node:assert/strict';
import {
  capDpr,
  FrameStats,
  ParticlePool,
  QualityGovernor,
  VfxScheduler,
} from '../src/lib/vfx-engine.ts';

// ---------- fake clock ----------
function makeClock() {
  let t = 0;
  let pending = null;
  let nextHandle = 1;
  return {
    clock: {
      now: () => t,
      requestFrame: (cb) => {
        pending = cb;
        return nextHandle++;
      },
      cancelFrame: () => {
        pending = null;
      },
    },
    advance(ms) {
      t += ms;
    },
    get pending() {
      return pending;
    },
    /** Fire the pending rAF at now + frameMs. */
    frame(frameMs) {
      t += frameMs;
      const cb = pending;
      pending = null;
      if (cb) cb(t);
      return Boolean(cb);
    },
  };
}

// ---------- scheduler priorities ----------
{
  const c = makeClock();
  const s = new VfxScheduler(c.clock);
  const order = [];
  s.subscribe('background', () => order.push('background'));
  s.subscribe('celebration', () => order.push('celebration'));
  s.subscribe('pet', () => order.push('pet'));
  s.subscribe('scene', () => order.push('scene'));
  s.subscribe('overlay', () => order.push('overlay'));
  assert.ok(s.running, 'loop starts when the first subscriber arrives');
  c.frame(16);
  assert.deepEqual(order, ['celebration', 'overlay', 'pet', 'scene', 'background']);
}

// Only ONE rAF is ever pending no matter how many subscribers.
{
  const c = makeClock();
  let requests = 0;
  const clock = { ...c.clock, requestFrame: (cb) => { requests += 1; return c.clock.requestFrame(cb); } };
  const s = new VfxScheduler(clock);
  for (let i = 0; i < 8; i++) s.subscribe('scene', () => {});
  assert.equal(requests, 1, 'eight subscribers share a single rAF');
  c.frame(16);
  assert.equal(requests, 2);
}

// Subscribing from inside a frame callback must not fork a second rAF chain.
{
  const c = makeClock();
  let requests = 0;
  const clock = { ...c.clock, requestFrame: (cb) => { requests += 1; return c.clock.requestFrame(cb); } };
  const s = new VfxScheduler(clock);
  let added = false;
  s.subscribe('scene', () => {
    if (!added) {
      added = true;
      s.subscribe('celebration', () => {});
    }
  });
  c.frame(16);
  assert.equal(requests, 2, 'a subscribe during tick reuses the next-frame request');
  c.frame(16);
  assert.equal(requests, 3);
  assert.equal(s.snapshot().samples, 1, 'snapshot reports how many frame samples it holds');
}

// Work budget: when a high-priority effect spends the budget, background is deferred, never starved.
{
  const c = makeClock();
  const s = new VfxScheduler(c.clock);
  s.workBudgetMs = 10;
  let bgRuns = 0;
  let bgDt = 0;
  s.subscribe('celebration', () => c.advance(14));
  s.subscribe('background', (f) => { bgRuns += 1; bgDt = f.dt; });
  c.frame(16); // first frame: background deferred
  c.frame(16); // deferred again
  assert.equal(bgRuns, 0);
  c.frame(16); // maxSkips (2) reached -> must run
  assert.equal(bgRuns, 1, 'deferred subscriber runs after maxSkips');
  assert.ok(bgDt >= 1 / 60, 'deferred subscriber receives a positive dt');
}

// Pause / resume (hidden window, Exam mode) and unsubscribe stops the loop.
{
  const c = makeClock();
  const s = new VfxScheduler(c.clock);
  let runs = 0;
  const off = s.subscribe('scene', () => { runs += 1; });
  c.frame(16);
  s.setPaused('hidden', true);
  assert.equal(s.running, false, 'hidden pauses the loop');
  assert.equal(c.frame(16), false, 'no frame is pending while hidden');
  s.setPaused('exam', true);
  s.setPaused('hidden', false);
  assert.equal(s.running, false, 'exam keeps the loop paused');
  s.setPaused('exam', false);
  assert.equal(s.running, true);
  c.frame(16);
  assert.equal(runs, 2);
  off();
  assert.equal(s.running, false, 'last unsubscribe stops the loop');
}

// A throwing subscriber does not break the others.
{
  const c = makeClock();
  const s = new VfxScheduler(c.clock);
  let ok = 0;
  const origError = console.error;
  console.error = () => {};
  s.subscribe('overlay', () => { throw new Error('boom'); });
  s.subscribe('background', () => { ok += 1; });
  c.frame(16);
  console.error = origError;
  assert.equal(ok, 1);
}

// ---------- governor hysteresis ----------
{
  const g = new QualityGovernor();
  let now = 0;
  const feed = (ms, frames) => {
    let changes = 0;
    for (let i = 0; i < frames; i++) {
      now += ms;
      if (g.push(ms, now)) changes += 1;
    }
    return changes;
  };
  assert.equal(feed(16.7, 120), 0, 'steady 60 fps keeps level 0');
  assert.equal(g.level.level, 0);
  assert.equal(feed(24, 30), 1, 'a 30-frame average above 18 ms degrades once');
  assert.equal(g.level.level, 1);
  assert.equal(feed(24, 20), 0, 'needs a fresh 30-frame window + cooldown before degrading again');
  g.setLevel(1, now); // start the band test from a clean window
  // Hysteresis band (15-17 ms): never recovers, never degrades.
  assert.equal(feed(16.5, 600), 0, 'inside the hysteresis band the level holds');
  assert.equal(g.level.level, 1);
  // Short calm burst (< 5 s) does not recover.
  assert.equal(feed(10, 300), 0, '3 s of calm is not enough');
  // Long calm period recovers exactly one level.
  assert.equal(feed(10, 300), 1, 'after 5 s calm it recovers one level');
  assert.equal(g.level.level, 0);
  // Alternating jank must not make it flicker more than once per cooldown.
  let flips = 0;
  for (let k = 0; k < 20; k++) flips += feed(26, 15) + feed(9, 15);
  assert.ok(flips <= 3, `alternating load flips at most a few times (got ${flips})`);
  // Huge outliers (tab switch) are ignored.
  const before = g.level.level;
  feed(900, 40);
  assert.equal(g.level.level, before, 'frame gaps over 250 ms are ignored');
  // Locked governor never changes.
  g.setLevel(0, now);
  g.locked = true;
  assert.equal(feed(40, 200), 0, 'locked governor holds level 0');
}

// Scheduler emits quality changes from real frame intervals.
{
  const c = makeClock();
  const s = new VfxScheduler(c.clock);
  const levels = [];
  s.onQualityChange((q) => levels.push(q.level));
  s.subscribe('scene', () => {});
  for (let i = 0; i < 40; i++) c.frame(30);
  assert.deepEqual(levels, [1], 'slow frames trigger a single degrade step');
  assert.ok(s.quality.particleScale < 1 && s.quality.dprCap <= 1.5);
  s.setQualityLocked(true);
  assert.equal(s.quality.level, 0, 'override restores full quality');
}

// ---------- particle pool ----------
{
  const pool = new ParticlePool(4);
  const a = pool.spawn();
  const b = pool.spawn();
  pool.x[a] = 1;
  pool.x[b] = 2;
  pool.spawn();
  pool.spawn();
  assert.equal(pool.spawn(), -1, 'full pool refuses to allocate');
  pool.kill(a);
  assert.equal(pool.count, 3);
  assert.notEqual(pool.x[0], 1, 'killed slot is refilled from the tail');
  const xs = pool.x;
  for (let i = 0; i < 1000; i++) {
    const idx = pool.spawn();
    if (idx >= 0) pool.kill(idx);
  }
  assert.equal(pool.x, xs, 'pool never reallocates its typed arrays');
  pool.clear();
  assert.equal(pool.count, 0);
}

// ---------- stats + dpr ----------
{
  const st = new FrameStats(100);
  for (let i = 1; i <= 100; i++) st.push(i, i / 10);
  assert.equal(st.percentile(50), 50);
  assert.equal(st.percentile(95), 95);
  assert.equal(st.percentile(95, 'work'), 9.5);
  assert.equal(capDpr(3, 2), 2);
  assert.equal(capDpr(1.25, 2), 1.25);
  assert.equal(capDpr(2, 1.5), 1.5);
  assert.equal(capDpr(Number.NaN, 2), 1);
}

console.log('VFX engine scheduler priorities, budget deferral, pause gates, governor hysteresis, pooling passed');
