export const CLIENT_EVENTS = {
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_RECONNECT: 'room:reconnect',
  ROOM_LEAVE: 'room:leave',
  LOBBY_SET_READY: 'lobby:setReady',
  LOBBY_SET_COLOR: 'lobby:setColor',
  LOBBY_SELECT_GAME: 'lobby:selectGame',
  LOBBY_UPDATE_SETTINGS: 'lobby:updateSettings',
  LOBBY_KICK: 'lobby:kick',
  LOBBY_TRANSFER_HOST: 'lobby:transferHost',
  GAME_START: 'game:start',
  GAME_ACTION: 'game:action',
  GAME_STREAM: 'game:stream',
  GAME_RETURN_TO_LOBBY: 'game:returnToLobby',
} as const;

export const SERVER_EVENTS = {
  ROOM_STATE: 'room:state',
  ROOM_KICKED: 'room:kicked',
  ROOM_NOTICE: 'room:notice',
  GAME_PUBLIC_STATE: 'game:publicState',
  GAME_PRIVATE_STATE: 'game:privateState',
  GAME_STREAM: 'game:stream',
  GAME_STREAM_SNAPSHOT: 'game:streamSnapshot',
  SERVER_SHUTTING_DOWN: 'server:shuttingDown',
  SERVER_ERROR: 'server:error',
} as const;
