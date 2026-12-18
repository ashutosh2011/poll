# connection.py
import asyncio
import json
import logging
from typing import Dict

from fastapi import WebSocket

log = logging.getLogger("quizlive.connection")


class ConnectionManager:
    """Tracks active WebSocket connections per quiz session."""

    def __init__(self):
        # session_code -> {player_id: WebSocket}
        self.active_connections: Dict[str, Dict[str, WebSocket]] = {}

    async def connect(self, websocket: WebSocket, session_code: str, player_id: str):
        await websocket.accept()
        self.active_connections.setdefault(session_code, {})[player_id] = websocket

    def disconnect(self, session_code: str, player_id: str):
        room = self.active_connections.get(session_code)
        if room and player_id in room:
            del room[player_id]
            if not room:
                del self.active_connections[session_code]

    def connection_count(self, session_code: str) -> int:
        return len(self.active_connections.get(session_code, {}))

    def get(self, session_code: str, player_id: str):
        return self.active_connections.get(session_code, {}).get(player_id)

    async def send(self, session_code: str, player_id: str, message: dict) -> bool:
        ws = self.get(session_code, player_id)
        if ws is None:
            return False
        return await self._safe_send(ws, message, player_id)

    async def broadcast(self, session_code: str, message: dict):
        room = dict(self.active_connections.get(session_code, {}))
        await asyncio.gather(*(self._safe_send(ws, message, pid) for pid, ws in room.items()))

    async def close(self, session_code: str, player_id: str, code: int = 1000):
        ws = self.get(session_code, player_id)
        self.disconnect(session_code, player_id)
        if ws is not None:
            try:
                await ws.close(code=code)
            except Exception:  # noqa: BLE001
                pass

    async def _safe_send(self, websocket: WebSocket, message: dict, player_id: str) -> bool:
        """Sends one message; never raises (a dead socket is cleaned up by its own receive loop)."""
        try:
            await websocket.send_text(json.dumps(message))
            return True
        except Exception as exc:  # noqa: BLE001
            log.debug("send to %s failed: %s", player_id, exc)
            return False


manager = ConnectionManager()
