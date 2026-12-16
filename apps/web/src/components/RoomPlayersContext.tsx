'use client';

import type { PublicPlayer } from '@parti/shared';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

interface RoomPlayersContextValue {
  playersById: ReadonlyMap<string, PublicPlayer>;
  hostPlayerId: string;
}

const EMPTY_VALUE: RoomPlayersContextValue = {
  playersById: new Map(),
  hostPlayerId: '',
};

const RoomPlayersContext = createContext<RoomPlayersContextValue>(EMPTY_VALUE);

export function RoomPlayersProvider({
  players,
  hostPlayerId,
  children,
}: {
  players: readonly PublicPlayer[];
  hostPlayerId: string;
  children: ReactNode;
}) {
  const value = useMemo<RoomPlayersContextValue>(
    () => ({
      playersById: new Map(players.map((p) => [p.id, p])),
      hostPlayerId,
    }),
    [players, hostPlayerId],
  );

  return <RoomPlayersContext.Provider value={value}>{children}</RoomPlayersContext.Provider>;
}

export function useRoomPlayer(playerId?: string): PublicPlayer | undefined {
  const { playersById } = useContext(RoomPlayersContext);
  return playerId ? playersById.get(playerId) : undefined;
}

export function useRoomPlayersMap(): ReadonlyMap<string, PublicPlayer> {
  return useContext(RoomPlayersContext).playersById;
}
