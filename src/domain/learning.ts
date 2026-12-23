export function extractYouTubeId(input: string): string | null {
  try {
    const url = new URL(input.trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] ?? null;
    else if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v');
      else if (/^\/(embed|shorts|live)\//.test(url.pathname)) id = url.pathname.split('/')[2] ?? null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}
export function watermarkText(identifier: string, date = new Date()): string {
  const normalized = identifier.trim();
  const masked = normalized.includes('@') ? `${normalized[0]}***@${normalized.split('@')[1]}` : `ID ${normalized.slice(0, 4)}…`;
  return `${masked} · ${date.toLocaleString('pt-BR')}`;
}
export function canOpenAdmin(role: string | null, currentAal: string | null): boolean { return role === 'admin' && currentAal === 'aal2'; }
