import { z } from 'zod';
import { PARTY_PACK_MAX_PLAYERS } from './partyPackConstants';
import { FORBIDDEN_TEXT_CHARS_RE } from './textUtils';

export const STORY_CHAIN_GAME_ID = 'story-chain';
export const STORY_CHAIN_MIN_PLAYERS = 3;
export const STORY_CHAIN_MAX_PLAYERS = PARTY_PACK_MAX_PLAYERS;
export const STORY_CHAIN_MIN_PLAYERS_TO_CONTINUE = 2;
export const STORY_CHAIN_WRITE_DURATION_MS = 60_000;
export const STORY_CHAIN_REVEAL_DURATION_MS = 15_000;
export const STORY_CHAIN_VOTE_DURATION_MS = 30_000;
export const STORY_CHAIN_MIN_TEXT = 2;
export const STORY_CHAIN_MAX_TEXT = 220;

export const storyChainSettingsSchema = z.object({
  writeDurationSeconds: z.union([z.literal(45), z.literal(60), z.literal(90)]).default(60),
  voteDurationSeconds: z.union([z.literal(20), z.literal(30), z.literal(45)]).default(30),
});

export type StoryChainSettings = z.infer<typeof storyChainSettingsSchema>;

export const DEFAULT_STORY_CHAIN_SETTINGS: StoryChainSettings = {
  writeDurationSeconds: 60,
  voteDurationSeconds: 30,
};

export const storySegmentTextSchema = z
  .string({ required_error: 'Cümle metni zorunludur.' })
  .refine(
    (value) => !FORBIDDEN_TEXT_CHARS_RE.test(value),
    'Metinde geçersiz veya görünmez karakterler kullanılamaz.',
  )
  .transform((value) => value.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(STORY_CHAIN_MIN_TEXT, `Cümle en az ${STORY_CHAIN_MIN_TEXT} karakter olmalıdır.`)
      .max(STORY_CHAIN_MAX_TEXT, `Cümle en fazla ${STORY_CHAIN_MAX_TEXT} karakter olabilir.`),
  );

export const storyChainGameActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('SUBMIT_SEGMENT'),
    text: storySegmentTextSchema,
  }),
  z.object({
    type: z.literal('NEXT_STORY'),
  }),
  z.object({
    type: z.literal('VOTE_HEART'),
    storyId: z.string().trim().min(1, 'Bir hikaye seçilmelidir.'),
  }),
]);

export type StoryChainGameAction = z.infer<typeof storyChainGameActionSchema>;

export type StoryChainGamePhase = 'WRITING' | 'REVEAL' | 'VOTING' | 'GAME_OVER';

export interface StoryChainPublicPlayer {
  id: string;
  nickname: string;
  isConnected: boolean;
  isRemoved: boolean;
  score: number;
}

export interface StoryChainSegment {
  stepIndex: number;
  authorId: string;
  authorNickname: string;
  text: string;
}

export interface StoryChainStoryPublic {
  id: string;
  ownerId: string;
  ownerNickname: string;
  segments: StoryChainSegment[];
  heartCount?: number;
}

export interface StoryChainGamePublicState {
  phase: StoryChainGamePhase;
  stepIndex: number;
  totalSteps: number;
  revealStoryIndex: number;
  totalStories: number;
  currentRevealStory: StoryChainStoryPublic | null;
  allStoriesForVoting: StoryChainStoryPublic[];
  submittedCount: number;
  votedCount: number;
  totalActiveCount: number;
  phaseEndsAt: number | null;
  serverNow: number;
  players: StoryChainPublicPlayer[];
  statusMessage: string | null;
}

export interface StoryChainGamePrivateState {
  isOpeningStep: boolean;
  previousSentence: string | null;
  mySubmittedText: string | null;
  hasSubmitted: boolean;
  ownStoryId: string | null;
  myHeartStoryId: string | null;
}
