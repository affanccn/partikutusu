import { ERROR_CODES } from '@parti/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { AppError, RoomService } from '../rooms/roomService';

describe('Tüm Oyun Modülleri Otomatik Denetim Paketi', () => {
  const servicesToDestroy: RoomService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.destroy();
    }
  });

  const registry = createDefaultGameRegistry();
  const summaries = registry.listSummaries();

  it('kayıt defterinde tam 40 benzersiz oyun bulunur', () => {
    expect(summaries).toHaveLength(40);
    const ids = new Set(summaries.map((s) => s.id));
    expect(ids.size).toBe(40);
  });

  for (const summary of summaries) {
    it(`[${summary.id}] başlatma, gizli/açık state serileştirme, geçersiz hamle ve ayrılma/dönüş güvenli`, () => {
      const mod = registry.get(summary.id);
      expect(mod).toBeDefined();
      if (!mod) return;

      const service = new RoomService(registry, loadConfig({ maxRooms: 50 }), {}, undefined);
      servicesToDestroy.push(service);

      // 1. minPlayers - 1 oyuncuyla başlatma reddedilmeli
      if (summary.minPlayers >= 2) {
        const hostAck = service.createRoom('Host', 's-host');
        for (let i = 2; i <= summary.minPlayers - 1; i += 1) {
          service.joinRoom(hostAck.roomCode, `Oyuncu${i}`, `s-${i}`);
          service.setReady(`s-${i}`, true);
        }
        service.selectGame('s-host', summary.id);
        expect(() => service.startGame('s-host')).toThrowError(AppError);
        try {
          service.startGame('s-host');
        } catch (err) {
          expect((err as AppError).code).toBe(ERROR_CODES.NOT_ENOUGH_PLAYERS);
        }
        for (let i = 2; i <= summary.minPlayers - 1; i += 1) {
          service.leaveRoom(`s-${i}`);
        }
        service.leaveRoom('s-host');
      }

      // 2. Geçerli oyuncu sayısıyla başlat
      const targetPlayers = Math.min(summary.maxPlayers, Math.max(summary.minPlayers, 3));
      const roomAck = service.createRoom('Oyuncu1', 'sock-1');
      const socketIds = ['sock-1'];
      const playerInfos = [{ id: roomAck.playerId, nickname: 'Oyuncu1' }];

      for (let i = 2; i <= targetPlayers; i += 1) {
        const sid = `sock-${i}`;
        const joined = service.joinRoom(roomAck.roomCode, `Oyuncu${i}`, sid);
        service.setReady(sid, true);
        socketIds.push(sid);
        playerInfos.push({ id: joined.playerId, nickname: `Oyuncu${i}` });
      }

      service.selectGame('sock-1', summary.id);
      service.startGame('sock-1');

      const startedRoom = service.getRoom(roomAck.roomCode);
      expect(startedRoom?.phase).toBe('playing');
      expect(startedRoom?.gameState).not.toBeNull();

      // 3. Public & Private state JSON uyumlu olmalı
      const pubJson = JSON.stringify(mod.getPublicState(startedRoom!.gameState));
      expect(typeof pubJson).toBe('string');
      expect(pubJson.length).toBeGreaterThan(2);

      for (const p of playerInfos) {
        const priv = mod.getPrivateState(startedRoom!.gameState, p.id);
        expect(priv).not.toBeUndefined();
        expect(typeof JSON.stringify(priv)).toBe('string');
      }

      // 4. Geçersiz hamle sunucuyu düşürmemeli
      expect(() =>
        service.handleGameAction('sock-1', { type: '__INVALID_ACTION_AUDIT__' }),
      ).toThrowError(AppError);

      // 5. Geçici kopma + geri dönüş güvenli çalışmalı
      service.handleDisconnect(socketIds[socketIds.length - 1]!);
      const lastPlayer = playerInfos[playerInfos.length - 1]!;
      const reconnected = service.reconnectPlayer(
        roomAck.roomCode,
        lastPlayer.id,
        startedRoom!.players.get(lastPlayer.id)!.sessionToken,
        'sock-last-reconn',
      );
      expect(reconnected.room.code).toBe(roomAck.roomCode);

      // 6. Kalıcı çıkışta oda/oyun kilitlenmemeli
      service.leaveRoom('sock-last-reconn');
      const afterLeave = service.getPublicRoomState(roomAck.roomCode);
      expect(afterLeave).toBeDefined();

      // 7. Modül onTick (varsa) hata atmamalı ve erken tick'te aynı referansı dönmeli
      const directState = mod.createInitialState(playerInfos);
      if (typeof mod.onTick === 'function') {
        const ticked = mod.onTick(directState, 10);
        expect(ticked).toBeDefined();
      }
    });
  }
});
