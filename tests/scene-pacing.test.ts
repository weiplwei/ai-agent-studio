import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IDLE_DELAY_MS,
  observeScenePace,
  paceSceneAnimations,
  runSceneFrames,
} from '../packages/web/src/studio/scene-pacing.js';
import {
  renderConfetti,
  renderWeather,
  type ConfettiPiece,
  type WeatherParticle,
} from '../packages/web/src/studio/atmosphere.js';

function mockDisplay() {
  const pendingFrames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  let refresh = 0;
  const requestFrame = vi.fn((callback: FrameRequestCallback) => {
    const id = ++nextFrame;
    pendingFrames.set(id, callback);
    return id;
  });
  vi.stubGlobal('requestAnimationFrame', requestFrame);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => pendingFrames.delete(id));
  return {
    requestFrame,
    advanceRefreshes(count: number) {
      for (let index = 0; index < count; index++) {
        const now = (++refresh * 1000) / 165;
        vi.advanceTimersByTime(Math.floor(now) - Math.floor(performance.now()));
        const callbacks = [...pendingFrames.values()];
        pendingFrames.clear();
        for (const callback of callbacks) callback(now);
      }
    },
  };
}

function createMockCtx(): CanvasRenderingContext2D {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('scene pacing and low-FPS particle stepping', () => {
  it('restarts the idle delay on input, switches to idle at 5s, and wakes immediately', () => {
    const change = vi.fn();
    const stop = observeScenePace(change);
    expect(change.mock.calls).toEqual([['active']]);

    vi.advanceTimersByTime(IDLE_DELAY_MS - 1000);
    window.dispatchEvent(new Event('pointermove'));
    vi.advanceTimersByTime(IDLE_DELAY_MS - 1);
    expect(change.mock.calls).toEqual([['active']]);
    vi.advanceTimersByTime(1);
    expect(change).toHaveBeenLastCalledWith('idle');

    window.dispatchEvent(new Event('keydown'));
    expect(change.mock.calls).toEqual([['active'], ['idle'], ['active']]);

    stop();
    expect(vi.getTimerCount()).toBe(0);
    setHidden(true);
    setHidden(false);
    vi.advanceTimersByTime(IDLE_DELAY_MS);
    expect(change).toHaveBeenCalledTimes(3);
  });

  it('cancels the idle timer while hidden and restarts it on visibility', () => {
    const change = vi.fn();
    const stop = observeScenePace(change);
    vi.advanceTimersByTime(IDLE_DELAY_MS - 1000);
    setHidden(true);
    expect(change).toHaveBeenLastCalledWith('hidden');
    expect(vi.getTimerCount()).toBe(0);

    window.dispatchEvent(new Event('wheel'));
    vi.advanceTimersByTime(IDLE_DELAY_MS * 2);
    expect(change.mock.calls).toEqual([['active'], ['hidden']]);

    setHidden(false);
    expect(change).toHaveBeenLastCalledWith('active');
    vi.advanceTimersByTime(IDLE_DELAY_MS - 1);
    expect(change).toHaveBeenLastCalledWith('active');
    vi.advanceTimersByTime(1);
    expect(change).toHaveBeenLastCalledWith('idle');
    stop();
  });

  it('throttles idle frames on a 165 Hz display and pauses completely when hidden', () => {
    const display = mockDisplay();
    const activeDraw = vi.fn();
    const stopActive = runSceneFrames('active', 60, activeDraw);
    display.advanceRefreshes(165);
    expect(activeDraw.mock.calls.length).toBeGreaterThan(45);
    expect(activeDraw.mock.calls.length).toBeLessThanOrEqual(61);
    stopActive();

    display.requestFrame.mockClear();
    const idleDraw = vi.fn();
    const stopIdle = runSceneFrames('idle', 60, idleDraw);
    display.advanceRefreshes(165);
    expect(idleDraw.mock.calls.length).toBeGreaterThan(10);
    expect(idleDraw.mock.calls.length).toBeLessThanOrEqual(16);
    expect(display.requestFrame.mock.calls.length).toBeLessThanOrEqual(16);
    stopIdle();
    expect(vi.getTimerCount()).toBe(0);

    display.requestFrame.mockClear();
    const hiddenDraw = vi.fn();
    const stopHidden = runSceneFrames('hidden', 60, hiddenDraw);
    display.advanceRefreshes(165);
    expect(hiddenDraw).not.toHaveBeenCalled();
    expect(display.requestFrame).not.toHaveBeenCalled();
    stopHidden();
  });

  it('freezes CSS animations while hidden and steps finite transitions while idle', () => {
    const display = mockDisplay();
    const anim = { playbackRate: 1, playState: 'running', currentTime: 120 };
    const paused = { playbackRate: 1, playState: 'paused', currentTime: 50 };
    const rootHidden = Object.assign(new EventTarget(), { getAnimations: () => [anim, paused] });
    const stopHidden = paceSceneAnimations(rootHidden as unknown as HTMLElement, 'hidden');
    paused.playState = 'running';
    display.advanceRefreshes(100);
    expect(anim).toMatchObject({ playbackRate: 0, currentTime: 120 });
    expect(paused).toMatchObject({ playbackRate: 0, currentTime: 50 });
    stopHidden?.();
    expect(anim).toMatchObject({ playbackRate: 1, currentTime: 120 });
    expect(paused).toMatchObject({ playbackRate: 1, currentTime: 50 });

    const animations: Partial<Animation>[] = [];
    vi.stubGlobal('Element', EventTarget);
    const rootIdle = Object.assign(new EventTarget(), { getAnimations: () => animations });
    const stopIdle = paceSceneAnimations(rootIdle as unknown as HTMLElement, 'idle');
    const transition = {
      playbackRate: 1,
      playState: 'running',
      currentTime: 0,
      effect: { getComputedTiming: () => ({ endTime: 500 }) },
    } as Animation;
    animations.push(transition);
    rootIdle.dispatchEvent(new Event('transitionrun'));
    display.advanceRefreshes(35);
    expect(transition.currentTime).toBeGreaterThan(100);
    expect(transition.playbackRate).toBe(0);
    display.advanceRefreshes(65);
    expect(transition.playbackRate).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    stopIdle?.();
  });

  it('keeps weather and confetti physics speed consistent at 15 FPS vs 60 FPS', () => {
    const ctx = createMockCtx();
    const rain60: WeatherParticle[] = [{ x: 300, y: 50, vx: -1, vy: 2, size: 3 }];
    const rain15: WeatherParticle[] = [{ x: 300, y: 50, vx: -1, vy: 2, size: 3 }];
    for (let i = 0; i < 4; i++) {
      renderWeather(ctx, 'rain', rain60, 800, 600, 1 / 60);
    }
    renderWeather(ctx, 'rain', rain15, 800, 600, 1 / 15);
    expect(rain15[0].x).toBeCloseTo(rain60[0].x, 5);
    expect(rain15[0].y).toBeCloseTo(rain60[0].y, 5);

    let conf60: ConfettiPiece[] = [{ x: 100, y: 100, vx: 3, vy: -2, color: '#E07A5F', life: 1 }];
    let conf15: ConfettiPiece[] = [{ x: 100, y: 100, vx: 3, vy: -2, color: '#E07A5F', life: 1 }];
    for (let i = 0; i < 4; i++) {
      conf60 = renderConfetti(ctx, conf60, 1 / 60);
    }
    conf15 = renderConfetti(ctx, conf15, 1 / 15);
    expect(conf15[0].x).toBeCloseTo(conf60[0].x, 5);
    expect(conf15[0].y).toBeCloseTo(conf60[0].y, 5);
    expect(conf15[0].vy).toBeCloseTo(conf60[0].vy, 5);
    expect(conf15[0].life).toBeCloseTo(conf60[0].life, 5);
  });
});
