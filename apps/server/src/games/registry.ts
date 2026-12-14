import type { GameModule, GameSummary } from '@parti/shared';
import { bluffGame } from './bluffGame';
import { drawGame } from './drawGame';
import { mafiaGame } from './mafiaGame';
import { secretCounterGame } from './secretCounter';
import { spyGame } from './spyGame';
import { telephoneGame } from './telephoneGame';
import { wordChainGame } from './wordChain';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any, any, any, any>;

export class GameRegistry {
  private readonly modules = new Map<string, AnyGameModule>();
  private defaultGameId: string | null = null;

  register(module: AnyGameModule): void {
    this.modules.set(module.id, module);
    if (this.defaultGameId === null) {
      this.defaultGameId = module.id;
    }
  }

  get(gameId: string): AnyGameModule | undefined {
    return this.modules.get(gameId);
  }

  listSummaries(): GameSummary[] {
    return Array.from(this.modules.values()).map((mod) => ({
      id: mod.id,
      name: mod.name,
      description: mod.description,
      minPlayers: mod.minPlayers,
      maxPlayers: mod.maxPlayers,
    }));
  }

  getDefaultGameId(): string {
    if (!this.defaultGameId) {
      throw new Error('Kayıtlı hiçbir oyun modülü bulunmuyor.');
    }
    return this.defaultGameId;
  }
}

export function createDefaultGameRegistry(): GameRegistry {
  const registry = new GameRegistry();
  registry.register(secretCounterGame);
  registry.register(spyGame);
  registry.register(bluffGame);
  registry.register(drawGame);
  registry.register(mafiaGame);
  registry.register(wordChainGame);
  registry.register(telephoneGame);
  return registry;
}
