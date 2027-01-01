import { act, render } from '@testing-library/react';
import { IDLE_NOTICE_KEY, takeIdleNotice, useIdleLogout } from '@/hooks/useIdleLogout';

function Probe({ onIdle, minutes = 60, enabled = true }: { onIdle: () => void; minutes?: number; enabled?: boolean }) {
  useIdleLogout(enabled, minutes, onIdle);
  return null;
}

describe('signing out after an hour without activity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T10:00:00Z'));
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('signs out after an hour untouched, and leaves a notice for the log-in screen', () => {
    const onIdle = vi.fn();
    render(<Probe onIdle={onIdle} />);
    act(() => { vi.advanceTimersByTime(59 * 60_000); });
    expect(onIdle).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(90_000); });
    expect(onIdle).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(IDLE_NOTICE_KEY)).toBe('1');
    expect(takeIdleNotice()).toBe(true);
    expect(takeIdleNotice()).toBe(false);
    // Only once, not on every later check.
    act(() => { vi.advanceTimersByTime(10 * 60_000); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('stays signed in while you use the app', () => {
    const onIdle = vi.fn();
    render(<Probe onIdle={onIdle} />);
    for (let i = 0; i < 6; i++) {
      act(() => { vi.advanceTimersByTime(40 * 60_000); });
      act(() => { window.dispatchEvent(new Event('keydown')); });
    }
    expect(onIdle).not.toHaveBeenCalled();
  });

  it('counts activity in another tab of the app', () => {
    const onIdle = vi.fn();
    render(<Probe onIdle={onIdle} />);
    act(() => { vi.advanceTimersByTime(50 * 60_000); });
    localStorage.setItem('paisatrack:last-active', String(Date.now()));
    act(() => { vi.advanceTimersByTime(30 * 60_000); });
    expect(onIdle).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(31 * 60_000); });
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('does nothing while signed out', () => {
    const onIdle = vi.fn();
    render(<Probe onIdle={onIdle} enabled={false} />);
    act(() => { vi.advanceTimersByTime(3 * 60 * 60_000); });
    expect(onIdle).not.toHaveBeenCalled();
  });
});
