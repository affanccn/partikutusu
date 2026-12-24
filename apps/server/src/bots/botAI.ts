import {
  BACKROOMS_GAME_ID,
  BACKROOMS_MAP_SIZE,
  BLUFF_GAME_ID,
  BOMB_GAME_ID,
  CLOSEST_GAME_ID,
  DELAY_GAME_ID,
  DELAY_QUESTIONS,
  DIAL_GAME_ID,
  DRAW_GAME_ID,
  DRAW_WORDS,
  EMOJI_GUESS_GAME_ID,
  EMOJI_PUZZLES,
  EYEBALL_GAME_ID,
  FAUCET_GAME_ID,
  FLAG_CAPITAL_GAME_ID,
  HERD_GAME_ID,
  HIGHER_LOWER_GAME_ID,
  KINGDOM_WAR_ARENA_HILLS,
  KINGDOM_WAR_BARRACKS_LEVELS,
  KINGDOM_WAR_BARRACKS_MAX_LEVEL,
  KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL,
  KINGDOM_WAR_ECONOMY_BUILDING_SPECS,
  KINGDOM_WAR_ELITE_REQUIRED_BARRACKS,
  KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL,
  KINGDOM_WAR_EXPANSION_ZONES,
  KINGDOM_WAR_EXPANSION_ZONE_IDS,
  KINGDOM_WAR_FORMATION_PRESETS,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_SCOUT_COST_GOLD,
  KINGDOM_WAR_TECH_SPECS,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_TOWN_HALL_MAX_LEVEL,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_UNIT_TYPES,
  getKingdomWarUnitCost,
  MAFIA_GAME_ID,
  MANGALA_GAME_ID,
  NAME_CITY_GAME_ID,
  OKEY101_GAME_ID,
  ONE_CARD_COLORS,
  ONE_CARD_GAME_ID,
  ONE_CLUE_GAME_ID,
  ONE_CLUE_WORDS,
  ONE_TWO_GAME_ID,
  PIRATE_BUILDING_IDS,
  PIRATE_EXPEDITION_SPECS,
  PIRATE_HULL_IDS,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_ISLANDS_GAME_ID,
  PIRATE_MODULE_IDS,
  PIRATE_PLOT_BUILDING_IDS,
  PISTI_GAME_ID,
  getPirateBuildingBuildCost,
  getPirateBuildingUpgradeCost,
  getPirateHullCost,
  getPirateMaxWorkersForTavern,
  getPirateModuleCost,
  getPirateSpyCostGold,
  getPirateWorkerRecruitCostGold,
  SECRET_COUNTER_GAME_ID,
  SKY_DROP_FALL_OUT_Y,
  SKY_DROP_GAME_ID,
  SORT_GAME_ID,
  SPOONERISM_GAME_ID,
  SPOONERISM_ITEMS,
  SPY_GAME_ID,
  STORY_CHAIN_GAME_ID,
  TELEPHONE_GAME_ID,
  TELEPHONE_PROMPTS,
  THIS_OR_THAT_GAME_ID,
  TIMING_GAME_ID,
  TURKEY_MAP_BOUNDS,
  TURKISH_CHECKERS_GAME_ID,
  TWO_TRUTHS_GAME_ID,
  WATER_FIGHT_GAME_ID,
  WHERE_IS_GAME_ID,
  WHO_AM_I_CHARACTERS,
  WHO_AM_I_GAME_ID,
  WHO_MOST_GAME_ID,
  WHO_SAID_GAME_ID,
  WORD_CHAIN_GAME_ID,
  applySkyDropKnockback,
  chooseSkyDropBotInput,
  createBackroomsMaze,
  createLocalPhysicsBody,
  createSkyDropBotBrain,
  generateSkyDropTileKinds,
  isRealOkeyTile,
  stepLocalPlayerPhysics,
  type BackroomsPublicState,
  type BluffGamePrivateState,
  type BluffGamePublicState,
  type BombGamePrivateState,
  type BombGamePublicState,
  type ClosestGamePrivateState,
  type ClosestGamePublicState,
  type DelayGamePrivateState,
  type DelayGamePublicState,
  type DialGamePrivateState,
  type DialGamePublicState,
  type DrawGamePrivateState,
  type DrawGamePublicState,
  type EmojiGuessGamePrivateState,
  type EmojiGuessGamePublicState,
  type EyeballGamePrivateState,
  type EyeballGamePublicState,
  type FaucetGamePrivateState,
  type FaucetGamePublicState,
  type FlagCapitalPrivateState,
  type FlagCapitalPublicState,
  type HerdGamePrivateState,
  type HerdGamePublicState,
  type HigherLowerGamePrivateState,
  type HigherLowerGamePublicState,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type LocalPhysicsBody,
  type MafiaGamePrivateState,
  type MafiaGamePublicState,
  type MangalaPrivateState,
  type MangalaPublicState,
  type NameCityGamePrivateState,
  type NameCityGamePublicState,
  type Okey101PrivateState,
  type Okey101PublicState,
  type OneCardColor,
  type OneCardGamePrivateState,
  type OneCardGamePublicState,
  type OneClueGamePrivateState,
  type OneClueGamePublicState,
  type OneTwoGamePrivateState,
  type OneTwoGamePublicState,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PistiPrivateState,
  type PistiPublicState,
  type SecretCounterPrivateState,
  type SecretCounterPublicState,
  type SkyDropBotBrain,
  type SkyDropPublicState,
  type SkyDropTileKind,
  type SortGamePrivateState,
  type SortGamePublicState,
  type SpoonerismGamePrivateState,
  type SpoonerismGamePublicState,
  type SpyGamePrivateState,
  type SpyGamePublicState,
  type StoryChainGamePrivateState,
  type StoryChainGamePublicState,
  type TelephoneGamePrivateState,
  type TelephoneGamePublicState,
  type ThisOrThatGamePrivateState,
  type ThisOrThatGamePublicState,
  type TimingGamePrivateState,
  type TimingGamePublicState,
  type TurkishCheckersPrivateState,
  type TurkishCheckersPublicState,
  type TwoTruthsGamePrivateState,
  type TwoTruthsGamePublicState,
  type WaterFightGamePrivateState,
  type WaterFightGamePublicState,
  type WhereIsGamePrivateState,
  type WhereIsGamePublicState,
  type WhoAmIGamePrivateState,
  type WhoAmIGamePublicState,
  type WhoMostGamePrivateState,
  type WhoMostGamePublicState,
  type WhoSaidGamePrivateState,
  type WhoSaidGamePublicState,
  type WordChainPrivateState,
  type WordChainPublicState,
} from '@parti/shared';
import {
  BOT_BLUFF_LIES,
  BOT_DOODLE_TEMPLATES,
  BOT_NAME_CITY_BY_LETTER,
  BOT_ONE_CLUE_HINTS,
  BOT_STORY_SENTENCES,
  BOT_TURKISH_WORDS,
  BOT_TWO_TRUTHS_TRIOS,
  BOT_WHO_SAID_ANSWERS,
} from './botContent';

export interface BotDecisionContext {
  gameId: string;
  botId: string;
  publicState: unknown;
  privateState: unknown;
  now: number;
  memory: Map<string, unknown>;
  rng: () => number;
  fastMode?: boolean;
}

export type BotDecision =
  | { kind: 'action'; action: unknown }
  | { kind: 'stream'; payloads: unknown[]; thenAction?: unknown };

interface SkyDropBotMemory {
  roundNumber: number;
  seed: number;
  tileKinds: SkyDropTileKind[];
  body: LocalPhysicsBody;
  brain: SkyDropBotBrain;
  lastSimAt: number;
}

function pick<T>(items: readonly T[], rng: () => number): T | undefined {
  if (items.length === 0) {
    return undefined;
  }
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[idx];
}

function randBetween(min: number, max: number, rng: () => number): number {
  return min + rng() * (max - min);
}

function randInt(min: number, max: number, rng: () => number): number {
  return Math.floor(randBetween(min, max + 1, rng));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Her botun belirli bir faz/tur anahtarı için gerçekçi bir bekleme süresi (insan benzeri gecikme)
 * geçirmeden hamle yapmamasını sağlar. fastMode: true iken bekleme atlanır.
 */
function isReadyForKey(
  ctx: BotDecisionContext,
  key: string,
  minDelayMs: number,
  maxDelayMs: number,
): boolean {
  if (ctx.fastMode) {
    return true;
  }
  const memKey = `wait:${ctx.botId}:${key}`;
  let readyAt = ctx.memory.get(memKey) as number | undefined;
  if (readyAt === undefined) {
    readyAt = ctx.now + randBetween(minDelayMs, maxDelayMs, ctx.rng);
    ctx.memory.set(memKey, readyAt);
  }
  return ctx.now >= readyAt;
}

function nextAttempt(ctx: BotDecisionContext, key: string): number {
  const memKey = `att:${ctx.botId}:${key}`;
  const current = (ctx.memory.get(memKey) as number | undefined) ?? 0;
  ctx.memory.set(memKey, current + 1);
  return current;
}

function normalizeTrSimple(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/\u0307/g, '')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u');
}

