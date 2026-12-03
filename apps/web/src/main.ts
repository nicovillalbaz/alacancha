import { isFixtureOverview,isPublicRoute,routeFromUrl } from './client-route.ts';
import { startFixtureReads, type FixtureStart } from './fixture-start.ts';
import { primePublicReads } from './public-start.ts';

const root = document.getElementById('app')!;
const opening = document.getElementById('public-opening');
let openingObserver: MutationObserver | undefined;

function finishPublicOpening() {
  openingObserver?.disconnect();
  openingObserver = undefined;
  if (!opening?.isConnected) return;
  const focused = opening.contains(document.activeElement);
  opening.remove();
  root.hidden = false;
  if (focused) root.querySelector<HTMLElement>('#contenido')?.focus({ preventScroll: true });
}
// Distinct import sites keep Vite's preload list scoped to each area.
const loadArea = {
  public: () => import('./public-entry.ts'),
  panel: () => import('./panel-entry.ts'),
};
const loadStyles = () => import('../../../packages/ui/src/styles.css');
let currentArea: 'public'|'panel'|undefined;
let areaEpoch=0;
let unmount: (() => void)|undefined;
let startingFixture: FixtureStart | undefined;
let closeFixtureOpening: (() => void) | undefined;

const worker = import.meta.env.PROD && 'serviceWorker' in navigator
  ? new Promise<ServiceWorkerRegistration|null>(resolve => {
      const register = () => {
        void navigator.serviceWorker.register('/sw.js')
          .then(() => navigator.serviceWorker.ready)
          .then(resolve, () => resolve(null));
      };
      if (document.readyState === 'complete') register();
      else window.addEventListener('load',register,{once:true});
    })
  : Promise.resolve(null);

function cacheVisitedAssets() {
  void worker.then(registration => {
    if (!registration?.active) return;
    const assets = new Set<string>();
    for (const entry of performance.getEntriesByType('resource')) {
      const url = new URL(entry.name);
      if (url.origin === location.origin && url.pathname.startsWith('/assets/')) assets.add(url.pathname);
    }
    registration.active.postMessage({kind:'cache-visited-assets',assets:[...assets]});
  });
}

function showCurrentArea() {
  const route = routeFromUrl(location.pathname,location.hash,root.dataset);
  const area = isPublicRoute(route) ? 'public' : 'panel';
  if (startingFixture && startingFixture.route !== route) {
    startingFixture.cancel();
    startingFixture = undefined;
  }
  closeFixtureOpening?.();
  closeFixtureOpening = undefined;
  if (area === currentArea) return;
  currentArea = area;
  const epoch=++areaEpoch;
  unmount?.();
  unmount = undefined;

  const wait = document.createElement('p');
  wait.className = 'small muted pad';
  wait.setAttribute('role','status');
  wait.textContent = 'Cargando…';
  root.replaceChildren(wait);
  if (area === 'public' && root.dataset.publicPath === location.pathname && !location.hash.startsWith('#/') && opening?.isConnected) {
    root.hidden = true;
    openingObserver = new MutationObserver(() => {
      if (root.querySelector('[data-public-ready], [role="alert"]')) finishPublicOpening();
    });
    openingObserver.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-public-ready', 'role'] });
  } else finishPublicOpening();
  if (area === 'public') primePublicReads(root);

  const styles = loadStyles();
  // The browser can read the direct fixture while the organizer entry downloads.
  startingFixture = isFixtureOverview(route) ? startFixtureReads(route) : undefined;
  if (startingFixture) {
    const opening = startingFixture.opening;
    const isCurrent = () => epoch === areaEpoch && routeFromUrl(location.pathname,location.hash,root.dataset) === route;
    void Promise.all([opening,import('./fixture-opening-view.ts'),styles]).then(([data, view]) => {
      if (data && isCurrent()) closeFixtureOpening = view.showFixtureOpening(root,data,isCurrent);
    }).catch(() => undefined);
  }
  void Promise.all([loadArea[area](),styles]).then(([{mount}]) => {
    if (epoch !== areaEpoch) return;
    const fixture = startingFixture;
    startingFixture = undefined;
    unmount = mount(root, fixture);
    cacheVisitedAssets();
  }).catch(() => {
    if (epoch !== areaEpoch) return;
    finishPublicOpening();
    startingFixture?.cancel();
    startingFixture = undefined;
    wait.setAttribute('role','alert');
    wait.textContent = 'No se pudo abrir esta vista. ';
    const retry = document.createElement('button');
    retry.className = 'btn';
    retry.type = 'button';
    retry.textContent = 'Reintentar';
    retry.addEventListener('click',() => location.reload());
    wait.append(retry);
    root.replaceChildren(wait);
  });
}

window.addEventListener('hashchange',showCurrentArea);
window.addEventListener('popstate',showCurrentArea);
showCurrentArea();
