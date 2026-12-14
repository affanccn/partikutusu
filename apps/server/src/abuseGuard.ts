export interface AbuseGuardOptions {
  maxConnectionsPerIp: number;
  roomCreateMax: number;
  roomCreateWindowMs: number;
  failedJoinMax: number;
  failedJoinWindowMs: number;
}

export class AbuseGuard {
  private readonly maxConnectionsPerIp: number;
  private readonly roomCreateMax: number;
  private readonly roomCreateWindowMs: number;
  private readonly failedJoinMax: number;
  private readonly failedJoinWindowMs: number;

  private readonly connectionsByIp = new Map<string, number>();
  private readonly roomCreateByIp = new Map<string, number[]>();
  private readonly failedJoinsByIp = new Map<string, number[]>();

  constructor(options: AbuseGuardOptions) {
    this.maxConnectionsPerIp = Math.max(1, options.maxConnectionsPerIp);
    this.roomCreateMax = Math.max(1, options.roomCreateMax);
    this.roomCreateWindowMs = Math.max(1_000, options.roomCreateWindowMs);
    this.failedJoinMax = Math.max(1, options.failedJoinMax);
    this.failedJoinWindowMs = Math.max(1_000, options.failedJoinWindowMs);
  }

  onConnect(ip: string): boolean {
    const current = this.connectionsByIp.get(ip) ?? 0;
    if (current >= this.maxConnectionsPerIp) {
      return false;
    }
    this.connectionsByIp.set(ip, current + 1);
    return true;
  }

  onDisconnect(ip: string): void {
    const current = this.connectionsByIp.get(ip) ?? 0;
    if (current <= 1) {
      this.connectionsByIp.delete(ip);
      return;
    }
    this.connectionsByIp.set(ip, current - 1);
  }

  getConnectionCountForIp(ip: string): number {
    return this.connectionsByIp.get(ip) ?? 0;
  }

  consumeRoomCreate(ip: string, now: number = Date.now()): boolean {
    const cutoff = now - this.roomCreateWindowMs;
    const recent = (this.roomCreateByIp.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.roomCreateMax) {
      this.roomCreateByIp.set(ip, recent);
      return false;
    }
    recent.push(now);
    this.roomCreateByIp.set(ip, recent);
    this.pruneMapIfNeeded(this.roomCreateByIp, cutoff);
    return true;
  }

  isJoinBlocked(ip: string, now: number = Date.now()): boolean {
    const cutoff = now - this.failedJoinWindowMs;
    const recent = (this.failedJoinsByIp.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      this.failedJoinsByIp.delete(ip);
      return false;
    }
    this.failedJoinsByIp.set(ip, recent);
    return recent.length >= this.failedJoinMax;
  }

  recordFailedJoin(ip: string, now: number = Date.now()): void {
    const cutoff = now - this.failedJoinWindowMs;
    const recent = (this.failedJoinsByIp.get(ip) ?? []).filter((ts) => ts > cutoff);
    recent.push(now);
    this.failedJoinsByIp.set(ip, recent);
    this.pruneMapIfNeeded(this.failedJoinsByIp, cutoff);
  }

  private pruneMapIfNeeded(map: Map<string, number[]>, cutoff: number): void {
    if (map.size <= 1_000) {
      return;
    }
    for (const [key, timestamps] of map.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        map.delete(key);
      } else {
        map.set(key, fresh);
      }
    }
  }
}
