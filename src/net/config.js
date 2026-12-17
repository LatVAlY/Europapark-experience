// Address of the multiplayer server, e.g. 'wss://your-park-server.onrender.com'.
// Leave empty to use the server that served this page (the normal case when the game runs from server/server.js).
// A "?server=wss://…" in the page address overrides it.
export const SERVER = import.meta.env.VITE_PARK_SERVER || '';
