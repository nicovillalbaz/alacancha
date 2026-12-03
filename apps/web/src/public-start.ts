import { publicPositionView } from './public-reads.ts';

export class PublicRequestError extends Error {
  constructor(message: string, public code = '', public status = 0) { super(message); }
}

async function fetchPublic<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`/api/v1${path}`, { credentials: 'omit', signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new PublicRequestError(data.message || 'No se pudo abrir esta pantalla.', data.code, response.status);
    return data;
  } catch (cause) {
    if (cause instanceof PublicRequestError) throw cause;
    throw new PublicRequestError('No hay respuesta del servidor. Podés volver a intentar.', 'NETWORK_ERROR');
  } finally {
    clearTimeout(timeout);
  }
}

let primed: { address: string; pending: Map<string, Promise<unknown>> } | undefined;

export function primePublicReads(root: HTMLElement) {
  const hints = root.dataset;
  if (hints.publicPath !== location.pathname || location.hash.startsWith('#/')) return;
  const paths: string[] = [];
  const org = hints.publicOrganizationId, tournament = hints.publicTournamentId;
  if (location.pathname === '/' || location.pathname === '/index.html') paths.push('/public/organizations');
  else if (org && tournament) {
    const path = `/public/organizations/${org}`;
    if (hints.publicPosition === '1') {
      const query = new URLSearchParams(location.search);
      const view = publicPositionView(query.get('vista') || 'partidos', !!query.get('partido'));
      paths.push(`${path}/draws?torneo=${tournament}&vista=${view}`);
    } else {
      paths.push(`${path}/tournaments?portal=1&resumen=1`);
      if (hints.publicFixture === '1') paths.push(`${path}/fixture?resumen=1&torneo=${tournament}`);
      for (const category of hints.publicAnnouncedCategories?.split(',') || []) {
        paths.push(`${path}/categories/${category}/fixture/announced`);
      }
    }
  }
  if (!paths.length) return;
  const batch = { address: location.pathname + location.search, pending: new Map<string, Promise<unknown>>() };
  primed = batch;
  for (const path of paths) {
    const request = fetchPublic(path);
    void request.catch(() => undefined);
    batch.pending.set(path, request);
  }
  window.setTimeout(() => { if (primed === batch) primed = undefined; }, 12_000);
}

export function publicApi<T>(path: string): Promise<T> {
  if (primed?.address !== location.pathname + location.search) primed = undefined;
  const request = primed?.pending.get(path) as Promise<T> | undefined;
  primed?.pending.delete(path);
  return request ?? fetchPublic<T>(path);
}
