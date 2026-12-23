'use client';

import { Eye, Flag, Trophy } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { JoinRoomCard } from '../../../components/JoinRoomCard';
import { LobbyView } from '../../../components/LobbyView';
import { RoomPlayersProvider } from '../../../components/RoomPlayersContext';
import { RoomReactionsLayer } from '../../../components/RoomReactionsLayer';
import { GameHost } from '../../../components/games/GameHost';
import { useConnectionState, useRoom } from '../../../hooks/useRoom';
import { useWakeLock } from '../../../hooks/useWakeLock';
import { withDevSlotQuery } from '../../../lib/sessionStorage';

const RandomGameWheelModal = dynamic(
  () => import('../../../components/RandomGameWheelModal').then((m) => m.RandomGameWheelModal),
  { ssr: false },
);

const TournamentStageView = dynamic(
  () => import('../../../components/TournamentStageView').then((m) => m.TournamentStageView),
  { ssr: false },
);

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = typeof params.code === 'string' ? params.code : '';
  const isValidCode = /^\d{4}$/.test(roomCode);
  const { status, isWakingUp, hasTimedOut, configError, retryNow } = useConnectionState();
  const roomState = useRoom(isValidCode ? roomCode : '');
  const [confirmEndTournament, setConfirmEndTournament] = useState(false);

  const {
    room,
    gamePublic,
    gamePrivate,
    gameStreamSnapshot,
    session,
    isRestoring,
    isActionPending,
    errorMessage,
    noticeMessage,
    kickedReason,
    randomPick,
    clearError,
    clearNotice,
    clearRandomPick,
    joinWithNickname,
    leaveRoom,
    setReady,
    setColor,
    setAppearance,
    selectKingdom,
    selectGame,
    pickRandomGame,
    updateGameSettings,
    kickPlayer,
    transferHost,
    setProfanityFilter,
    addDevBot,
    removeDevBots,
    startGame,
    startTournament,
    continueTournament,
    endTournamentEarly,
    rematchTournament,
    sendGameAction,
    sendGameStream,
    subscribeGameStream,
    returnToLobby,
  } = roomState;

  useWakeLock(room?.phase === 'playing');

  if (!isValidCode) {
    return (
      <div className="party-card mx-auto flex w-full max-w-md flex-col gap-4 p-6 text-center">
        <h1 className="font-display text-xl font-bold text-white">Geçersiz Oda Kodu</h1>
        <p className="text-sm text-indigo-200/75">Oda kodları 4 haneli sayılardan oluşur.</p>
        <Link
          href="/"
          className="veylo-btn-primary inline-flex min-h-[48px] items-center justify-center rounded-2xl px-4 font-extrabold text-white"
        >
          Ana Ekrana Dön
        </Link>
      </div>
    );
  }

  if (kickedReason) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-3xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
        <h1 className="font-display text-xl font-bold text-rose-200">Odadan Çıkarıldın</h1>
        <p className="text-sm text-rose-200/90">{kickedReason}</p>
        <Link
          href="/"
          className="inline-flex h-12 items-center justify-center rounded-2xl bg-white px-4 font-bold text-slate-950"
        >
          Ana Ekrana Dön
        </Link>
      </div>
    );
  }

  if (configError) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-3xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
        <h1 className="font-display text-xl font-bold text-rose-200">Yapılandırma Hatası</h1>
        <p className="text-sm text-rose-200/90">{configError}</p>
      </div>
    );
  }

  if (isRestoring) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="party-card flex w-full max-w-sm flex-col gap-3 px-6 py-5 text-center text-sm text-indigo-100">
          <span>
            {isWakingUp ? 'Sunucu uyanıyor, 30-60 saniye sürebilir…' : 'Odaya bağlanılıyor...'}
          </span>
          {isWakingUp || hasTimedOut ? (
            <button
              type="button"
              onClick={retryNow}
              className="h-10 rounded-xl border border-amber-400/50 bg-amber-500/20 text-xs font-bold text-amber-100"
            >
              Tekrar Dene
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (!room || !session) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <JoinRoomCard
          initialRoomCode={roomCode}
          lockRoomCode
          isDisabled={status !== 'connected'}
          isSubmitting={isActionPending}
          errorMessage={errorMessage}
          onSubmit={async (_code, nickname, appearance) => {
            await joinWithNickname(nickname, appearance);
          }}
        />
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-white/15 bg-[#081E52] text-sm font-bold text-[#C2D4F4] transition hover:bg-[#0B2A6F]"
        >
          Ana Ekrana Dön
        </Link>
      </div>
    );
  }

  const isHost = room.hostPlayerId === session.playerId;
  const tournament = room.tournament;
  const isTournamentPlayingGame = tournament !== null && tournament.phase === 'PLAYING_GAME';
  const isTournamentStageScreen = tournament !== null && tournament.phase !== 'PLAYING_GAME';

  return (
    <RoomPlayersProvider players={room.players} hostPlayerId={room.hostPlayerId}>
      <div
        className={`mx-auto flex w-full flex-col gap-4 ${
          room.phase === 'lobby' ? 'w-full' : 'max-w-4xl'
        }`}
      >
        {/* Oda Üst Çubuğu: Oda Kodu, Turnuva Durumu ve İzole Emoji Tepki Çubuğu */}
        <div
          data-room-chrome
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#081E52]/95 px-3.5 py-2 shadow-md backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl border border-[#FF9500]/40 bg-[#05143B] px-2.5 py-1 font-mono text-xs font-black tracking-wider text-[#FF9500]">
              Oda #{room.code}
            </span>

            {tournament ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF9500]/45 bg-[#FF9500]/15 px-2.5 py-1 text-xs font-extrabold text-[#FFD28A]">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Turnuva {Math.min(tournament.currentGameIndex + 1, tournament.totalGames)}/
                {tournament.totalGames}
              </span>
            ) : null}

            {isTournamentPlayingGame && tournament.activeSubMatch ? (
              <span className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-xs font-bold text-sky-200">
                Maç {tournament.activeSubMatch.index + 1}/{tournament.activeSubMatch.totalMatches}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {isHost && isTournamentPlayingGame ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => setConfirmEndTournament(true)}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 text-xs font-extrabold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Turnuvayı Bitir</span>
                <span className="sm:hidden">Bitir</span>
              </button>
            ) : null}

            <RoomReactionsLayer players={room.players} />
          </div>
        </div>

        {status !== 'connected' ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#FF9500]/50 bg-[#081E52]/95 px-4 py-2.5 text-xs font-bold text-[#FFD28A]"
          >
            <span>
              {isWakingUp
                ? 'Sunucu uyanıyor, bağlantı yeniden kuruluyor…'
                : 'Bağlantı kesildi, yeniden bağlanılıyor…'}
            </span>
            <button
              type="button"
              onClick={retryNow}
              className="min-h-[36px] shrink-0 rounded-xl border border-[#FF9500]/50 bg-[#FF9500]/20 px-3 text-xs font-extrabold text-white transition hover:bg-[#FF9500]/30"
            >
              Tekrar Dene
            </button>
          </div>
        ) : null}

        {noticeMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
          >
            <span>{noticeMessage}</span>
            <button
              type="button"
              onClick={clearNotice}
              className="shrink-0 text-xs font-bold underline"
            >
              Tamam
            </button>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              className="shrink-0 text-xs font-bold underline"
            >
              Kapat
            </button>
          </div>
        ) : null}

        {room.phase === 'lobby' ? (
          <LobbyView
            room={room}
            currentPlayerId={session.playerId}
            isActionPending={isActionPending}
            onToggleReady={setReady}
            onSelectColor={setColor}
            onSelectAppearance={setAppearance}
            onSelectKingdom={selectKingdom}
            onSelectGame={selectGame}
            onPickRandomGame={pickRandomGame}
            onStartTournament={startTournament}
            onUpdateGameSettings={updateGameSettings}
            onKickPlayer={kickPlayer}
            onTransferHost={transferHost}
            onSetProfanityFilter={setProfanityFilter}
            onAddDevBot={addDevBot}
            onRemoveDevBots={removeDevBots}
            onStartGame={async (matchPlayerIds) => {
              await startGame(matchPlayerIds ? { matchPlayerIds } : undefined);
            }}
            onLeaveRoom={async () => {
              await leaveRoom();
              router.push(withDevSlotQuery('/'));
            }}
          />
        ) : isTournamentStageScreen && tournament ? (
          <TournamentStageView
            tournament={tournament}
            players={room.players}
            currentPlayerId={session.playerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onContinue={continueTournament}
            onEndEarly={endTournamentEarly}
            onRematch={rematchTournament}
            onReturnToLobby={returnToLobby}
            onChangeAppearance={setAppearance}
          />
        ) : (
          <>
            {gamePrivate?.isSpectator ? (
              <div
                role="status"
                className="flex items-center justify-center gap-2 rounded-2xl border border-sky-400/35 bg-sky-500/15 px-4 py-2.5 text-xs font-extrabold text-sky-200"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                {tournament
                  ? 'İzliyor — Bu 2 kişilik eşleşmede izleyici modundasın; sıradaki maçta sen oynayacaksın!'
                  : 'İzliyor — Bu 2 kişilik maçı izliyorsun; tepki gönderebilirsin!'}
              </div>
            ) : null}
            <GameHost
              gamePublic={gamePublic}
              gamePrivate={gamePrivate}
              gameStreamSnapshot={gameStreamSnapshot}
              currentPlayerId={session.playerId}
              isHost={isHost}
              isActionPending={isActionPending}
              actionError={errorMessage}
              onClearError={clearError}
              onAction={sendGameAction}
              onSendStream={sendGameStream}
              onSubscribeStream={subscribeGameStream}
              onReturnToLobby={returnToLobby}
              onPlayAgain={
                isHost && !tournament
                  ? async () => {
                      await returnToLobby();
                      await startGame();
                    }
                  : undefined
              }
            />
          </>
        )}

        {/* Rastgele Oyun Çarkı Modalı */}
        {room.phase === 'lobby' && randomPick ? (
          <RandomGameWheelModal
            pick={randomPick}
            isHost={isHost}
            isActionPending={isActionPending}
            onStartPickedGame={async (gameId) => {
              await selectGame(gameId);
              clearRandomPick();
              await startGame();
            }}
            onSpinAgain={async (filter) => {
              await pickRandomGame(filter);
            }}
            onClose={clearRandomPick}
          />
        ) : null}

        {/* Turnuvayı Erken Bitirme Sayfa İçi Onay Penceresi */}
        {confirmEndTournament ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="topbar-end-tournament-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          >
            <div className="party-card flex w-full max-w-sm flex-col gap-4 border-rose-400/40 bg-[#071B4C] p-5">
              <h2
                id="topbar-end-tournament-title"
                className="font-display text-lg font-black text-white"
              >
                Turnuvayı erken bitirmek istiyor musun?
              </h2>
              <p className="text-xs leading-relaxed text-slate-300">
                Aktif oyun sonlandırılacak ve mevcut puanlara göre final podyumu açılacak.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmEndTournament(false)}
                  className="min-h-11 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-extrabold text-slate-200 hover:bg-white/10"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => {
                    setConfirmEndTournament(false);
                    void endTournamentEarly();
                  }}
                  className="min-h-11 flex-1 rounded-xl bg-rose-500 px-4 text-xs font-black text-white hover:bg-rose-400"
                >
                  Evet, Bitir
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </RoomPlayersProvider>
  );
}
