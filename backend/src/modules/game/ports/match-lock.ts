export interface MatchLock {
  runExclusive<T>(matchId: string, action: () => Promise<T>): Promise<T>;
}
