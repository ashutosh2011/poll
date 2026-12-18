/** Base URL of the FastAPI backend (Render). Set VITE_API_URL in the environment. */
export const API_BASE_URL: string = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');

/** WebSocket base derived from the API URL (http -> ws, https -> wss). */
export const WS_BASE_URL: string = API_BASE_URL.replace(/^http/, 'ws');

export default API_BASE_URL;
