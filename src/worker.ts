import { BrowserControl, ControlError } from './browser-control';
import { BRIDGE_PORTS, BRIDGE_PROTOCOL_VERSION, parseRequest, type BridgeHello, type BridgeResponse } from './protocol';

const RECONNECT_MS = 2000;
const control = new BrowserControl();
let socket: WebSocket | null = null;
let connectedPort: number | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

export type ConnectionStatus = { connected: boolean; port: number | null };

function status(): ConnectionStatus { return { connected: socket?.readyState === WebSocket.OPEN, port: connectedPort }; }

function publish() {
  const { connected } = status();
  void chrome.action.setBadgeText({ text: connected ? 'ON' : '' });
  void chrome.action.setBadgeBackgroundColor({ color: '#2f9e44' });
  void chrome.action.setTitle({ title: connected ? 'Kazibee — connected on port ' + connectedPort : 'Kazibee — looking for the desktop app' });
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => { reconnectTimer = null; void connect(); }, RECONNECT_MS);
}

/** Tries every well-known loopback port; the first accepting socket becomes the desktop link. */
async function connect(): Promise<void> {
  if (socket) return;
  for (const port of BRIDGE_PORTS) {
    const candidate = await open(port);
    if (candidate) { adopt(candidate, port); return; }
  }
  publish();
  scheduleReconnect();
}

function open(port: number): Promise<WebSocket | null> {
  return new Promise(resolve => {
    let ws: WebSocket;
    try { ws = new WebSocket('ws://127.0.0.1:' + port + '/kazibee-browser'); } catch { resolve(null); return; }
    const timer = setTimeout(() => { ws.close(); resolve(null); }, 1500);
    ws.onopen = () => { clearTimeout(timer); resolve(ws); };
    ws.onerror = () => { clearTimeout(timer); resolve(null); };
    ws.onclose = () => { clearTimeout(timer); resolve(null); };
  });
}

function adopt(ws: WebSocket, port: number) {
  socket = ws; connectedPort = port;
  const hello: BridgeHello = { kind: 'hello', version: BRIDGE_PROTOCOL_VERSION, extensionId: chrome.runtime.id };
  ws.send(JSON.stringify(hello));
  ws.onmessage = event => { void dispatch(event.data); };
  ws.onclose = () => { if (socket === ws) { socket = null; connectedPort = null; void control.detachAll(); publish(); scheduleReconnect(); } };
  ws.onerror = () => ws.close();
  publish();
}

async function dispatch(data: unknown) {
  const request = parseRequest(data);
  if (!request) return;
  let response: BridgeResponse;
  try {
    response = { id: request.id, ok: true, value: await control.handle(request.method, request.params) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    response = { id: request.id, ok: false, error: error instanceof ControlError ? error.code + ': ' + message : message };
  }
  try { socket?.send(JSON.stringify(response)); } catch { /* socket closed mid-request; the desktop times out on its side */ }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (message?.kind === 'status') { respond(status()); return false; }
  if (message?.kind === 'reconnect') { socket?.close(); void connect(); respond(status()); return false; }
  return false;
});

// MV3 workers are suspended when idle; each alarm tick re-establishes the link if it dropped.
// 0.5 min is Chrome's minimum alarm period (anything lower is clamped and warned about).
chrome.alarms.create('kazibee-keepalive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => { void connect(); });
chrome.runtime.onStartup.addListener(() => { void connect(); });
chrome.runtime.onInstalled.addListener(() => { void connect(); });
void connect();
