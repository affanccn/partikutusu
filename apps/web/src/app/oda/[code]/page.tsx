'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { JoinRoomCard } from '../../../components/JoinRoomCard';
import { LobbyView } from '../../../components/LobbyView';
import { GameHost } from '../../../components/games/GameHost';
import { useConnectionState, useRoom } from '../../../hooks/useRoom';
import { useWakeLock } from '../../../hooks/useWakeLock';
import { withDevSlotQuery } from '../../../lib/sessionStorage';

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const roomCode = typeof params.code === 'string' ? params.code : '';
  const isValidCode = /^\d{4}$/.test(roomCode);
  const { status, isWakingUp, hasTimedOut, configError, retryNow } = useConnectionState();
  const roomState = useRoom(isValidCode ? roomCode : '');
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
    clearError,
    clearNotice,
    joinWithNickname,
    leaveRoom,
    setReady,
    setColor,
    selectGame,
    updateGameSettings,
    kickPlayer,
    transferHost,
    setProfanityFilter,
    addDevBot,
    removeDevBots,
    startGame,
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
          className="party-glow-orange inline-flex h-12 items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 px-4 font-extrabold text-slate-950"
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
          onSubmit={async (_code, nickname) => {
            await joinWithNickname(nickname);
          }}
        />
        <Link
          href="/"
          className="inline-flex h-12 items-center justify-center rounded-2xl border border-indigo-400/20 bg-[#120e2e] text-sm font-bold text-indigo-200 transition hover:bg-[#191440]"
        >
          Ana Ekrana Dön
        </Link>
      </div>
    );
  }

  return (
    <div
      className={`mx-auto flex w-full flex-col gap-4 ${
        room.phase === 'lobby' ? 'w-full' : 'max-w-4xl'
      }`}
    >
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
          onSelectGame={selectGame}
          onUpdateGameSettings={updateGameSettings}
          onKickPlayer={kickPlayer}
          onTransferHost={transferHost}
          onSetProfanityFilter={setProfanityFilter}
          onAddDevBot={addDevBot}
          onRemoveDevBots={removeDevBots}
          onStartGame={async () => {
            await startGame();
          }}
          onLeaveRoom={async () => {
            await leaveRoom();
            router.push(withDevSlotQuery('/'));
          }}
        />
      ) : (
        <GameHost
          gamePublic={gamePublic}
          gamePrivate={gamePrivate}
          gameStreamSnapshot={gameStreamSnapshot}
          currentPlayerId={session.playerId}
          isHost={room.hostPlayerId === session.playerId}
          isActionPending={isActionPending}
          actionError={errorMessage}
          onClearError={clearError}
          onAction={sendGameAction}
          onSendStream={sendGameStream}
          onSubscribeStream={subscribeGameStream}
          onReturnToLobby={returnToLobby}
        />
      )}
    </div>
  );
}
