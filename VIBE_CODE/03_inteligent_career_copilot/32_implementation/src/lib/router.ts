import { useEffect, useState } from 'react';

export const ROUTES = ['dashboard', 'jobs', 'kanban', 'resumes', 'interviews', 'prep', 'tasks', 'analytics', 'settings'] as const;
export type Route = (typeof ROUTES)[number];

interface ParsedRoute {
  route: Route;
  param: string | null;
}

const parse = (): ParsedRoute => {
  const parts = window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  const first = parts[0] as Route;
  const route: Route = (ROUTES as readonly string[]).includes(first) ? first : 'dashboard';
  const param = parts[1] ? decodeURIComponent(parts[1]) : null;
  return { route, param };
};

/** Hash router supporting deep links such as #/prep/<jobId>. */
export function useRoute(): [Route, (r: Route, param?: string) => void, string | null] {
  const [state, setState] = useState<ParsedRoute>(parse);
  useEffect(() => {
    const on = () => setState(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const navigate = (r: Route, param?: string) => {
    window.location.hash = param ? `/${r}/${encodeURIComponent(param)}` : `/${r}`;
  };
  return [state.route, navigate, state.param];
}

export const go = (r: Route, param?: string) => {
  window.location.hash = param ? `/${r}/${encodeURIComponent(param)}` : `/${r}`;
};

export const goToWorkspace = (jobId: string) => go('prep', jobId);
export const goToResumeWorkspace = (jobId: string) => go('resumes', jobId);
