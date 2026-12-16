import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  WHERE_IS_GAME_ID,
  WHERE_IS_LOCATIONS,
  WHERE_IS_REVEAL_DURATION_MS,
  type GamePlayerInfo,
  type WhereIsLocation,
} from '@parti/shared';
import { loadConfig } from '../config';
import { createDefaultGameRegistry } from '../games/registry';
import { createWhereIsGame, haversineKm, scoreWhereIsDistance } from '../games/whereIsGame';
import { RoomService } from '../rooms/roomService';

function makePlayers(count: number): GamePlayerInfo[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Oyuncu${i + 1}`,
  }));
}

const FIXED_LOCATIONS: WhereIsLocation[] = [
  {
    id: 't1',
    name: 'Anıtkabir',
    region: 'Ankara',
    category: 'Anıt',
    lat: 39.925,
    lng: 32.8369,
  },
  {
    id: 't2',
    name: 'Sümela Manastırı',
    region: 'Trabzon',
    category: 'Tarihi Miras',
    lat: 40.6901,
    lng: 39.6583,
  },
  {
    id: 't3',
    name: 'Salda Gölü',
    region: 'Burdur',
    category: 'Doğa',
    lat: 37.5478,
    lng: 29.6758,
  },
  {
    id: 't4',
    name: 'Efes Antik Kenti',
    region: 'İzmir',
    category: 'Antik Kent',
    lat: 37.9397,
    lng: 27.3414,
  },
  {
    id: 't5',
    name: 'Göbeklitepe',
    region: 'Şanlıurfa',
    category: 'Tarihi Miras',
    lat: 37.2232,
    lng: 38.9224,
  },
];

describe('Nerede? (where-is) birim testleri', () => {
  it('konum bankasında en az 40 Türkiye konumu ve Haversine puanlaması bulunur', () => {
    expect(WHERE_IS_LOCATIONS.length).toBeGreaterThanOrEqual(40);
    expect(haversineKm(39.925, 32.8369, 39.925, 32.8369)).toBe(0);
    expect(scoreWhereIsDistance(0)).toBe(1000);
    expect(scoreWhereIsDistance(300)).toBeLessThan(scoreWhereIsDistance(50));
  });

  it('PINNING aşamasında gizlilik, en yakın +100 bonusu ve zaman aşımı çalışır', () => {
    let clock = 1_000_000;
    const game = createWhereIsGame({
      nextInt: (min) => min,
      now: () => clock,
      locations: FIXED_LOCATIONS,
    });
    let state = game.createInitialState(makePlayers(2), {
      roundCount: 5,
      pinDurationSeconds: 20,
    });

    // PINNING sırasında targetLat/targetLng public state'e sızmaz
    const pubPin = game.getPublicState(state);
    expect(pubPin.reveal).toBeNull();
    expect(JSON.stringify(pubPin)).not.toContain('targetLat');
    expect(JSON.stringify(pubPin)).not.toContain('39.925');

    // Süre dolmadan aynı referans
    clock += 5_000;
    expect(game.onTick!(state, 5_000)).toBe(state);

    // p1 hedefe tam nokta bırakır, p2 uzağa bırakır -> erken REVEAL
    const target = state.locations[0]!;
    state = (
      game.handleAction(state, 'p1', {
        type: 'PLACE_PIN',
        lat: target.lat,
        lng: target.lng,
      }) as { ok: true; state: typeof state }
    ).state;
    // Diğer oyuncunun pin'i sızmaz
    expect(game.getPrivateState(state, 'p2')?.myPin).toBeNull();

    state = (
      game.handleAction(state, 'p2', {
        type: 'PLACE_PIN',
        lat: 36.2,
        lng: 27.0,
      }) as { ok: true; state: typeof state }
    ).state;

    expect(state.phase).toBe('REVEAL');
    expect(state.scores.p1).toBe(1100); // 1000 + 100 en yakın bonusu
    expect(state.scores.p2).toBeLessThan(500);

    // Kalan turları süreyle GAME_OVER'a ilerlet
    for (let r = 1; r < 5; r += 1) {
      clock += WHERE_IS_REVEAL_DURATION_MS;
      state = game.onTick!(state, WHERE_IS_REVEAL_DURATION_MS);
      expect(state.phase).toBe('PINNING');
      clock += 20_000;
      state = game.onTick!(state, 20_000);
      expect(state.phase).toBe('REVEAL');
    }

    clock += WHERE_IS_REVEAL_DURATION_MS;
    state = game.onTick!(state, WHERE_IS_REVEAL_DURATION_MS);
    expect(state.phase).toBe('GAME_OVER');
    expect(game.isFinished(state)).toBe(true);

    // Yetersiz oyuncuyla başlamaz
    const registry = createDefaultGameRegistry();
    const service = new RoomService(registry, loadConfig());
    service.createRoom('Ali', 's1');
    service.selectGame('s1', WHERE_IS_GAME_ID);
    expect(() => service.startGame('s1')).toThrowError(
      expect.objectContaining({ code: ERROR_CODES.NOT_ENOUGH_PLAYERS }),
    );
    service.destroy();
  });
});
