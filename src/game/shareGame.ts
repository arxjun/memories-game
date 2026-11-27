export interface KalikkalamWindowGlobals {
  __KALIKKALAM_STANDALONE__?: boolean;
  __KALIKKALAM_ONLINE_URL__?: string;
  __KALIKKALAM_ASSETS__?: Record<string, string>;
}

function getGlobals(): KalikkalamWindowGlobals {
  return window as unknown as KalikkalamWindowGlobals;
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'file:' || Boolean(getGlobals().__KALIKKALAM_STANDALONE__);
}

export function getHostedGameUrl(): string {
  if (typeof window === 'undefined') return '';
  const injected = getGlobals().__KALIKKALAM_ONLINE_URL__;
  if (injected && /^https?:\/\//i.test(injected)) {
    return injected.replace(/\/+$/, '');
  }
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    return window.location.origin;
  }
  return '';
}

export function resolveAssetUrl(assetPath: string): string {
  if (typeof window === 'undefined') return assetPath;
  const map = getGlobals().__KALIKKALAM_ASSETS__;
  if (map && typeof map[assetPath] === 'string') {
    return map[assetPath];
  }
  return assetPath;
}

export function buildShareUrl(roomCode?: string): string {
  const base = getHostedGameUrl();
  if (!base) return '';
  if (roomCode && roomCode.trim()) {
    return `${base}/?room=${encodeURIComponent(roomCode.trim().toUpperCase())}`;
  }
  return base;
}

function buildOfflineStandaloneBlob(): Blob {
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const rootEl = clone.querySelector('#root');
  if (rootEl) {
    rootEl.innerHTML = '';
  }
  const html = `<!doctype html>\n${clone.outerHTML}`;
  return new Blob([html], { type: 'text/html;charset=utf-8' });
}

export async function fetchStandaloneBundleBlob(): Promise<Blob> {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return buildOfflineStandaloneBlob();
  }

  const base = window.location.protocol.startsWith('http')
    ? ''
    : getHostedGameUrl();

  if (isStandaloneMode() && !base) {
    return buildOfflineStandaloneBlob();
  }

  try {
    const res = await fetch(`${base}/api/export-standalone`);
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    return await res.blob();
  } catch (err) {
    if (isStandaloneMode()) {
      return buildOfflineStandaloneBlob();
    }
    throw err;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function downloadStandaloneGame(): Promise<void> {
  const blob = await fetchStandaloneBundleBlob();
  triggerBlobDownload(blob, 'Kalikkalam-Playable.html');
}

export async function downloadItchBundle(): Promise<void> {
  const base = window.location.protocol.startsWith('http')
    ? ''
    : getHostedGameUrl();
  if (!base && isStandaloneMode()) {
    throw new Error('Open the online server to download the itch.io ZIP package.');
  }
  const res = await fetch(`${base}/api/export-itch`);
  if (!res.ok) {
    throw new Error(`itch.io bundle export failed (${res.status})`);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, 'Kalikkalam-itch-html5.zip');
}

export interface ShareOutcome {
  kind: 'shared-file' | 'shared-link' | 'downloaded-fallback' | 'copied' | 'cancelled';
  message: string;
}

export async function shareStandaloneGameFile(): Promise<ShareOutcome> {
  const blob = await fetchStandaloneBundleBlob();
  const file = new File([blob], 'Kalikkalam-Playable.html', { type: 'text/html' });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };

  if (typeof nav.share === 'function' && typeof nav.canShare === 'function') {
    const shareData: ShareData = {
      title: 'Kalikkalam — Kerala Childhood Hide & Seek',
      text: 'Play Kalikkalam offline in any browser! Download & open Kalikkalam-Playable.html.',
      files: [file],
    };
    if (nav.canShare(shareData)) {
      try {
        await nav.share(shareData);
        return {
          kind: 'shared-file',
          message: 'Single-file game shared successfully!',
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return { kind: 'cancelled', message: 'Share cancelled.' };
        }
      }
    }
  }

  triggerBlobDownload(blob, 'Kalikkalam-Playable.html');
  return {
    kind: 'downloaded-fallback',
    message:
      'Kalikkalam-Playable.html downloaded! Send that single file via WhatsApp, Telegram, or Email to share.',
  };
}

export async function shareOrCopyGameLink(options?: {
  roomCode?: string;
  customText?: string;
}): Promise<ShareOutcome> {
  const url = buildShareUrl(options?.roomCode);
  if (!url) {
    return shareStandaloneGameFile();
  }

  const title = options?.roomCode
    ? `Join my Kalikkalam room (${options.roomCode})`
    : 'Kalikkalam — Kerala Childhood Hide & Seek';
  const text =
    options?.customText ??
    (options?.roomCode
      ? `Join my Kalikkalam hide-and-seek room (${options.roomCode}) across Kerala compounds!`
      : 'Play Kalikkalam — nostalgic Kerala childhood hide & seek across Thangamudi, Alappuzha & Trivandrum!');

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return { kind: 'shared-link', message: 'Game invite shared!' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { kind: 'cancelled', message: 'Share cancelled.' };
      }
    }
  }

  try {
    await navigator.clipboard?.writeText(options?.customText ? `${text}\n${url}` : url);
    return { kind: 'copied', message: 'Game link copied to clipboard!' };
  } catch {
    return { kind: 'cancelled', message: `Share this link: ${url}` };
  }
}
