// M1-E4-S07 registers the service worker of the folder build. Not in dev, not from file:// (dist-single).
export function registerServiceWorker(): void {
  if (import.meta.env.PROD && import.meta.env.MODE !== 'single' && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline cache is an extra, never fatal */ });
  }
}
