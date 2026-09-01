export interface MatchmakingQueue {
  join(userId: string): Promise<string | null>;
  requeue(userId: string): Promise<void>;
  touch(userId: string): Promise<void>;
  leave(userId: string): Promise<void>;
}
