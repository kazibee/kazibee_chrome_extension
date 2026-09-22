/** Wire contract between the Kazibee desktop (WebSocket server on loopback) and this extension. */
declare const __KAZIBEE_BRIDGE_PORTS__: readonly number[] | undefined;
/** Loopback ports tried in order; a test build (`KAZIBEE_BRIDGE_PORTS` at build time) can pin a disposable app instance instead of the user's real one. */
export const BRIDGE_PORTS: readonly number[] = typeof __KAZIBEE_BRIDGE_PORTS__ !== 'undefined' && __KAZIBEE_BRIDGE_PORTS__.length ? __KAZIBEE_BRIDGE_PORTS__ : [47831, 47832, 47833, 47834, 47835];
export const BRIDGE_PROTOCOL_VERSION = 1;

export type BridgeRequest = { id: number; method: string; params: Record<string, unknown> };
export type BridgeResponse = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };
export type BridgeHello = { kind: 'hello'; version: number; extensionId: string };

export type PressKey = 'Enter' | 'Escape' | 'Tab' | 'Backspace' | 'Delete' | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End' | 'PageUp' | 'PageDown';

export const KEY_CODES: Record<PressKey, { code: string; keyCode: number; text?: string }> = {
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Escape: { code: 'Escape', keyCode: 27 },
  Tab: { code: 'Tab', keyCode: 9 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  Delete: { code: 'Delete', keyCode: 46 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
};

export function parseRequest(raw: unknown): BridgeRequest | null {
  if (typeof raw !== 'string') return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const { id, method, params } = parsed as Record<string, unknown>;
  if (!Number.isSafeInteger(id) || typeof method !== 'string' || method.length === 0) return null;
  if (params !== undefined && (!params || typeof params !== 'object' || Array.isArray(params))) return null;
  return { id: id as number, method, params: (params as Record<string, unknown>) ?? {} };
}
