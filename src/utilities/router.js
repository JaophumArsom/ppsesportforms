import { mount, scrollTop, observeReveals } from './dom.js';
import { AuthService } from '../services/auth-service.js';
import { publicLayout } from '../layouts/public-layout.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { errorState } from '../components/ui.js';

export function matchRoute(pattern, pathname) {
  if (pattern === '*') return {};
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;
  const params = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const expected = patternParts[i];
    const actual = pathParts[i];
    if (expected.startsWith(':')) params[expected.slice(1)] = decodeURIComponent(actual);
    else if (expected !== actual) return null;
  }
  return params;
}

/**
 * Hash router. Using location.hash keeps the app fully static, works from
 * any subfolder and needs no server rewrite rules.
 */
export class Router {
  constructor({ routes, outlet }) {
    this.routes = routes;
    this.outlet = outlet;
    this.renderToken = 0;
    this.handle = this.handle.bind(this);
  }

  start() {
    window.addEventListener('hashchange', this.handle);
    return this.handle();
  }

  parse() {
    const raw = location.hash.startsWith('#') ? location.hash.slice(1) : '/';
    const [pathname, search = ''] = raw.split('?');
    return {
      path: pathname || '/',
      query: Object.fromEntries(new URLSearchParams(search)),
      raw,
    };
  }

  match(pathname) {
    for (const route of this.routes) {
      const params = matchRoute(route.path, pathname);
      if (params) return { route, params };
    }
    return null;
  }

  navigate(path, { replace = false } = {}) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    const hash = `#${normalized}`;
    if (replace) {
      history.replaceState(null, '', hash);
      return this.handle();
    }
    if (location.hash === hash) return this.handle();
    location.hash = hash;
    return undefined;
  }

  setProgress(active) {
    const node = document.getElementById('route-progress');
    if (!node) return;
    node.classList.toggle('is-active', active);
  }

  async handle() {
    const token = ++this.renderToken;
    const { path, query } = this.parse();
    const matched = this.match(path);
    this.setProgress(true);

    try {
      if (!matched) {
        const { notFoundPage } = await import('../pages/not-found-page.js');
        if (token === this.renderToken) await notFoundPage(this.makeContext({ params: {}, query, path, route: null }));
        return;
      }

      const { route, params } = matched;

      if (route.auth) {
        const auth = await AuthService.requireSession();
        if (!auth) {
          const next = encodeURIComponent(path + (Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''));
          this.navigate(`/admin/login?next=${next}`, { replace: true });
          return;
        }
      }
      if (route.guestOnly && AuthService.isAuthenticated()) {
        this.navigate('/admin', { replace: true });
        return;
      }

      const ctx = this.makeContext({ params, query, path, route });
      await route.view(ctx);
      if (token === this.renderToken) {
        observeReveals(this.outlet);
        if (route.keepScroll !== true) scrollTop();
      }
    } catch (error) {
      console.error('[PPS router]', error);
      if (token !== this.renderToken) return;
      const isAdmin = String(path).startsWith('/admin');
      const content = errorState({
        title: 'ไม่สามารถแสดงหน้านี้ได้',
        message: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
        retryHref: `#${path}`,
      });
      const session = isAdmin ? AuthService.getSession() : null;
      mount(this.outlet, isAdmin
        ? adminLayout({ content, session, title: 'เกิดข้อผิดพลาด' })
        : publicLayout({ content }));
    } finally {
      if (token === this.renderToken) {
        this.setProgress(false);
        document.dispatchEvent(new CustomEvent('app:rendered', { detail: { path } }));
      }
    }
  }

  makeContext({ params, query, path, route }) {
    return {
      params,
      query,
      path,
      route,
      router: this,
      outlet: this.outlet,
      render: (content) => mount(this.outlet, content),
      setTitle: (title) => {
        document.title = title ? `${title} · PPS ESPORTS` : 'PPS ESPORTS';
      },
      navigate: (to, options) => this.navigate(to, options),
    };
  }
}