export function decideBotDecision(ctx: BotDecisionContext): BotDecision | null {
  switch (ctx.gameId) {
    case SECRET_COUNTER_GAME_ID: {
      const pub = ctx.publicState as SecretCounterPublicState;
      const _priv = ctx.privateState as SecretCounterPrivateState | null;
      void _priv;
      if (pub.finished) return null;
      const stepKey = `sc:${pub.sharedCounter}`;
      if (!isReadyForKey(ctx, stepKey, 1_800, 3_600)) return null;
      return { kind: 'action', action: { type: 'INCREMENT' } };
    }

    case SPY_GAME_ID: {
      const pub = ctx.publicState as SpyGamePublicState;
      const priv = ctx.privateState as SpyGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'QUESTIONING' && pub.currentQuestionerId === ctx.botId) {
        const key = `spy:q:${pub.currentRound}:${pub.currentAnswererId ?? 'none'}`;
        if (!isReadyForKey(ctx, key, 1_600, 3_000)) return null;
        const targets = pub.players.filter(
          (p) =>
            p.id !== ctx.botId &&
            p.id !== pub.disallowedTargetIdForQuestioner &&
            !p.isRemoved &&
            p.isConnected,
        );
        const target = pick(targets, ctx.rng);
        if (!target) return null;
        // Bir sonraki soruda yeni gecikme oluşsun
        ctx.memory.delete(`wait:${ctx.botId}:${key}`);
        return { kind: 'action', action: { type: 'ASK_QUESTION', targetPlayerId: target.id } };
      }

      if (pub.phase === 'VOTING' && !priv.myVoteTargetId) {
        if (!isReadyForKey(ctx, `spy:v:${pub.currentRound}`, 900, 2_400)) return null;
        const candidates = pub.players.filter(
          (p) =>
            p.id !== ctx.botId &&
            !p.isRemoved &&
            (!priv.isSpy || !priv.fellowSpyIds.includes(p.id)),
        );
        const target = pick(candidates, ctx.rng);
        if (!target) return null;
        return { kind: 'action', action: { type: 'CAST_VOTE', targetPlayerId: target.id } };
      }

      if (pub.phase === 'GUESS' && pub.guessingSpyId === ctx.botId) {
        if (!isReadyForKey(ctx, `spy:g:${pub.currentRound}`, 1_200, 2_500)) return null;
        const loc = pick(pub.locations, ctx.rng);
        if (!loc) return null;
        return { kind: 'action', action: { type: 'SUBMIT_GUESS', location: loc } };
      }

      return null;
    }

    case BLUFF_GAME_ID: {
      const pub = ctx.publicState as BluffGamePublicState;
      const priv = ctx.privateState as BluffGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'WRITING' && !priv.hasSubmittedLie) {
        const key = `bluff:w:${pub.currentQuestionIndex}`;
        if (!isReadyForKey(ctx, key, 1_000, 2_800)) return null;
        const att = nextAttempt(ctx, key);
        const baseIdx = Math.floor(ctx.rng() * BOT_BLUFF_LIES.length);
        const text =
          att < BOT_BLUFF_LIES.length
            ? BOT_BLUFF_LIES[(baseIdx + att) % BOT_BLUFF_LIES.length]!
            : `Gizli Tahmin ${att + 1}`;
        return { kind: 'action', action: { type: 'SUBMIT_LIE', text } };
      }

      if (pub.phase === 'SELECTING' && !priv.mySelectedOptionId) {
        if (!isReadyForKey(ctx, `bluff:s:${pub.currentQuestionIndex}`, 900, 2_500)) return null;
        const options = pub.options.filter((o) => o.id !== priv.ownOptionId);
        const chosen = pick(options, ctx.rng);
        if (!chosen) return null;
        return { kind: 'action', action: { type: 'SELECT_ANSWER', optionId: chosen.id } };
      }

      return null;
    }

    case DRAW_GAME_ID: {
      const pub = ctx.publicState as DrawGamePublicState;
      const priv = ctx.privateState as DrawGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'WORD_PICK' && priv.isDrawer && priv.wordChoices.length > 0) {
        if (!isReadyForKey(ctx, `draw:pick:${pub.turnId}`, 700, 1_500)) return null;
        const word = pick(priv.wordChoices, ctx.rng);
        if (!word) return null;
        return { kind: 'action', action: { type: 'PICK_WORD', word } };
      }

      if (pub.phase === 'DRAWING') {
        if (priv.isDrawer) {
          const strokeKey = `draw:strokes:${ctx.botId}:${pub.turnId}`;
          const sentIdx = (ctx.memory.get(strokeKey) as number | undefined) ?? 0;
          const template = BOT_DOODLE_TEMPLATES[pub.turnId % BOT_DOODLE_TEMPLATES.length]!;
          if (sentIdx >= template.length) {
            return null;
          }
          if (!isReadyForKey(ctx, `draw:s:${pub.turnId}:${sentIdx}`, 700, 1_400)) {
            return null;
          }
          const stroke = template[sentIdx]!;
          const strokeId = `bot_${pub.turnId}_${sentIdx}`;
          ctx.memory.set(strokeKey, sentIdx + 1);
          return {
            kind: 'stream',
            payloads: [
              {
                type: 'STROKE_START',
                turnId: pub.turnId,
                strokeId,
                tool: 'pen',
                color: stroke.color,
                size: stroke.size,
                points: [...stroke.points],
              },
              {
                type: 'STROKE_END',
                turnId: pub.turnId,
                strokeId,
              },
            ],
          };
        }

        if (!priv.hasGuessed) {
          const guessIdxKey = `draw:gidx:${ctx.botId}:${pub.turnId}`;
          const attempt = (ctx.memory.get(guessIdxKey) as number | undefined) ?? 0;
          if (attempt >= 4) {
            return null;
          }
          if (!isReadyForKey(ctx, `draw:g:${pub.turnId}:${attempt}`, 2_600, 5_200)) {
            return null;
          }
          ctx.memory.set(guessIdxKey, attempt + 1);
          const categoryWords = pub.wordCategory
            ? DRAW_WORDS.filter((w) => w.category === pub.wordCategory)
            : DRAW_WORDS;
          const pool = categoryWords.length > 0 ? categoryWords : DRAW_WORDS;
          const entry = pick(pool, ctx.rng);
          if (!entry) return null;
          return { kind: 'action', action: { type: 'SUBMIT_GUESS', text: entry.word } };
        }
      }

      return null;
    }

    case MAFIA_GAME_ID: {
      const pub = ctx.publicState as MafiaGamePublicState;
      const priv = ctx.privateState as MafiaGamePrivateState | null;
      if (!priv || !priv.isAlive) return null;

      const alivePlayers = pub.players.filter((p) => p.isAlive && !p.isRemoved);

      if (pub.phase === 'NIGHT' && !priv.hasSubmittedNightAction) {
        if (!isReadyForKey(ctx, `mafia:n:${pub.dayNumber}`, 900, 2_200)) return null;
        if (priv.role === 'mafia') {
          const targets = alivePlayers.filter(
            (p) => p.id !== ctx.botId && !priv.fellowMafiaIds.includes(p.id),
          );
          const target = pick(targets, ctx.rng);
          if (!target) return null;
          return { kind: 'action', action: { type: 'NIGHT_KILL_VOTE', targetPlayerId: target.id } };
        }
        if (priv.role === 'doctor') {
          const targets = alivePlayers.filter((p) => p.id !== priv.lastProtectedPlayerId);
          const target = pick(targets.length > 0 ? targets : alivePlayers, ctx.rng);
          if (!target) return null;
          return { kind: 'action', action: { type: 'NIGHT_PROTECT', targetPlayerId: target.id } };
        }
        if (priv.role === 'detective') {
          const alreadyChecked = new Set(priv.investigations.map((i) => i.targetId));
          const fresh = alivePlayers.filter((p) => p.id !== ctx.botId && !alreadyChecked.has(p.id));
          const fallback = alivePlayers.filter((p) => p.id !== ctx.botId);
          const target = pick(fresh.length > 0 ? fresh : fallback, ctx.rng);
          if (!target) return null;
          return {
            kind: 'action',
            action: { type: 'NIGHT_INVESTIGATE', targetPlayerId: target.id },
          };
        }
        const dummy = pick(alivePlayers, ctx.rng);
        return {
          kind: 'action',
          action: { type: 'NIGHT_SLEEP', targetPlayerId: dummy?.id },
        };
      }

      if (pub.phase === 'DISCUSSION' && !priv.hasRequestedSkipVote && pub.skipVoteCount > 0) {
        if (!isReadyForKey(ctx, `mafia:skip:${pub.dayNumber}`, 400, 1_100)) return null;
        return { kind: 'action', action: { type: 'SKIP_TO_VOTE' } };
      }

      if (pub.phase === 'VOTING' && !priv.myDayVoteTargetId) {
        if (!isReadyForKey(ctx, `mafia:v:${pub.dayNumber}`, 900, 2_400)) return null;
        const confirmedMafia = priv.investigations.find(
          (inv) => inv.result === 'mafia' && alivePlayers.some((p) => p.id === inv.targetId),
        );
        if (confirmedMafia) {
          return {
            kind: 'action',
            action: { type: 'CAST_VOTE', targetPlayerId: confirmedMafia.targetId },
          };
        }
        const suspects = alivePlayers.filter(
          (p) =>
            p.id !== ctx.botId && (priv.role !== 'mafia' || !priv.fellowMafiaIds.includes(p.id)),
        );
        const target = pick(suspects, ctx.rng);
        if (!target) return null;
        return { kind: 'action', action: { type: 'CAST_VOTE', targetPlayerId: target.id } };
      }

      return null;
    }

    case WORD_CHAIN_GAME_ID: {
      const pub = ctx.publicState as WordChainPublicState;
      const priv = ctx.privateState as WordChainPrivateState | null;
      if (!priv || !priv.isAlive) return null;

      if (pub.phase === 'PLAYING' && pub.currentTurnPlayerId === ctx.botId) {
        if (!isReadyForKey(ctx, `wc:${pub.round}:${pub.totalWordCount}`, 1_100, 2_600)) return null;
        const used = new Set(pub.chain.map((e) => normalizeTrSimple(e.word)));
        const triedKey = `wc:tried:${ctx.botId}:${pub.round}`;
        const tried = (ctx.memory.get(triedKey) as Set<string> | undefined) ?? new Set<string>();
        const req = normalizeTrSimple(pub.requiredLetter);
        const matching = BOT_TURKISH_WORDS.filter((w) => {
          const norm = normalizeTrSimple(w);
          return norm.startsWith(req) && !used.has(norm) && !tried.has(norm);
        });
        const chosen = pick(matching, ctx.rng);
        if (!chosen) return null;
        tried.add(normalizeTrSimple(chosen));
        ctx.memory.set(triedKey, tried);
        return { kind: 'action', action: { type: 'SUBMIT_WORD', word: chosen } };
      }

      if (pub.phase === 'CHALLENGE_VOTE' && priv.isEligibleVoter && priv.myChallengeVote === null) {
        if (!isReadyForKey(ctx, `wc:cv:${pub.round}:${pub.totalWordCount}`, 600, 1_500)) {
          return null;
        }
        return {
          kind: 'action',
          action: { type: 'VOTE_CHALLENGE', vote: ctx.rng() < 0.75 ? 'valid' : 'invalid' },
        };
      }

      return null;
    }

    case TELEPHONE_GAME_ID: {
      const pub = ctx.publicState as TelephoneGamePublicState;
      const priv = ctx.privateState as TelephoneGamePrivateState | null;
      if (!priv || priv.isDone) return null;

      if (pub.phase === 'WRITE_FIRST' || pub.phase === 'GUESS') {
        if (!isReadyForKey(ctx, `tel:txt:${pub.stepId}`, 1_000, 2_500)) return null;
        const prompt = pick(TELEPHONE_PROMPTS, ctx.rng) ?? 'Kedi şemsiye taşıyor';
        return { kind: 'action', action: { type: 'SUBMIT_TEXT', text: prompt } };
      }

      if (pub.phase === 'DRAW') {
        if (!isReadyForKey(ctx, `tel:draw:${pub.stepId}`, 1_200, 2_600)) return null;
        const tplIdx = (pub.stepId + ctx.botId.charCodeAt(0)) % BOT_DOODLE_TEMPLATES.length;
        const template = BOT_DOODLE_TEMPLATES[tplIdx]!;
        const payloads: unknown[] = [];
        template.forEach((stroke, idx) => {
          const strokeId = `tbot_${pub.stepId}_${idx}`;
          payloads.push({
            type: 'STROKE_START',
            stepId: pub.stepId,
            strokeId,
            tool: 'pen',
            color: stroke.color,
            size: stroke.size,
            points: [...stroke.points],
          });
          payloads.push({
            type: 'STROKE_END',
            stepId: pub.stepId,
            strokeId,
          });
        });
        return {
          kind: 'stream',
          payloads,
          thenAction: { type: 'FINISH_DRAWING' },
        };
      }

      return null;
    }

    case HERD_GAME_ID: {
      const pub = ctx.publicState as HerdGamePublicState;
      const priv = ctx.privateState as HerdGamePrivateState | null;
      if (!priv || pub.phase !== 'CHOOSING' || priv.hasSubmitted || pub.options.length === 0) {
        return null;
      }
      if (!isReadyForKey(ctx, `herd:${pub.roundIndex}`, 700, 2_000)) return null;
      return {
        kind: 'action',
        action: { type: 'SELECT_OPTION', optionIndex: randInt(0, pub.options.length - 1, ctx.rng) },
      };
    }

    case DIAL_GAME_ID: {
      const pub = ctx.publicState as DialGamePublicState;
      const priv = ctx.privateState as DialGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'CLUE' && priv.isNarrator && !pub.clue) {
        if (!isReadyForKey(ctx, `dial:c:${pub.roundIndex}`, 900, 2_000)) return null;
        const target = priv.targetValue ?? 50;
        const word =
          target <= 20
            ? 'Dip'
            : target <= 40
              ? 'Az'
              : target <= 60
                ? 'Orta'
                : target <= 80
                  ? 'Çok'
                  : 'Zirve';
        return { kind: 'action', action: { type: 'SUBMIT_CLUE', clue: word } };
      }

      if (pub.phase === 'GUESSING' && !priv.isNarrator && !priv.hasLockedGuess) {
        if (!isReadyForKey(ctx, `dial:g:${pub.roundIndex}`, 900, 2_400)) return null;
        return {
          kind: 'action',
          action: { type: 'LOCK_GUESS', value: randInt(8, 92, ctx.rng) },
        };
      }

      return null;
    }

    case TWO_TRUTHS_GAME_ID: {
      const pub = ctx.publicState as TwoTruthsGamePublicState;
      const priv = ctx.privateState as TwoTruthsGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'WRITING' && !priv.hasSubmittedTrio) {
        if (!isReadyForKey(ctx, `tt:w`, 1_000, 2_600)) return null;
        const trio = pick(BOT_TWO_TRUTHS_TRIOS, ctx.rng) ?? BOT_TWO_TRUTHS_TRIOS[0]!;
        return {
          kind: 'action',
          action: {
            type: 'SUBMIT_TRIO',
            statements: [...trio.statements],
            lieIndex: trio.lieIndex,
          },
        };
      }

      if (
        pub.phase === 'VOTING' &&
        !priv.isCurrentAuthor &&
        !priv.myVotedStatementId &&
        pub.statements.length > 0
      ) {
        if (!isReadyForKey(ctx, `tt:v:${pub.turnIndex}`, 800, 2_200)) return null;
        const st = pick(pub.statements, ctx.rng);
        if (!st) return null;
        return { kind: 'action', action: { type: 'VOTE_LIE', statementId: st.id } };
      }

      return null;
    }

    case WHO_SAID_GAME_ID: {
      const pub = ctx.publicState as WhoSaidGamePublicState;
      const priv = ctx.privateState as WhoSaidGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'WRITING' && !priv.hasSubmittedAnswer) {
        if (!isReadyForKey(ctx, `ws:w:${pub.roundIndex}`, 1_000, 2_500)) return null;
        const text = pick(BOT_WHO_SAID_ANSWERS, ctx.rng) ?? 'Sabahları kahvesiz uyanamamak';
        return { kind: 'action', action: { type: 'SUBMIT_ANSWER', text } };
      }

      if (pub.phase === 'MATCHING' && !priv.hasSubmittedMatches) {
        if (!isReadyForKey(ctx, `ws:m:${pub.roundIndex}`, 1_000, 2_600)) return null;
        const answersToMatch = pub.answers.filter((a) => a.id !== priv.ownAnswerId);
        const authors = priv.ownAnswerId
          ? pub.candidateAuthors.filter((c) => c.id !== ctx.botId)
          : pub.candidateAuthors;
        if (answersToMatch.length === 0 || authors.length === 0) return null;
        const shuffledAuthors = shuffle(authors, ctx.rng);
        const matches: Record<string, string> = {};
        answersToMatch.forEach((ans, idx) => {
          matches[ans.id] = shuffledAuthors[idx % shuffledAuthors.length]!.id;
        });
        return { kind: 'action', action: { type: 'SUBMIT_MATCHES', matches } };
      }

      return null;
    }

    case CLOSEST_GAME_ID: {
      const pub = ctx.publicState as ClosestGamePublicState;
      const priv = ctx.privateState as ClosestGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'GUESSING' && !priv.hasSubmittedGuess) {
        if (!isReadyForKey(ctx, `cl:g:${pub.roundIndex}`, 900, 2_400)) return null;
        const u = pub.unit.toLocaleLowerCase('tr-TR');
        let value = randInt(10, 400, ctx.rng);
        if (u.includes('yıl') || u.includes('yil')) {
          value = randInt(1880, 2020, ctx.rng);
        } else if (u.includes('%') || u.includes('yüzde')) {
          value = randInt(5, 95, ctx.rng);
        } else if (u.includes('metre')) {
          value = randInt(200, 5_500, ctx.rng);
        } else if (u.includes('km')) {
          value = randInt(50, 4_500, ctx.rng);
        }
        return { kind: 'action', action: { type: 'SUBMIT_GUESS', value } };
      }

      if (pub.phase === 'VOTING' && !priv.hasVoted && pub.slots.length > 0) {
        if (!isReadyForKey(ctx, `cl:v:${pub.roundIndex}`, 800, 2_000)) return null;
        const slot = pick(pub.slots, ctx.rng);
        if (!slot) return null;
        return { kind: 'action', action: { type: 'VOTE_SLOT', slotId: slot.id } };
      }

      return null;
    }

    case SORT_GAME_ID: {
      const pub = ctx.publicState as SortGamePublicState;
      const priv = ctx.privateState as SortGamePrivateState | null;
      if (!priv || pub.phase !== 'SORTING' || priv.hasLocked || pub.items.length !== 5) {
        return null;
      }
      if (!isReadyForKey(ctx, `sort:${pub.roundIndex}`, 1_500, 3_500)) return null;
      const orderedIds = shuffle(
        pub.items.map((i) => i.id),
        ctx.rng,
      );
      return { kind: 'action', action: { type: 'LOCK_ORDER', orderedIds } };
    }

    case DELAY_GAME_ID: {
      const pub = ctx.publicState as DelayGamePublicState;
      const priv = ctx.privateState as DelayGamePrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || priv.finishedAll || !priv.currentQuestionText) {
        return null;
      }

      const prevQKey = `delay:prev:${ctx.botId}`;
      const lastSeenIdxKey = `delay:idx:${ctx.botId}`;
      const lastSeenIdx = ctx.memory.get(lastSeenIdxKey) as number | undefined;
      const prevQuestionText = ctx.memory.get(prevQKey) as string | undefined;

      if (priv.isFirstQuestion) {
        ctx.memory.set(prevQKey, priv.currentQuestionText);
        ctx.memory.set(lastSeenIdxKey, priv.currentQuestionIndex);
        if (!isReadyForKey(ctx, `delay:first`, 700, 1_500)) return null;
        return { kind: 'action', action: { type: 'ADVANCE_FIRST' } };
      }

      if (!isReadyForKey(ctx, `delay:q:${priv.currentQuestionIndex}`, 1_600, 3_200)) return null;

      let answer = 'ankara';
      if (prevQuestionText) {
        const match = DELAY_QUESTIONS.find((q) => q.question === prevQuestionText);
        if (match && ctx.rng() < 0.72) {
          answer = match.acceptedAnswers[0] ?? '5';
        } else {
          const randomQ = pick(DELAY_QUESTIONS, ctx.rng);
          answer = randomQ?.acceptedAnswers[0] ?? 'mavi';
        }
      }

      if (lastSeenIdx !== priv.currentQuestionIndex) {
        ctx.memory.set(prevQKey, priv.currentQuestionText);
        ctx.memory.set(lastSeenIdxKey, priv.currentQuestionIndex);
      }
      return { kind: 'action', action: { type: 'SUBMIT_ANSWER', text: answer } };
    }

    case SPOONERISM_GAME_ID: {
      const pub = ctx.publicState as SpoonerismGamePublicState;
      const priv = ctx.privateState as SpoonerismGamePrivateState | null;
      if (!priv || pub.phase !== 'SOLVING' || priv.hasSolved) return null;
      const attemptKey = `sp:att:${ctx.botId}:${pub.roundIndex}`;
      const attempt = (ctx.memory.get(attemptKey) as number | undefined) ?? 0;
      // İnsana çözme şansı vermek için önce kısa bekle, sonra çöz
      const minDelay = attempt === 0 ? 5_000 : 2_200;
      const maxDelay = attempt === 0 ? 11_000 : 4_500;
      if (!isReadyForKey(ctx, `sp:${pub.roundIndex}:${attempt}`, minDelay, maxDelay)) return null;
      ctx.memory.set(attemptKey, attempt + 1);
      const item = SPOONERISM_ITEMS.find((s) => s.scrambled === pub.scrambled);
      const guess = item && ctx.rng() < 0.75 ? item.answer : 'Çay Bardağı';
      return { kind: 'action', action: { type: 'SUBMIT_GUESS', text: guess } };
    }

    case NAME_CITY_GAME_ID: {
      const pub = ctx.publicState as NameCityGamePublicState;
      const priv = ctx.privateState as NameCityGamePrivateState | null;
      if (!priv) return null;

      if ((pub.phase === 'FILLING' || pub.phase === 'COUNTDOWN') && !priv.hasSubmitted) {
        // FILLING'de insanın yazmasını kesmemek için insan gönderince veya ~16 sn sonra gönder (callStop: false)
        const minDelay = pub.phase === 'COUNTDOWN' ? 400 : pub.submittedCount > 0 ? 900 : 12_000;
        const maxDelay =
          pub.phase === 'COUNTDOWN' ? 1_400 : pub.submittedCount > 0 ? 2_400 : 18_000;
        if (!isReadyForKey(ctx, `nc:sub:${pub.roundIndex}:${pub.phase}`, minDelay, maxDelay)) {
          return null;
        }
        const candidates = BOT_NAME_CITY_BY_LETTER[pub.letter] ?? BOT_NAME_CITY_BY_LETTER.A!;
        const picked = pick(candidates, ctx.rng) ?? candidates[0]!;
        return {
          kind: 'action',
          action: {
            type: 'SUBMIT_ENTRIES',
            entries: { ...picked },
            callStop: false,
          },
        };
      }

      if (pub.phase === 'REVIEW' && !priv.hasApprovedReview) {
        if (!isReadyForKey(ctx, `nc:rev:${pub.roundIndex}`, 800, 1_800)) return null;
        return { kind: 'action', action: { type: 'APPROVE_REVIEW' } };
      }

      return null;
    }

    case EMOJI_GUESS_GAME_ID: {
      const pub = ctx.publicState as EmojiGuessGamePublicState;
      const priv = ctx.privateState as EmojiGuessGamePrivateState | null;
      if (!priv || pub.phase !== 'GUESSING' || priv.hasSolved) return null;
      const attemptKey = `eg:att:${ctx.botId}:${pub.roundIndex}`;
      const attempt = (ctx.memory.get(attemptKey) as number | undefined) ?? 0;
      const minDelay = attempt === 0 ? 5_500 : 2_400;
      const maxDelay = attempt === 0 ? 12_000 : 4_800;
      if (!isReadyForKey(ctx, `eg:${pub.roundIndex}:${attempt}`, minDelay, maxDelay)) return null;
      ctx.memory.set(attemptKey, attempt + 1);
      const exact = EMOJI_PUZZLES.find((p) => p.emojis === pub.emojis);
      const fallback = pick(EMOJI_PUZZLES, ctx.rng);
      const guess = exact && ctx.rng() < 0.7 ? exact.answer : (fallback?.answer ?? 'Titanic');
      return { kind: 'action', action: { type: 'SUBMIT_GUESS', text: guess } };
    }

    case ONE_CLUE_GAME_ID: {
      const pub = ctx.publicState as OneClueGamePublicState;
      const priv = ctx.privateState as OneClueGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'WRITING_CLUES' && !priv.isGuesser && !priv.hasSubmittedClue) {
        if (!isReadyForKey(ctx, `oc:c:${pub.roundIndex}`, 900, 2_300)) return null;
        const secretNorm = normalizeTrSimple(priv.secretWord ?? '');
        const validHints = BOT_ONE_CLUE_HINTS.filter((h) => {
          const hn = normalizeTrSimple(h);
          return (
            hn.length >= 2 &&
            (!secretNorm || (!hn.includes(secretNorm) && !secretNorm.includes(hn)))
          );
        });
        const clue = pick(validHints, ctx.rng) ?? 'Parlak';
        return { kind: 'action', action: { type: 'SUBMIT_CLUE', clue } };
      }

      if (pub.phase === 'GUESSING' && priv.isGuesser) {
        if (!isReadyForKey(ctx, `oc:g:${pub.roundIndex}`, 1_500, 3_000)) return null;
        if (ctx.rng() < 0.25) {
          return { kind: 'action', action: { type: 'PASS_GUESS' } };
        }
        const word = pick(ONE_CLUE_WORDS, ctx.rng) ?? 'Kahve';
        return { kind: 'action', action: { type: 'SUBMIT_GUESS', text: word } };
      }

      return null;
    }

    case BOMB_GAME_ID: {
      const pub = ctx.publicState as BombGamePublicState;
      const priv = ctx.privateState as BombGamePrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || !priv.isMyTurn) return null;
      if (!isReadyForKey(ctx, `bomb:${pub.usedWordCount}:${pub.currentSyllable}`, 900, 2_200)) {
        return null;
      }
      const sylNorm = normalizeTrSimple(pub.currentSyllable);
      const recentSet = new Set(pub.recentWords.map((w) => normalizeTrSimple(w.word)));
      const triedKey = `bomb:tried:${ctx.botId}`;
      const tried = (ctx.memory.get(triedKey) as Set<string> | undefined) ?? new Set<string>();
      const matches = BOT_TURKISH_WORDS.filter((w) => {
        const norm = normalizeTrSimple(w);
        return norm.includes(sylNorm) && !recentSet.has(norm) && !tried.has(norm);
      });
      const word = pick(matches, ctx.rng);
      if (!word) return null;
      tried.add(normalizeTrSimple(word));
      ctx.memory.set(triedKey, tried);
      return { kind: 'action', action: { type: 'SUBMIT_WORD', word } };
    }

    case STORY_CHAIN_GAME_ID: {
      const pub = ctx.publicState as StoryChainGamePublicState;
      const priv = ctx.privateState as StoryChainGamePrivateState | null;
      if (!priv) return null;

      if (pub.phase === 'WRITING' && !priv.hasSubmitted) {
        if (!isReadyForKey(ctx, `sc:w:${pub.stepIndex}`, 1_000, 2_600)) return null;
        const text = pick(BOT_STORY_SENTENCES, ctx.rng) ?? BOT_STORY_SENTENCES[0]!;
        return { kind: 'action', action: { type: 'SUBMIT_SEGMENT', text } };
      }

      if (pub.phase === 'VOTING' && !priv.myHeartStoryId) {
        if (!isReadyForKey(ctx, `sc:v`, 800, 2_000)) return null;
        const stories = pub.allStoriesForVoting.filter((s) => s.id !== priv.ownStoryId);
        const picked = pick(stories, ctx.rng);
        if (!picked) return null;
        return { kind: 'action', action: { type: 'VOTE_HEART', storyId: picked.id } };
      }

      return null;
    }

    case WHO_MOST_GAME_ID: {
      const pub = ctx.publicState as WhoMostGamePublicState;
      const priv = ctx.privateState as WhoMostGamePrivateState | null;
      if (!priv || pub.phase !== 'VOTING' || priv.hasSubmitted) return null;
      if (!isReadyForKey(ctx, `wm:${pub.roundIndex}`, 800, 2_100)) return null;
      const active = pub.players.filter((p) => !p.isRemoved);
      const target = pick(active, ctx.rng);
      const predicted = pick(active, ctx.rng);
      if (!target || !predicted) return null;
      return {
        kind: 'action',
        action: {
          type: 'SUBMIT_VOTE',
          voteTargetId: target.id,
          predictedWinnerId: predicted.id,
        },
      };
    }

    case THIS_OR_THAT_GAME_ID: {
      const pub = ctx.publicState as ThisOrThatGamePublicState;
      const priv = ctx.privateState as ThisOrThatGamePrivateState | null;
      if (!priv || pub.phase !== 'CHOOSING' || priv.hasSubmitted) return null;
      if (!isReadyForKey(ctx, `tot:${pub.roundIndex}`, 700, 1_900)) return null;
      return {
        kind: 'action',
        action: { type: 'SELECT_SIDE', side: ctx.rng() < 0.5 ? 'A' : 'B' },
      };
    }

    case TIMING_GAME_ID: {
      const pub = ctx.publicState as TimingGamePublicState;
      const priv = ctx.privateState as TimingGamePrivateState | null;
      if (!priv || pub.phase !== 'RUNNING' || priv.hasStopped || pub.startedAt === null) {
        return null;
      }
      if (ctx.fastMode) {
        return { kind: 'action', action: { type: 'STOP' } };
      }
      const targetKey = `timing:${ctx.botId}:${pub.roundIndex}`;
      let botTargetAt = ctx.memory.get(targetKey) as number | undefined;
      if (botTargetAt === undefined) {
        const offset = randBetween(-650, 650, ctx.rng);
        botTargetAt = pub.startedAt + Math.max(400, pub.targetMs + offset);
        ctx.memory.set(targetKey, botTargetAt);
      }
      if (ctx.now < botTargetAt) return null;
      return { kind: 'action', action: { type: 'STOP' } };
    }

    case FAUCET_GAME_ID: {
      const pub = ctx.publicState as FaucetGamePublicState;
      const priv = ctx.privateState as FaucetGamePrivateState | null;
      if (!priv || pub.phase !== 'FILLING' || priv.hasFinished) return null;

      if (!priv.isPouring) {
        if (!isReadyForKey(ctx, `faucet:start:${pub.roundIndex}`, 400, 1_200)) return null;
        return { kind: 'action', action: { type: 'START_POUR' } };
      }

      if (ctx.fastMode) {
        return { kind: 'action', action: { type: 'STOP_POUR' } };
      }

      const stopKey = `faucet:stop:${ctx.botId}:${pub.roundIndex}`;
      let stopAt = ctx.memory.get(stopKey) as number | undefined;
      if (stopAt === undefined && priv.pourStartedAt !== null) {
        const ratio = randBetween(0.78, 1.06, ctx.rng);
        stopAt = priv.pourStartedAt + pub.fillDurationMs * ratio;
        ctx.memory.set(stopKey, stopAt);
      }
      if (stopAt === undefined || ctx.now < stopAt) return null;
      return { kind: 'action', action: { type: 'STOP_POUR' } };
    }

    case ONE_TWO_GAME_ID: {
      const pub = ctx.publicState as OneTwoGamePublicState;
      const priv = ctx.privateState as OneTwoGamePrivateState | null;
      if (!priv || pub.phase !== 'ACTIVE' || priv.isEliminatedInHand || priv.hasPressedThisWave) {
        return null;
      }
      if (!isReadyForKey(ctx, `ot:${pub.handIndex}:${pub.waveNumber}`, 400, 4_200)) return null;
      return { kind: 'action', action: { type: 'PRESS' } };
    }

    case WATER_FIGHT_GAME_ID: {
      const pub = ctx.publicState as WaterFightGamePublicState;
      const priv = ctx.privateState as WaterFightGamePrivateState | null;
      if (!priv || pub.phase !== 'PLANNING' || priv.hasSubmitted) return null;
      const me = pub.players.find((p) => p.id === ctx.botId);
      if (!me || !me.isAlive) return null;
      if (!isReadyForKey(ctx, `wf:${pub.turnNumber}`, 700, 1_900)) return null;

      const dirs = ['UP', 'DOWN', 'LEFT', 'RIGHT'] as const;
      const moves = ['STAY', 'UP', 'DOWN', 'LEFT', 'RIGHT'] as const;
      const move = pick(moves, ctx.rng) ?? 'STAY';
      const shootDir = pick(dirs, ctx.rng) ?? 'RIGHT';
      return { kind: 'action', action: { type: 'SUBMIT_MOVE', move, shootDir } };
    }

    case ONE_CARD_GAME_ID: {
      const pub = ctx.publicState as OneCardGamePublicState;
      const priv = ctx.privateState as OneCardGamePrivateState | null;
      if (!priv || pub.phase !== 'PLAYING') return null;

      if (pub.catchablePlayerId && pub.catchablePlayerId !== ctx.botId && ctx.rng() < 0.5) {
        return {
          kind: 'action',
          action: { type: 'CATCH_ONE_CARD', targetPlayerId: pub.catchablePlayerId },
        };
      }

      if (!priv.isMyTurn) return null;
      const turnKey = `oc1:${pub.handIndex}:${pub.topCard.id}:${pub.drawPileCount}:${priv.hasDrawnThisTurn ? 1 : 0}`;
      if (!isReadyForKey(ctx, turnKey, 700, 1_600)) return null;

      if (priv.canCallOneCard) {
        return { kind: 'action', action: { type: 'CALL_ONE_CARD' } };
      }

      if (priv.playableCardIds.length > 0) {
        const cardId = priv.playableCardIds[0]!;
        const card = priv.hand.find((c) => c.id === cardId);
        let chosenColor: OneCardColor | undefined;
        if (card?.color === 'wild') {
          const counts: Record<OneCardColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
          for (const h of priv.hand) {
            if (h.color !== 'wild') {
              counts[h.color] += 1;
            }
          }
          chosenColor = ONE_CARD_COLORS.reduce((best, c) => (counts[c] > counts[best] ? c : best));
        }
        return { kind: 'action', action: { type: 'PLAY_CARD', cardId, chosenColor } };
      }

      if (!priv.hasDrawnThisTurn) {
        return { kind: 'action', action: { type: 'DRAW_CARD' } };
      }

      return { kind: 'action', action: { type: 'PASS_TURN' } };
    }

    case WHERE_IS_GAME_ID: {
      const pub = ctx.publicState as WhereIsGamePublicState;
      const priv = ctx.privateState as WhereIsGamePrivateState | null;
      if (!priv || pub.phase !== 'PINNING' || priv.hasPlacedPin) return null;
      if (!isReadyForKey(ctx, `wi:${pub.roundIndex}`, 1_000, 2_800)) return null;
      const lat = clamp(
        Number(randBetween(36.8, 41.2, ctx.rng).toFixed(4)),
        TURKEY_MAP_BOUNDS.latMin,
        TURKEY_MAP_BOUNDS.latMax,
      );
      const lng = clamp(
        Number(randBetween(27.0, 42.8, ctx.rng).toFixed(4)),
        TURKEY_MAP_BOUNDS.lngMin,
        TURKEY_MAP_BOUNDS.lngMax,
      );
      return { kind: 'action', action: { type: 'PLACE_PIN', lat, lng } };
    }

    case EYEBALL_GAME_ID: {
      const pub = ctx.publicState as EyeballGamePublicState;
      const priv = ctx.privateState as EyeballGamePrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || priv.hasSubmitted) return null;
      if (!isReadyForKey(ctx, `eb:${pub.roundIndex}`, 1_100, 2_800)) return null;

      const p = pub.prompt;
      switch (p.kind) {
        case 'ANGLE': {
          const angleDeg = clamp(
            Math.round(p.targetAngleDeg + randBetween(-18, 18, ctx.rng)),
            0,
            180,
          );
          return { kind: 'action', action: { type: 'SUBMIT_ANGLE', angleDeg } };
        }
        case 'MIDPOINT': {
          const x = clamp(Math.round((p.ax + p.bx) / 2 + randBetween(-45, 45, ctx.rng)), 0, 1000);
          const y = clamp(Math.round((p.ay + p.by) / 2 + randBetween(-45, 45, ctx.rng)), 0, 600);
          return { kind: 'action', action: { type: 'SUBMIT_MIDPOINT', x, y } };
        }
        case 'CIRCLE': {
          const r = p.targetRadius * randBetween(0.84, 1.16, ctx.rng);
          const points = [];
          for (let i = 0; i < 24; i += 1) {
            const a = (i / 24) * Math.PI * 2;
            points.push({
              x: clamp(Math.round(p.cx + Math.cos(a) * r + randBetween(-5, 5, ctx.rng)), 0, 1000),
              y: clamp(Math.round(p.cy + Math.sin(a) * r + randBetween(-5, 5, ctx.rng)), 0, 600),
            });
          }
          return { kind: 'action', action: { type: 'SUBMIT_CIRCLE', points } };
        }
        case 'COUNT_DOTS': {
          const count = clamp(Math.round(p.dots.length + randBetween(-4, 4, ctx.rng)), 1, 200);
          return { kind: 'action', action: { type: 'SUBMIT_COUNT', count } };
        }
        case 'BALL_LANDING': {
          const last = p.visiblePoints[p.visiblePoints.length - 1];
          const base = last ? last.x + (last.x - p.startX) * 0.9 : 500;
          const x = clamp(Math.round(base + randBetween(-90, 90, ctx.rng)), 0, 1000);
          return { kind: 'action', action: { type: 'SUBMIT_LANDING', x } };
        }
      }
      return null;
    }

    case WHO_AM_I_GAME_ID: {
      const pub = ctx.publicState as WhoAmIGamePublicState;
      const priv = ctx.privateState as WhoAmIGamePrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || pub.currentTurnPlayerId !== ctx.botId) return null;
      if (priv.isEliminated || priv.solvedRank !== null) return null;
      const key = `wai:${pub.recentLog[pub.recentLog.length - 1]?.id ?? '0'}`;
      if (!isReadyForKey(ctx, key, 1_400, 2_800)) return null;

      if (ctx.rng() < 0.6) {
        return { kind: 'action', action: { type: 'END_TURN' } };
      }
      const sameCat = WHO_AM_I_CHARACTERS.filter((c) => c.category === priv.myCategory);
      const picked = pick(sameCat.length > 0 ? sameCat : WHO_AM_I_CHARACTERS, ctx.rng);
      if (!picked) {
        return { kind: 'action', action: { type: 'END_TURN' } };
      }
      return { kind: 'action', action: { type: 'SUBMIT_GUESS', text: picked.name } };
    }

    case HIGHER_LOWER_GAME_ID: {
      const pub = ctx.publicState as HigherLowerGamePublicState;
      const priv = ctx.privateState as HigherLowerGamePrivateState | null;
      if (!priv || pub.phase !== 'GUESSING' || !priv.isAlive || priv.hasSubmitted) return null;
      if (!isReadyForKey(ctx, `hl:${pub.roundIndex}`, 850, 2_200)) return null;
      const choice = ctx.rng() < 0.5 ? 'higher' : 'lower';
      return { kind: 'action', action: { type: 'SUBMIT_GUESS', choice } };
    }

    case FLAG_CAPITAL_GAME_ID: {
      const pub = ctx.publicState as FlagCapitalPublicState;
      const priv = ctx.privateState as FlagCapitalPrivateState | null;
      if (!priv || pub.phase !== 'QUESTION' || priv.hasSubmitted) return null;
      if (!isReadyForKey(ctx, `fc:${pub.roundIndex}`, 1_100, 2_900)) return null;
      const chosen = pick(pub.options, ctx.rng) ?? pub.options[0];
      if (!chosen) return null;
      return { kind: 'action', action: { type: 'SUBMIT_ANSWER', optionId: chosen.id } };
    }

    case PISTI_GAME_ID: {
      const pub = ctx.publicState as PistiPublicState;
      const priv = ctx.privateState as PistiPrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || !priv.isMyTurn || priv.hand.length === 0) return null;
      if (!isReadyForKey(ctx, `pisti:${pub.handIndex}:${pub.lastEvent?.id ?? 0}`, 700, 1_600)) {
        return null;
      }
      // Öncelik: eşleşen kart, yoksa masada 2+ kart varsa Vale, yoksa rastgele kart
      const matching = pub.tableTopCard
        ? priv.hand.find((c) => c.rank === pub.tableTopCard!.rank)
        : undefined;
      const jack = pub.tablePileCount >= 2 ? priv.hand.find((c) => c.rank === 'J') : undefined;
      const card = matching ?? jack ?? pick(priv.hand, ctx.rng) ?? priv.hand[0]!;
      return { kind: 'action', action: { type: 'PLAY_CARD', cardId: card.id } };
    }

    case MANGALA_GAME_ID: {
      const pub = ctx.publicState as MangalaPublicState;
      const priv = ctx.privateState as MangalaPrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || !priv.isMyTurn || pub.legalLocalPits.length === 0) {
        return null;
      }
      if (!isReadyForKey(ctx, `mangala:${pub.lastMove?.id ?? 0}`, 800, 1_800)) return null;
      const pit = pick(pub.legalLocalPits, ctx.rng) ?? pub.legalLocalPits[0]!;
      return { kind: 'action', action: { type: 'SOW', pitIndex: pit } };
    }

    case TURKISH_CHECKERS_GAME_ID: {
      const pub = ctx.publicState as TurkishCheckersPublicState;
      const priv = ctx.privateState as TurkishCheckersPrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || !priv.isMyTurn || pub.legalSteps.length === 0) {
        return null;
      }
      const key = `dama:${pub.lastMoveFrom ?? -1}:${pub.lastMoveTo ?? -1}:${pub.activeChain?.capturedSquares.length ?? 0}`;
      if (!isReadyForKey(ctx, key, 800, 1_800)) return null;
      const step = pick(pub.legalSteps, ctx.rng) ?? pub.legalSteps[0]!;
      return { kind: 'action', action: { type: 'MOVE_STEP', from: step.from, to: step.to } };
    }

    case OKEY101_GAME_ID: {
      const pub = ctx.publicState as Okey101PublicState;
      const priv = ctx.privateState as Okey101PrivateState | null;
      if (!priv || pub.phase !== 'PLAYING' || !priv.isMyTurn) return null;
      const key = `okey101:${pub.handIndex}:${pub.turnStage}:${pub.deckRemaining}:${priv.hand.length}`;
      if (!isReadyForKey(ctx, key, 800, 1_900)) return null;
      if (pub.turnStage === 'DRAW') {
        return { kind: 'action', action: { type: 'DRAW_DECK' } };
      }
      if (priv.hand.length === 0) return null;
      const nonOkey = priv.hand.filter((t) => !isRealOkeyTile(t, pub.okeySpec));
      const pool = nonOkey.length > 0 ? nonOkey : priv.hand;
      const discardTile = pick(pool, ctx.rng) ?? pool[0]!;
      return { kind: 'action', action: { type: 'DISCARD', tileId: discardTile.id } };
    }

    case BACKROOMS_GAME_ID: {
      const pub = ctx.publicState as BackroomsPublicState;
      if (pub.finished) return null;
      const me = pub.players.find((p) => p.id === ctx.botId);
      if (!me || me.status !== 'playing' || me.paused) return null;

      const mazeKey = `br:maze:${pub.seed}`;
      let maze = ctx.memory.get(mazeKey) as boolean[][] | undefined;
      if (!maze) {
        maze = createBackroomsMaze(pub.seed);
        ctx.memory.set(mazeKey, maze);
      }

      const exitCell = { x: BACKROOMS_MAP_SIZE - 2, z: BACKROOMS_MAP_SIZE - 2 };
      const goal =
        pub.exitOpen || pub.items.length === 0
          ? exitCell
          : ([...pub.items].sort(
              (a, b) =>
                Math.hypot(a.x + 0.5 - me.x, a.z + 0.5 - me.z) -
                Math.hypot(b.x + 0.5 - me.x, b.z + 0.5 - me.z),
            )[0] ?? exitCell);

      const from = { x: Math.floor(me.x), z: Math.floor(me.z) };
      const goalId = `${goal.x},${goal.z}`;
      let tx = goal.x + 0.5;
      let tz = goal.z + 0.5;

      if (from.x !== goal.x || from.z !== goal.z) {
        const queue = [from];
        const prev = new Map<string, { x: number; z: number } | null>([
          [`${from.x},${from.z}`, null],
        ]);
        for (let qi = 0; qi < queue.length && !prev.has(goalId); qi++) {
          const at = queue[qi]!;
          for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as Array<[number, number]>) {
            const nx = at.x + dx;
            const nz = at.z + dz;
            const nid = `${nx},${nz}`;
            if (maze[nz]?.[nx] && !prev.has(nid)) {
              prev.set(nid, at);
              queue.push({ x: nx, z: nz });
            }
          }
        }
        if (prev.has(goalId)) {
          let step = goal;
          while (true) {
            const parent = prev.get(`${step.x},${step.z}`);
            if (!parent || (parent.x === from.x && parent.z === from.z)) {
              tx = step.x + 0.5;
              tz = step.z + 0.5;
              break;
            }
            step = parent;
          }
        }
      }

      const dx = tx - me.x;
      const dz = tz - me.z;
      const dist = Math.hypot(dx, dz);
      const stepDist = Math.min(dist, 1.05);
      const nextX = dist > 0.02 ? me.x + (dx / dist) * stepDist : me.x;
      const nextZ = dist > 0.02 ? me.z + (dz / dist) * stepDist : me.z;
      const yaw = dist > 0.02 ? Math.atan2(-dx, -dz) : me.yaw;

      return {
        kind: 'stream',
        payloads: [
          {
            type: 'SYNC',
            x: Math.max(0.5, Math.min(BACKROOMS_MAP_SIZE - 0.5, nextX)),
            z: Math.max(0.5, Math.min(BACKROOMS_MAP_SIZE - 0.5, nextZ)),
            yaw,
            battery: Math.max(5, me.battery - 0.15),
            stamina: me.stamina,
            flashlightOn: me.battery > 5,
          },
        ],
      };
    }

    case SKY_DROP_GAME_ID: {
      const pub = ctx.publicState as SkyDropPublicState;
      if (pub.phase !== 'PLAYING') return null;
      const me = pub.players.find((p) => p.id === ctx.botId);
      if (!me || !me.alive || me.isRemoved) return null;

      // Bot, gerçek oyuncularla aynı fizik + karar motorunu kullanır (boşluk üstünde süzülmez)
      const memKey = `skydrop:${ctx.botId}`;
      let mem = ctx.memory.get(memKey) as SkyDropBotMemory | undefined;
      if (!mem || mem.roundNumber !== pub.roundNumber || mem.seed !== pub.seed) {
        mem = {
          roundNumber: pub.roundNumber,
          seed: pub.seed,
          tileKinds: generateSkyDropTileKinds(pub.seed, pub.layerCount),
          body: createLocalPhysicsBody({ x: me.x, y: me.y, z: me.z, yaw: me.yaw }),
          brain: createSkyDropBotBrain({ x: me.x, z: me.z }, ctx.botId.length % 4),
          lastSimAt: ctx.now - 100,
        };
        ctx.memory.set(memKey, mem);
      }

      // Sunucu konumu bizimkinden saptıysa (ör. başka oyuncu bizi itti) onu benimse ve savrul
      const driftX = me.x - mem.body.x;
      const driftZ = me.z - mem.body.z;
      if (Math.hypot(driftX, driftZ) > 0.35) {
        mem.body = applySkyDropKnockback(
          { ...mem.body, x: me.x, y: me.y, z: me.z, vy: me.vy },
          driftX,
          driftZ,
          0.75,
        );
      } else if (Math.abs(me.y - mem.body.y) > 2.5) {
        mem.body = { ...mem.body, x: me.x, y: me.y, z: me.z, vy: me.vy };
      }

      const elapsedSec = ctx.fastMode
        ? 0.1
        : Math.min(0.6, Math.max(0.05, (ctx.now - mem.lastSimAt) / 1000));
      mem.lastSimAt = ctx.now;

      const opponents = pub.players
        .filter((p) => p.id !== ctx.botId && p.alive && !p.isRemoved)
        .map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z }));

      const payloads: Array<Record<string, unknown>> = [];
      const subSteps = Math.max(1, Math.ceil(elapsedSec / 0.05));
      const subDt = elapsedSec / subSteps;
      let sinceEmit = 0;
      for (let i = 0; i < subSteps; i += 1) {
        const input = chooseSkyDropBotInput(
          mem.brain,
          mem.body,
          {
            tileStates: pub.tileStates,
            tileKinds: mem.tileKinds,
            stars: pub.stars,
            layerCount: pub.layerCount,
            opponents,
            difficulty: 'normal',
            rng: ctx.rng,
          },
          subDt,
        );
        mem.body = stepLocalPlayerPhysics(
          mem.body,
          input,
          pub.tileStates,
          pub.layerCount,
          subDt,
          mem.tileKinds,
        ).body;
        sinceEmit += subDt;
        const fellOut = mem.body.y < SKY_DROP_FALL_OUT_Y;
        // Uzun düşüşlerde sunucunun teleport kontrolüne takılmamak için ara konumlar da gönderilir
        if (sinceEmit >= 0.1 || i === subSteps - 1 || fellOut) {
          sinceEmit = 0;
          payloads.push({
            type: 'SYNC',
            x: Math.max(-28, Math.min(28, mem.body.x)),
            y: Math.max(-19, Math.min(38, mem.body.y)),
            z: Math.max(-28, Math.min(28, mem.body.z)),
            yaw: Math.max(-100, Math.min(100, mem.body.yaw)),
            vy: Math.max(-39, Math.min(29, mem.body.vy)),
            grounded: mem.body.grounded,
            dashing: mem.body.dashing,
          });
        }
        if (fellOut) break;
      }

      return { kind: 'stream', payloads };
    }

    case KINGDOM_WAR_GAME_ID: {
      const pub = ctx.publicState as KingdomWarPublicState;
      const priv = ctx.privateState as KingdomWarPrivateState | null;
      if (!priv) return null;

      type KwStrategy = 'eco_boom' | 'rush_army' | 'tech_elite' | 'balanced_fort';
      const stratKey = `kw:strategy:${ctx.botId}`;
      let strategy = ctx.memory.get(stratKey) as KwStrategy | undefined;
      if (!strategy) {
        const strategies: readonly KwStrategy[] = [
          'eco_boom',
          'rush_army',
          'tech_elite',
          'balanced_fort',
        ];
        strategy = pick(strategies, ctx.rng) ?? 'balanced_fort';
        ctx.memory.set(stratKey, strategy);
      }

      // 3+ oyunculu FORMATION veya BATTLE'da ittifak tekliflerini değerlendir
      if (
        (pub.phase === 'FORMATION' || pub.phase === 'BATTLE') &&
        pub.maxAllianceSize >= 2 &&
        !priv.isSpectator &&
        !priv.isEliminated
      ) {
        if (priv.incomingAllianceProposals.length > 0) {
          const offer = priv.incomingAllianceProposals[0]!;
          if (
            isReadyForKey(ctx, `kw:ally-resp:${offer.fromPlayerId}:${offer.createdAt}`, 900, 2_200)
          ) {
            const canAccept = priv.alliedPlayerIds.length + 1 < pub.maxAllianceSize;
            return {
              kind: 'action',
              action: {
                type: 'RESPOND_ALLIANCE',
                fromPlayerId: offer.fromPlayerId,
                accept: canAccept && ctx.rng() < 0.8,
              },
            };
          }
        }

        // Henüz müttefiki yoksa ve teklif atmadıysa bir kez uygun oyuncuya ittifak teklif edebilir
        const proposedKey = `kw:ally-proposed:${ctx.botId}`;
        if (
          priv.alliedPlayerIds.length === 0 &&
          priv.outgoingAllianceProposals.length === 0 &&
          !ctx.memory.get(proposedKey) &&
          pub.players.length >= 3
        ) {
          const candidates = pub.players.filter(
            (p) =>
              p.id !== ctx.botId &&
              !p.isRemoved &&
              !p.isSpectator &&
              !p.isEliminated &&
              !pub.alliances.some(([a, b]) => a === p.id || b === p.id),
          );
          if (
            candidates.length > 0 &&
            isReadyForKey(ctx, `kw:ally-prop:${pub.phase}`, 1_800, 4_500)
          ) {
            ctx.memory.set(proposedKey, true);
            if (ctx.rng() < 0.45) {
              const target = pick(candidates, ctx.rng);
              if (target) {
                return {
                  kind: 'action',
                  action: { type: 'PROPOSE_ALLIANCE', targetPlayerId: target.id },
                };
              }
            }
          }
        }
      }

      // 4. aşama BATTLE fazında bot düşmanlara karşı saldırı/savunma/tepe/kanat emri verir
      if (pub.phase === 'BATTLE') {
        if (priv.isSpectator || priv.isEliminated) return null;
        const bucket = Math.floor(ctx.now / 4_000);
        if (!isReadyForKey(ctx, `kw:battle-cmd:${bucket}`, 1_200, 3_200)) {
          return null;
        }
        const alliedSet = new Set(priv.alliedPlayerIds);
        const enemies = pub.players.filter(
          (p) =>
            p.id !== ctx.botId &&
            !alliedSet.has(p.id) &&
            !p.isRemoved &&
            !p.isEliminated &&
            p.aliveUnits > 0,
        );
        if (enemies.length === 0) return null;
        // En zayıf rakibi hedef al
        const target = [...enemies].sort((a, b) => a.remainingHp - b.remainingHp)[0]!;
        const me = pub.players.find((p) => p.id === ctx.botId);
        const myUnits = me?.aliveUnits ?? 0;

        // Okçuları erken aşamada en yakın Okçu Tepesi'ne yönlendir (taktiksel tepe kullanımı)
        const hillSentKey = `kw:hill-sent:${ctx.botId}`;
        if (
          !ctx.memory.get(hillSentKey) &&
          priv.unitCounts.archer >= 3 &&
          priv.myZone &&
          (strategy === 'balanced_fort' || strategy === 'tech_elite')
        ) {
          ctx.memory.set(hillSentKey, true);
          const zcx = (priv.myZone.minX + priv.myZone.maxX) / 2;
          const nearestHill = [...KINGDOM_WAR_ARENA_HILLS].sort(
            (a, b) => Math.abs((a.minX + a.maxX) / 2 - zcx) - Math.abs((b.minX + b.maxX) / 2 - zcx),
          )[0]!;
          return {
            kind: 'action',
            action: {
              type: 'SET_BATTLE_ORDER',
              scope: 'archer',
              order: 'defend',
              targetPlayerId: target.id,
              moveTarget: {
                x: Math.round((nearestHill.minX + nearestHill.maxX) / 2),
                y: Math.round((nearestHill.minY + nearestHill.maxY) / 2),
              },
            },
          };
        }

        const order = myUnits > 0 && myUnits <= 2 && ctx.rng() < 0.3 ? 'defend' : 'attack';
        return {
          kind: 'action',
          action: {
            type: 'SET_BATTLE_ORDER',
            scope: 'all',
            order,
            targetPlayerId: target.id,
            moveTarget: null,
          },
        };
      }

      // 3. aşama FORMATION fazında bot hazır dizilim seçip (isteğe bağlı bölerek) Hazırım der
      if (pub.phase === 'FORMATION') {
        if (priv.isSpectator || priv.formationReady) return null;
        const presetDoneKey = `kw:form-preset:${ctx.botId}`;
        if (!ctx.memory.get(presetDoneKey)) {
          if (!isReadyForKey(ctx, `kw:form-p:${ctx.botId}`, 700, 1_800)) return null;
          ctx.memory.set(presetDoneKey, true);
          const preferredPreset =
            strategy === 'rush_army'
              ? 'offense'
              : strategy === 'balanced_fort'
                ? 'defense'
                : (pick(KINGDOM_WAR_FORMATION_PRESETS, ctx.rng) ?? 'balanced');
          return {
            kind: 'action',
            action: { type: 'APPLY_FORMATION_PRESET', preset: preferredPreset },
          };
        }
        const splitDoneKey = `kw:form-split:${ctx.botId}`;
        if (
          !ctx.memory.get(splitDoneKey) &&
          strategy === 'rush_army' &&
          priv.formationGroups.length > 0
        ) {
          ctx.memory.set(splitDoneKey, true);
          const bigGroup = priv.formationGroups.find((g) => g.unitCount >= 6);
          if (bigGroup) {
            return {
              kind: 'action',
              action: { type: 'SPLIT_FORMATION_GROUP', groupId: bigGroup.id },
            };
          }
        }
        if (!isReadyForKey(ctx, `kw:form-ready:${ctx.botId}`, 1_100, 2_400)) return null;
        return { kind: 'action', action: { type: 'SET_FORMATION_READY', ready: true } };
      }

      if (pub.phase !== 'PREPARATION') return null;

      // 1) Boşta köylü varsa tükenmemiş kaynaklara dengeli şekilde ata
      if (priv.taskCounts.idle > 0) {
        const availableKinds = (['food', 'wood', 'gold'] as const).filter((kind) =>
          priv.resourceNodes.some((n) => n.kind === kind && !n.depleted),
        );
        if (availableKinds.length > 0) {
          if (
            !isReadyForKey(
              ctx,
              `kw:assign:${priv.villagers.length}:${priv.taskCounts.idle}`,
              700,
              1_800,
            )
          ) {
            return null;
          }
          const nextTask = [...availableKinds].sort(
            (a, b) => priv.taskCounts[a] - priv.taskCounts[b],
          )[0]!;
          return { kind: 'action', action: { type: 'ADJUST_TASK', task: nextTask, delta: 1 } };
        }
      }

      // 2) Herhangi bir kaynakta <= 1 aktif düğüm kaldıysa yeni alan aç
      for (const zoneId of KINGDOM_WAR_EXPANSION_ZONE_IDS) {
        const zState = priv.expansionZones.find((z) => z.id === zoneId);
        if (zState?.unlocked) continue;
        const zSpec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
        const activeCount = priv.resourceNodes.filter(
          (n) => n.kind === zSpec.resourceKind && !n.depleted,
        ).length;
        if (
          activeCount <= 1 &&
          priv.resources.wood >= zSpec.woodCost &&
          priv.resources.gold >= zSpec.goldCost &&
          priv.resources.food >= zSpec.foodCost
        ) {
          if (isReadyForKey(ctx, `kw:zone:${zoneId}`, 1_000, 2_000)) {
            return { kind: 'action', action: { type: 'UNLOCK_RESOURCE_ZONE', zoneId } };
          }
        }
      }

      // 3) Köylü eğitimi (stratejiye göre hedef köylü sayısı)
      const targetVillagers =
        strategy === 'rush_army'
          ? 12
          : strategy === 'eco_boom'
            ? 14
            : strategy === 'tech_elite'
              ? 12
              : 11;
      if (
        priv.villagers.length + priv.trainingQueue.length < targetVillagers &&
        priv.population.used < priv.population.max &&
        priv.resources.food >= priv.villagerCostFood &&
        priv.trainingQueue.length < 2
      ) {
        if (
          !isReadyForKey(
            ctx,
            `kw:train:${priv.villagers.length}:${priv.trainingQueue.length}`,
            1_200,
            2_600,
          )
        ) {
          return null;
        }
        return { kind: 'action', action: { type: 'TRAIN_VILLAGER' } };
      }

      // 4) Yönetim Binasını yükselt (Sv.2 -> Sv.4; stratejiye göre hedef seviye)
      const targetTownHall = strategy === 'eco_boom' ? KINGDOM_WAR_TOWN_HALL_MAX_LEVEL : 3;
      const thReadyForRush =
        strategy !== 'rush_army' || priv.townHallLevel < 2 || priv.soldiers.length >= 10;
      if (
        thReadyForRush &&
        priv.townHallLevel < Math.min(targetTownHall, KINGDOM_WAR_TOWN_HALL_MAX_LEVEL) &&
        priv.townHallUpgrade === null
      ) {
        const nextLevel = (priv.townHallLevel + 1) as 2 | 3 | 4;
        const nextSpec = KINGDOM_WAR_TOWN_HALL_LEVELS[nextLevel];
        if (
          priv.resources.wood >= nextSpec.upgradeWoodCost &&
          priv.resources.gold >= nextSpec.upgradeGoldCost
        ) {
          if (!isReadyForKey(ctx, `kw:th:${nextLevel}`, 1_200, 2_800)) {
            return null;
          }
          return { kind: 'action', action: { type: 'UPGRADE_TOWN_HALL' } };
        }
      }

      // 4b) Kışlayı yükselt (Sv.2 -> Sv.3; hız + Kalkanlı/Keşiş/Elit açar)
      const targetBarracks = KINGDOM_WAR_BARRACKS_MAX_LEVEL;
      if (
        priv.barracksLevel < Math.min(targetBarracks, KINGDOM_WAR_BARRACKS_MAX_LEVEL) &&
        priv.barracksUpgrade === null
      ) {
        const nextBLevel = (priv.barracksLevel + 1) as 2 | 3;
        const bSpec = KINGDOM_WAR_BARRACKS_LEVELS[nextBLevel];
        if (
          priv.townHallLevel >= bSpec.requiredTownHall &&
          priv.resources.wood >= bSpec.upgradeWoodCost &&
          priv.resources.gold >= bSpec.upgradeGoldCost
        ) {
          if (isReadyForKey(ctx, `kw:bar:${nextBLevel}`, 1_300, 2_800)) {
            return { kind: 'action', action: { type: 'UPGRADE_BARRACKS' } };
          }
        }
      }

      // 5) Çiftlik ve Depo inşaat/yükseltme
      if (priv.economyBuild === null) {
        const desiredFarm = strategy === 'eco_boom' ? 2 : 1;
        const desiredWh = strategy === 'eco_boom' ? 2 : 1;
        const candidates: Array<'farm' | 'warehouse'> = [];
        if (priv.farmLevel < Math.min(desiredFarm, KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL)) {
          candidates.push('farm');
        }
        if (priv.warehouseLevel < Math.min(desiredWh, KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL)) {
          candidates.push('warehouse');
        }
        for (const kind of candidates) {
          const curLvl = kind === 'farm' ? priv.farmLevel : priv.warehouseLevel;
          const nextLvl = (curLvl + 1) as 1 | 2 | 3;
          const bSpec = KINGDOM_WAR_ECONOMY_BUILDING_SPECS[kind].levels[nextLvl];
          if (
            priv.townHallLevel >= bSpec.requiredTownHall &&
            priv.resources.wood >= bSpec.woodCost &&
            priv.resources.gold >= bSpec.goldCost
          ) {
            if (isReadyForKey(ctx, `kw:eco:${kind}:${nextLvl}`, 1_500, 3_000)) {
              return { kind: 'action', action: { type: 'BUILD_ECONOMY_BUILDING', kind } };
            }
          }
        }
      }

      // 6) Demirci teknolojileri (maç sınırı dahilinde stratejiye uygun dallar)
      const minSoldiersBeforeTech = strategy === 'tech_elite' ? 5 : 2;
      if (
        priv.activeTechResearch === null &&
        priv.researchedTechs.length < priv.maxTechPicks &&
        priv.soldiers.length >= minSoldiersBeforeTech
      ) {
        const techPriority =
          strategy === 'eco_boom'
            ? (['gather_1', 'armor_1', 'attack_1', 'armor_2', 'attack_2'] as const)
            : strategy === 'tech_elite'
              ? (['attack_1', 'armor_1', 'attack_2', 'armor_2', 'range_1'] as const)
              : strategy === 'rush_army'
                ? (['attack_1', 'range_1', 'armor_1'] as const)
                : (['armor_1', 'range_1', 'attack_1', 'gather_1', 'range_2'] as const);
        for (const techId of techPriority) {
          if (priv.researchedTechs.includes(techId)) continue;
          const tSpec = KINGDOM_WAR_TECH_SPECS[techId];
          if (priv.townHallLevel < tSpec.requiredTownHall) continue;
          if (tSpec.prerequisite && !priv.researchedTechs.includes(tSpec.prerequisite)) continue;
          if (
            priv.resources.wood >= tSpec.woodCost &&
            priv.resources.gold >= tSpec.goldCost &&
            priv.resources.food >= tSpec.foodCost
          ) {
            if (isReadyForKey(ctx, `kw:tech:${techId}`, 1_600, 3_200)) {
              return { kind: 'action', action: { type: 'RESEARCH_TECH', techId } };
            }
            break;
          }
        }
      }

      // 7) Ara sıra keşif gözcüsü gönder (altın bolsa)
      if (
        priv.scoutReports.length === 0 &&
        priv.scoutCooldownEndsAt === null &&
        priv.resources.gold >= KINGDOM_WAR_SCOUT_COST_GOLD + 120 &&
        priv.soldiers.length >= 4
      ) {
        const enemy = pub.players.find((p) => p.id !== ctx.botId && !p.isRemoved);
        if (enemy && isReadyForKey(ctx, `kw:scout:${ctx.botId}`, 2_500, 5_000)) {
          return { kind: 'action', action: { type: 'SCOUT_PLAYER', targetPlayerId: enemy.id } };
        }
      }

      // 8) Kışladan strateji & krallık sinerjisine uygun asker (ve Sv.3'te elit!) eğit
      if (priv.population.used < priv.population.max && priv.barracksQueue.length < 2) {
        const useElite =
          priv.townHallLevel >= KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL &&
          priv.barracksLevel >= KINGDOM_WAR_ELITE_REQUIRED_BARRACKS &&
          (strategy === 'tech_elite' || ctx.rng() < 0.45);
        const unitFocus = ctx.memory.get(`kw:unitFocus:${ctx.botId}`) as string | undefined;

        const weightedPool: Array<{
          unitType: (typeof KINGDOM_WAR_UNIT_TYPES)[number];
          isElite: boolean;
        }> = [];
        for (const u of KINGDOM_WAR_UNIT_TYPES) {
          const spec = KINGDOM_WAR_UNIT_SPECS[u];
          if (
            priv.townHallLevel < spec.requiredTownHall ||
            priv.barracksLevel < spec.requiredBarracks
          ) {
            continue;
          }
          // Keşiş en fazla ordunun %20'si kadar olsun (yalnız keşiş spam'i önle)
          if (
            u === 'monk' &&
            priv.unitCounts.monk >= Math.max(1, Math.floor(priv.soldiers.length * 0.2))
          ) {
            continue;
          }
          const tryElite = useElite && spec.supportsElite;
          const cost = getKingdomWarUnitCost(u, tryElite, priv.kingdomId);
          const canAfford =
            priv.resources.food >= cost.food &&
            priv.resources.wood >= cost.wood &&
            priv.resources.gold >= cost.gold;
          const fallbackCost = getKingdomWarUnitCost(u, false, priv.kingdomId);
          const canAffordBase =
            priv.resources.food >= fallbackCost.food &&
            priv.resources.wood >= fallbackCost.wood &&
            priv.resources.gold >= fallbackCost.gold;

          if (!canAfford && !canAffordBase) continue;
          const entry = { unitType: u, isElite: canAfford ? tryElite : false };
          let weight = 1;
          if (unitFocus === u) weight += 4;
          else if (unitFocus === 'elite_heavy' && entry.isElite) weight += 3;
          else if (
            (priv.kingdomId === 'iron' && u === 'infantry') ||
            (priv.kingdomId === 'forest' && u === 'archer') ||
            (priv.kingdomId === 'guardian' && u === 'lancer') ||
            (strategy === 'balanced_fort' && (u === 'shieldbearer' || u === 'archer'))
          ) {
            weight += 2;
          }
          for (let w = 0; w < weight; w += 1) {
            weightedPool.push(entry);
          }
        }

        if (weightedPool.length > 0) {
          if (
            !isReadyForKey(
              ctx,
              `kw:unit:${priv.soldiers.length}:${priv.barracksQueue.length}`,
              1_100,
              2_600,
            )
          ) {
            return null;
          }
          const chosen = pick(weightedPool, ctx.rng) ?? weightedPool[0]!;
          return {
            kind: 'action',
            action: {
              type: 'TRAIN_UNIT',
              unitType: chosen.unitType,
              isElite: chosen.isElite || undefined,
            },
          };
        }
      }

      return null;
    }

    case PIRATE_ISLANDS_GAME_ID: {
      const pub = ctx.publicState as PirateIslandsPublicState | null;
      const priv = ctx.privateState as PirateIslandsPrivateState | null;
      if (!pub || !priv || pub.phase === 'FINISHED') return null;

      const mePub = pub.players.find((p) => p.id === ctx.botId);
      const otherConnected = pub.players.filter((p) => p.id !== ctx.botId && p.isConnected);
      const anyOtherReady = otherConnected.some((p) => p.isReady);

      if (pub.phase === 'ISLAND') {
        if (anyOtherReady && mePub && !mePub.isReady) {
          return { kind: 'action', action: { type: 'TOGGLE_READY' } };
        }

        const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[pub.durationMode];

        // Aktif olay ödülü varsa kap
        if (
          pub.activeEvent &&
          !priv.eventClaimed &&
          (pub.activeEvent.kind === 'treasure_map' ||
            (pub.activeEvent.kind === 'merchant_ship' && priv.resources.gold >= 90))
        ) {
          if (isReadyForKey(ctx, `pi:ev:${pub.activeEvent.id}`, 600, 1400)) {
            return { kind: 'action', action: { type: 'CLAIM_EVENT' } };
          }
        }

        // Boş arsaya bina kur
        if (!priv.activeUpgrade) {
          const emptyIdx = priv.plots.findIndex((p) => p === null);
          if (emptyIdx !== -1) {
            const buildOrder = PIRATE_PLOT_BUILDING_IDS.filter((id) => priv.buildings[id] === 0);
            for (const bId of buildOrder) {
              const cost = getPirateBuildingBuildCost(bId, pub.durationMode);
              if (
                priv.resources.gold >= cost.gold &&
                priv.resources.wood >= cost.wood &&
                priv.resources.iron >= cost.iron
              ) {
                if (!isReadyForKey(ctx, `pi:plot:${emptyIdx}:${bId}`, 700, 1500)) return null;
                return {
                  kind: 'action',
                  action: { type: 'BUILD_ON_PLOT', plotIndex: emptyIdx, buildingId: bId },
                };
              }
            }
          }
        }

        // Boşta işçi varsa kurulu üretim binalarına ata
        if (priv.workers.unassigned > 0) {
          for (const wb of ['lumber', 'forge', 'market'] as const) {
            if (priv.buildings[wb] >= 1) {
              if (!isReadyForKey(ctx, `pi:wrk:${wb}:${priv.workers[wb]}`, 500, 1200)) return null;
              return {
                kind: 'action',
                action: {
                  type: 'SET_BUILDING_WORKERS',
                  buildingId: wb,
                  count: priv.workers[wb] + 1,
                },
              };
            }
          }
        }

        const maxWorkers = getPirateMaxWorkersForTavern(priv.buildings.tavern, pub.durationMode);
        const recruitCost = getPirateWorkerRecruitCostGold(priv.workers.total, pub.durationMode);
        if (priv.workers.total < maxWorkers && priv.resources.gold >= recruitCost) {
          if (!isReadyForKey(ctx, `pi:rec:${priv.workers.total}`, 800, 1800)) return null;
          return { kind: 'action', action: { type: 'RECRUIT_WORKER' } };
        }

        if (!priv.activeUpgrade) {
          for (const bId of PIRATE_BUILDING_IDS) {
            const curLv = priv.buildings[bId];
            if (curLv < 1 || curLv >= modeSpec.maxBuildingLevel) continue;
            if (bId !== 'governor' && curLv >= priv.buildings.governor) continue;
            const cost = getPirateBuildingUpgradeCost(bId, curLv + 1, pub.durationMode);
            if (
              priv.resources.gold >= cost.gold &&
              priv.resources.wood >= cost.wood &&
              priv.resources.iron >= cost.iron
            ) {
              if (!isReadyForKey(ctx, `pi:bld:${bId}:${curLv}`, 900, 2000)) return null;
              return { kind: 'action', action: { type: 'UPGRADE_BUILDING', buildingId: bId } };
            }
          }
        }

        if (!priv.activeExpedition) {
          const expSpec = PIRATE_EXPEDITION_SPECS.safe;
          const costGold = Math.round(expSpec.cost.gold * modeSpec.costScale);
          const costWood = Math.round(expSpec.cost.wood * modeSpec.costScale);
          if (priv.resources.gold >= costGold && priv.resources.wood >= costWood) {
            if (!isReadyForKey(ctx, `pi:exp:${priv.expeditionsCompleted}`, 1000, 2200)) return null;
            return { kind: 'action', action: { type: 'START_EXPEDITION', mode: 'safe' } };
          }
        }
      }

      if (pub.phase === 'SHIPYARD') {
        const hullChoiceKey = `pi:hullDone:${ctx.botId}`;
        if (!ctx.memory.get(hullChoiceKey)) {
          ctx.memory.set(hullChoiceKey, true);
          const preferredHull =
            PIRATE_HULL_IDS[Math.floor(ctx.rng() * PIRATE_HULL_IDS.length)] ?? 'balanced';
          if (preferredHull !== priv.hullId) {
            const hCost = getPirateHullCost(preferredHull, pub.durationMode);
            if (
              priv.resources.gold >= hCost.gold &&
              priv.resources.wood >= hCost.wood &&
              priv.resources.iron >= hCost.iron
            ) {
              if (!isReadyForKey(ctx, `pi:hull:${preferredHull}`, 600, 1400)) return null;
              return { kind: 'action', action: { type: 'SELECT_HULL', hullId: preferredHull } };
            }
          }
        }

        if (priv.modules.length < priv.shipStats.maxSlots) {
          const candidates = shuffle(PIRATE_MODULE_IDS, ctx.rng);
          for (const modId of candidates) {
            const mCost = getPirateModuleCost(modId, pub.durationMode, priv.buildings.shipyard);
            if (
              priv.resources.gold >= mCost.gold &&
              priv.resources.wood >= mCost.wood &&
              priv.resources.iron >= mCost.iron
            ) {
              if (!isReadyForKey(ctx, `pi:mod:${priv.modules.length}`, 600, 1400)) return null;
              return { kind: 'action', action: { type: 'EQUIP_MODULE', moduleId: modId } };
            }
          }
        }

        const spyCost = getPirateSpyCostGold(pub.durationMode);
        const unscouted = pub.players.find((p) => p.id !== ctx.botId && !priv.spyReports[p.id]);
        if (unscouted && priv.resources.gold >= spyCost + 120) {
          if (!isReadyForKey(ctx, `pi:spy:${unscouted.id}`, 800, 1800)) return null;
          return { kind: 'action', action: { type: 'SPY_OPPONENT', targetPlayerId: unscouted.id } };
        }

        if (anyOtherReady && mePub && !mePub.isReady) {
          return { kind: 'action', action: { type: 'TOGGLE_READY' } };
        }
      }

      if (pub.phase === 'BATTLE') {
        const myShip = pub.ships.find((s) => s.playerId === ctx.botId);
        if (!myShip || !myShip.alive) return null;
        const enemies = pub.ships.filter((s) => s.playerId !== ctx.botId && s.alive);
        if (enemies.length === 0) return null;

        let nearest = enemies[0]!;
        let bestDist = Math.hypot(nearest.x - myShip.x, nearest.y - myShip.y);
        for (const e of enemies) {
          const d = Math.hypot(e.x - myShip.x, e.y - myShip.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = e;
          }
        }

        if (myShip.hasMortar && myShip.mortarCooldownMs <= 0 && bestDist <= 640) {
          if (isReadyForKey(ctx, `pi:mortar:${Math.floor(ctx.now / 2000)}`, 300, 900)) {
            const leadX = Math.max(
              50,
              Math.min(2350, nearest.x + Math.cos(nearest.headingRad) * 65),
            );
            const leadY = Math.max(
              50,
              Math.min(1450, nearest.y + Math.sin(nearest.headingRad) * 65),
            );
            return { kind: 'action', action: { type: 'FIRE_MORTAR', x: leadX, y: leadY } };
          }
        }

        if (!isReadyForKey(ctx, `pi:steer:${Math.floor(ctx.now / 1200)}`, 200, 600)) return null;
        // Daralan güvenli alan dışına yaklaşmışsa merkeze dön
        const distFromZone = Math.hypot(myShip.x - pub.safeZone.x, myShip.y - pub.safeZone.y);
        if (distFromZone > pub.safeZone.radius - 110) {
          return {
            kind: 'action',
            action: { type: 'STEER_SHIP', x: pub.safeZone.x, y: pub.safeZone.y },
          };
        }
        // Rakibin arkasına/yanına borda verecek şekilde yörünge hedefi
        const rearAngle = nearest.headingRad + Math.PI + (ctx.rng() - 0.5) * 0.9;
        let goalX = nearest.x + Math.cos(rearAngle) * 190;
        let goalY = nearest.y + Math.sin(rearAngle) * 190;
        goalX = Math.max(90, Math.min(2310, goalX));
        goalY = Math.max(90, Math.min(1410, goalY));
        return { kind: 'action', action: { type: 'STEER_SHIP', x: goalX, y: goalY } };
      }

      return null;
    }

    default:
      return null;
  }
}
