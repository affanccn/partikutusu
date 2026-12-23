'use client';

import {
  STORY_CHAIN_MAX_TEXT,
  STORY_CHAIN_MIN_TEXT,
  type StoryChainGamePrivateState,
  type StoryChainGamePublicState,
} from '@parti/shared';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Heart,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface StoryChainGameViewProps {
  publicState: StoryChainGamePublicState;
  privateState: StoryChainGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function StoryChainGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: StoryChainGameViewProps) {
  const [textInput, setTextInput] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setSpeechSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    setTextInput('');
  }, [publicState.stepIndex]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [publicState.phase, publicState.revealStoryIndex]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Hikaye Zinciri Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const cleanedLength = textInput.trim().replace(/\s+/g, ' ').length;

  const handleSubmitSegment = (event: FormEvent) => {
    event.preventDefault();
    if (cleanedLength < STORY_CHAIN_MIN_TEXT || cleanedLength > STORY_CHAIN_MAX_TEXT) {
      return;
    }
    void onAction({ type: 'SUBMIT_SEGMENT', text: textInput });
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          {publicState.phase === 'WRITING' ? (
            <span className="rounded-lg bg-indigo-500/25 px-2.5 py-1 text-xs font-bold text-indigo-200">
              Adım {publicState.stepIndex + 1}/{publicState.totalSteps}
            </span>
          ) : publicState.phase === 'REVEAL' ? (
            <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300">
              Hikaye {publicState.revealStoryIndex + 1}/{publicState.totalStories}
            </span>
          ) : (
            <span className="rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-bold text-rose-300">
              Favorini Seç
            </span>
          )}
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {publicState.phase === 'WRITING' ? (
        privateState?.hasSubmitted ? (
          <section className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
            <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            <h2 className="text-base font-extrabold text-white">Cümlen hikayeye eklendi!</h2>
            <p className="text-xs text-indigo-200/80">
              {publicState.submittedCount}/{publicState.totalActiveCount} kişi yazdı
            </p>
          </section>
        ) : (
          <form
            onSubmit={handleSubmitSegment}
            className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4"
          >
            {privateState?.isOpeningStep ? (
              <p className="text-sm font-extrabold text-white">
                Kendi hikayen için eğlenceli bir açılış cümlesi yaz:
              </p>
            ) : (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  Önceki Cümle
                </span>
                <p className="mt-1 text-base font-extrabold text-white">
                  {privateState?.previousSentence ??
                    '(Önceki adım boş geçildi, yeni bir cümleyle devam et!)'}
                </p>
              </div>
            )}

            <textarea
              rows={3}
              value={textInput}
              maxLength={STORY_CHAIN_MAX_TEXT}
              disabled={isActionPending}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="1-2 cümleyle devam ettir..."
              className="w-full rounded-xl border border-indigo-400/30 bg-[#09071a] p-3 text-base font-semibold text-white outline-none focus:border-violet-400"
            />
            <div className="flex items-center justify-between text-[11px] text-indigo-200/70">
              <span>
                {cleanedLength}/{STORY_CHAIN_MAX_TEXT} karakter
              </span>
              <span>
                {publicState.submittedCount}/{publicState.totalActiveCount} kişi yazdı
              </span>
            </div>

            <button
              type="submit"
              disabled={
                isActionPending ||
                cleanedLength < STORY_CHAIN_MIN_TEXT ||
                cleanedLength > STORY_CHAIN_MAX_TEXT
              }
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-pink-500 font-extrabold text-white transition hover:brightness-110 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              Gönder
            </button>
          </form>
        )
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.currentRevealStory ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
              <BookOpen className="h-4 w-4" />
              <span>{publicState.currentRevealStory.ownerNickname} Hikayesi</span>
            </div>

            {speechSupported ? (
              <button
                type="button"
                onClick={() => {
                  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
                    return;
                  }
                  if (isSpeaking) {
                    window.speechSynthesis.cancel();
                    setIsSpeaking(false);
                    return;
                  }
                  const story = publicState.currentRevealStory;
                  if (!story) return;
                  const fullText = story.segments
                    .map((s) => `${s.authorNickname}: ${s.text}`)
                    .join('. ');
                  window.speechSynthesis.cancel();
                  const utterance = new SpeechSynthesisUtterance(fullText);
                  utterance.lang = 'tr-TR';
                  utterance.rate = 1;
                  utterance.onend = () => setIsSpeaking(false);
                  utterance.onerror = () => setIsSpeaking(false);
                  setIsSpeaking(true);
                  window.speechSynthesis.speak(utterance);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
                  isSpeaking
                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                    : 'border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                }`}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    Durdur
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    Sesli Oku
                  </>
                )}
              </button>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            {publicState.currentRevealStory.segments.map((seg) => (
              <div
                key={seg.stepIndex}
                className="flex flex-col gap-1 rounded-xl border border-indigo-400/15 bg-[#05143B]/90 p-3"
              >
                <span className="text-[11px] font-bold text-pink-300">{seg.authorNickname}</span>
                <p className="text-sm font-semibold text-white">{seg.text}</p>
              </div>
            ))}
          </div>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_STORY' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {publicState.revealStoryIndex + 1 >= publicState.totalStories
                ? 'Kalp Oylamasına Geç'
                : 'Sonraki Hikaye'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}

      {publicState.phase === 'VOTING' ? (
        <section className="flex flex-col gap-3">
          <p className="text-center text-xs font-semibold text-indigo-200/80">
            En beğendiğin hikayeye kalp ver (kendi hikayene veremezsin) • {publicState.votedCount}/
            {publicState.totalActiveCount} oy
          </p>

          {publicState.allStoriesForVoting.map((story) => {
            const isOwn = story.id === privateState?.ownStoryId;
            const isSelected = privateState?.myHeartStoryId === story.id;
            return (
              <div
                key={story.id}
                className={`flex flex-col gap-2 rounded-2xl border p-4 ${
                  isSelected
                    ? 'border-rose-400 bg-rose-500/15'
                    : 'border-indigo-400/20 bg-[#081E52]/95'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-300">
                    {story.ownerNickname} {isOwn ? '(Senin Hikayen)' : ''}
                  </span>
                  {!isOwn ? (
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={isActionPending}
                      onClick={() => void onAction({ type: 'VOTE_HEART', storyId: story.id })}
                      className={`inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                        isSelected
                          ? 'bg-rose-500 text-white'
                          : 'border border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${isSelected ? 'fill-white' : ''}`} />
                      {isSelected ? 'Seçildi' : 'Kalp Ver'}
                    </button>
                  ) : null}
                </div>
                <p className="text-xs leading-relaxed text-indigo-100/90">
                  {story.segments.map((s) => s.text).join(' ')}
                </p>
              </div>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
