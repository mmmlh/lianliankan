import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMatchStatus, joinMatch, leaveMatch } from '../../src/api/game-api.js';
import { useMatchStore } from '../../src/stores/match-store.js';

vi.mock('../../src/api/game-api.js', () => ({
  getMatchStatus: vi.fn(),
  joinMatch: vi.fn(),
  leaveMatch: vi.fn(),
}));

describe('match store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
    vi.mocked(joinMatch).mockResolvedValue({ status: 'waiting' });
    vi.mocked(getMatchStatus).mockResolvedValue({ status: 'matched', roomId: 'room-1', matchId: 'match-1' });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('polls until the waiting player receives a match', async () => {
    const store = useMatchStore();

    await store.join('token-1');
    expect(store.status).toBe('waiting');

    await vi.advanceTimersByTimeAsync(1000);

    expect(getMatchStatus).toHaveBeenCalledWith('token-1');
    expect(store.status).toBe('matched');
    expect(store.roomId).toBe('room-1');
    expect(store.matchId).toBe('match-1');
  });

  it('stops polling when leaving matchmaking', async () => {
    const store = useMatchStore();

    await store.join('token-1');
    await store.leave('token-1');
    await vi.advanceTimersByTimeAsync(1000);

    expect(leaveMatch).toHaveBeenCalledWith('token-1');
    expect(getMatchStatus).not.toHaveBeenCalled();
    expect(store.status).toBe('idle');
  });

  it('restores an existing matched room after a page refresh', async () => {
    const store = useMatchStore();
    vi.mocked(getMatchStatus).mockResolvedValue({ status: 'matched', roomId: 'room-9', matchId: 'match-9' });

    await store.restore('token-1');

    expect(store.status).toBe('matched');
    expect(store.roomId).toBe('room-9');
    expect(store.matchId).toBe('match-9');
  });
});
