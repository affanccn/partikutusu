import {
  BLUFF_GAME_ID,
  DRAW_GAME_ID,
  MAFIA_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  SPY_GAME_ID,
  TELEPHONE_GAME_ID,
  WORD_CHAIN_GAME_ID,
} from '@parti/shared';

export interface GameVisualMeta {
  id: string;
  name: string;
  tagline: string;
  category: string;
  playersLabel: string;
  estimatedDuration: string;
  coverImage: string;
  accentGradient: string;
  glowShadow: string;
  badgeClass: string;
  featuredOnHome: boolean;
}

export const GAME_CATALOG: Record<string, GameVisualMeta> = {
  [DRAW_GAME_ID]: {
    id: DRAW_GAME_ID,
    name: 'Çiz & Tahmin Et',
    tagline: 'Hızlı çiz, ipuçlarını yakala ve rakiplerinden önce kelimeyi bil!',
    category: 'Çizim',
    playersLabel: '2-12 oyuncu',
    estimatedDuration: '5-10 dk',
    coverImage: '/images/games/draw-game.jpg',
    accentGradient: 'from-amber-400 via-orange-500 to-pink-500',
    glowShadow: 'hover:shadow-orange-500/25',
    badgeClass: 'bg-orange-500/20 text-orange-200 border-orange-400/30',
    featuredOnHome: true,
  },
  [TELEPHONE_GAME_ID]: {
    id: TELEPHONE_GAME_ID,
    name: 'Çizim Telefonu',
    tagline: 'Cümle yaz, çiz, çizimi tahmin et; zincirin sonunda kahkahaya boğul!',
    category: 'Parti & Çizim',
    playersLabel: '3-12 oyuncu',
    estimatedDuration: '8-15 dk',
    coverImage: '/images/games/telephone-game.jpg',
    accentGradient: 'from-pink-500 via-fuchsia-500 to-purple-500',
    glowShadow: 'hover:shadow-pink-500/25',
    badgeClass: 'bg-pink-500/20 text-pink-200 border-pink-400/30',
    featuredOnHome: true,
  },
  [SPY_GAME_ID]: {
    id: SPY_GAME_ID,
    name: 'Ajan Kim?',
    tagline: 'Herkes mekanı biliyor ama aranızda rol yapan bir ajan saklanıyor!',
    category: 'Blöf & Dedektif',
    playersLabel: '3-12 oyuncu',
    estimatedDuration: '5-10 dk',
    coverImage: '/images/games/spy-game.jpg',
    accentGradient: 'from-yellow-400 via-amber-500 to-orange-500',
    glowShadow: 'hover:shadow-amber-500/25',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
    featuredOnHome: true,
  },
  [BLUFF_GAME_ID]: {
    id: BLUFF_GAME_ID,
    name: 'Yalan Makinesi',
    tagline: 'Kimsenin bilmediği gerçeklere en inandırıcı yalanı sen uydur!',
    category: 'Bilgi & Blöf',
    playersLabel: '3-12 oyuncu',
    estimatedDuration: '7-12 dk',
    coverImage: '/images/games/bluff-game.jpg',
    accentGradient: 'from-rose-500 via-pink-500 to-orange-400',
    glowShadow: 'hover:shadow-rose-500/25',
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
    featuredOnHome: true,
  },
  [WORD_CHAIN_GAME_ID]: {
    id: WORD_CHAIN_GAME_ID,
    name: 'Kelime Zinciri',
    tagline: 'Son harften yeni kelime türet; süre dolmadan ya da itiraza takılmadan kal!',
    category: 'Kelime & Hız',
    playersLabel: '2-12 oyuncu',
    estimatedDuration: '5 dk',
    coverImage: '/images/games/word-chain.jpg',
    accentGradient: 'from-violet-500 via-purple-500 to-fuchsia-500',
    glowShadow: 'hover:shadow-purple-500/25',
    badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/30',
    featuredOnHome: true,
  },
  [MAFIA_GAME_ID]: {
    id: MAFIA_GAME_ID,
    name: 'Mafya / Kasaba',
    tagline: 'Gece mafya avlanırken doktor korur, dedektif araştırır; gündüz oylama başlar.',
    category: 'Rol & Strateji',
    playersLabel: '5-12 oyuncu',
    estimatedDuration: '10-15 dk',
    coverImage: '/images/games/mafia-game.jpg',
    accentGradient: 'from-indigo-500 via-purple-600 to-pink-500',
    glowShadow: 'hover:shadow-indigo-500/25',
    badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/30',
    featuredOnHome: true,
  },
  [SECRET_COUNTER_GAME_ID]: {
    id: SECRET_COUNTER_GAME_ID,
    name: 'Gizli Sayaç',
    tagline: 'Ortak sayacı hedefe taşırken yalnızca sana özel gizli sayını kontrol et.',
    category: 'Hızlı Test',
    playersLabel: '2-12 oyuncu',
    estimatedDuration: '2 dk',
    coverImage: '/images/games/secret-counter.jpg',
    accentGradient: 'from-cyan-400 via-violet-500 to-purple-500',
    glowShadow: 'hover:shadow-violet-500/25',
    badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
    featuredOnHome: false,
  },
};

export const HOME_FEATURED_GAMES: GameVisualMeta[] = Object.values(GAME_CATALOG).filter(
  (g) => g.featuredOnHome,
);

export function getGameVisualMeta(gameId: string): GameVisualMeta {
  return (
    GAME_CATALOG[gameId] ?? {
      id: gameId,
      name: gameId,
      tagline: 'Arkadaşlarınla eğlenceli parti oyunu!',
      category: 'Parti',
      playersLabel: '2-12 oyuncu',
      estimatedDuration: '5-10 dk',
      coverImage: '/images/games/secret-counter.jpg',
      accentGradient: 'from-violet-500 to-pink-500',
      glowShadow: 'hover:shadow-violet-500/25',
      badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
      featuredOnHome: false,
    }
  );
}
