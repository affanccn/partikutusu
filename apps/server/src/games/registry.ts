import { getSharedGameMetadata, type GameModule, type GameSummary } from '@parti/shared';
import { bluffGame } from './bluffGame';
import { backroomsGame } from './backrooms';
import { bombGame } from './bombGame';
import { closestGame } from './closestGame';
import { delayGame } from './delayGame';
import { dialGame } from './dialGame';
import { drawGame } from './drawGame';
import { emojiGuessGame } from './emojiGuessGame';
import { eyeballGame } from './eyeballGame';
import { faucetGame } from './faucetGame';
import { flagCapitalGame } from './flagCapitalGame';
import { herdGame } from './herdGame';
import { higherLowerGame } from './higherLowerGame';
import { kingdomWarGame } from './kingdomWarGame';
import { mafiaGame } from './mafiaGame';
import { mangalaGame } from './mangalaGame';
import { nameCityGame } from './nameCityGame';
import { okey101Game } from './okey101Game';
import { oneCardGame } from './oneCardGame';
import { oneClueGame } from './oneClueGame';
import { oneTwoGame } from './oneTwoGame';
import { pirateIslandsGame } from './pirateIslandsGame';
import { pistiGame } from './pistiGame';
import { secretCounterGame } from './secretCounter';
import { skyDropGame } from './skyDropGame';
import { sortGame } from './sortGame';
import { spoonerismGame } from './spoonerismGame';
import { spyGame } from './spyGame';
import { storyChainGame } from './storyChainGame';
import { telephoneGame } from './telephoneGame';
import { thisOrThatGame } from './thisOrThatGame';
import { timingGame } from './timingGame';
import { turkishCheckersGame } from './turkishCheckersGame';
import { twoTruthsGame } from './twoTruthsGame';
import { waterFightGame } from './waterFightGame';
import { whereIsGame } from './whereIsGame';
import { whoAmIGame } from './whoAmIGame';
import { whoMostGame } from './whoMostGame';
import { whoSaidGame } from './whoSaidGame';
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
    return Array.from(this.modules.values()).map((mod) => {
      const meta = getSharedGameMetadata(mod.id);
      return {
        id: mod.id,
        name: mod.name,
        description: mod.description,
        minPlayers: mod.minPlayers,
        maxPlayers: mod.maxPlayers,
        tags: meta.tags,
        estimatedMinutes: meta.estimatedMinutes,
        matchFormat: mod.matchFormat ?? meta.matchFormat ?? 'all-players',
      };
    });
  }

  getDefaultGameId(): string {
    if (!this.defaultGameId) {
      throw new Error('Kayıtlı hiçbir oyun modülü bulunmuyor.');
    }
    return this.defaultGameId;
  }
}

export interface DefaultRegistryOptions {
  enableKingdomWar?: boolean;
  enablePirateIslands?: boolean;
}

export function createDefaultGameRegistry(options: DefaultRegistryOptions = {}): GameRegistry {
  const enableKingdomWar = options.enableKingdomWar ?? true;
  const enablePirateIslands = options.enablePirateIslands ?? true;
  const registry = new GameRegistry();
  registry.register(secretCounterGame);
  registry.register(spyGame);
  registry.register(bluffGame);
  registry.register(drawGame);
  registry.register(mafiaGame);
  registry.register(wordChainGame);
  registry.register(telephoneGame);
  registry.register(herdGame);
  registry.register(dialGame);
  registry.register(twoTruthsGame);
  registry.register(whoSaidGame);
  registry.register(closestGame);
  registry.register(sortGame);
  registry.register(delayGame);
  registry.register(spoonerismGame);
  registry.register(nameCityGame);
  registry.register(emojiGuessGame);
  registry.register(oneClueGame);
  registry.register(bombGame);
  registry.register(storyChainGame);
  registry.register(whoMostGame);
  registry.register(thisOrThatGame);
  registry.register(timingGame);
  registry.register(faucetGame);
  registry.register(oneTwoGame);
  registry.register(waterFightGame);
  registry.register(oneCardGame);
  registry.register(whereIsGame);
  registry.register(eyeballGame);
  registry.register(whoAmIGame);
  registry.register(higherLowerGame);
  registry.register(flagCapitalGame);
  registry.register(pistiGame);
  registry.register(mangalaGame);
  registry.register(turkishCheckersGame);
  registry.register(okey101Game);
  registry.register(backroomsGame);
  registry.register(skyDropGame);
  if (enableKingdomWar) {
    registry.register(kingdomWarGame);
  }
  if (enablePirateIslands) {
    registry.register(pirateIslandsGame);
  }
  return registry;
}
