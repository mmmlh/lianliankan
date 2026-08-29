export interface MatchmakingQueue {
  join(userId: string): Promise<string | null>;
  leave(userId: string): Promise<void>;
}
