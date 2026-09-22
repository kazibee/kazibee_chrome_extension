const status = document.querySelector<HTMLElement>('#status')!;
const reconnect = document.querySelector<HTMLButtonElement>('#reconnect')!;

type ConnectionStatus = { connected: boolean; port: number | null };

function render(state: ConnectionStatus) {
  status.textContent = state.connected ? 'Connected to Kazibee on port ' + state.port : 'Looking for the Kazibee desktop app… start it and this connects automatically.';
  status.dataset.connected = String(state.connected);
}

async function refresh(kind: 'status' | 'reconnect' = 'status') {
  try { render(await chrome.runtime.sendMessage({ kind }) as ConnectionStatus); }
  catch { status.textContent = 'Extension worker unavailable — reopen this popup.'; }
}

reconnect.addEventListener('click', () => void refresh('reconnect'));
setInterval(() => void refresh(), 1000);
void refresh();

export {};
