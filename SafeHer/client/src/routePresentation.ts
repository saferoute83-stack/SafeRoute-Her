import { useSyncExternalStore } from 'react';
import type { RouteOption, RoutePriority } from './types';
import { priorityNames } from './services/routePriorities';

const mobileLayout = window.matchMedia('(max-width: 767px)');
function subscribe(listener: () => void) {
  mobileLayout.addEventListener('change', listener);
  return () => mobileLayout.removeEventListener('change', listener);
}
export function useMobileRouteLayout() {
  return useSyncExternalStore(subscribe, () => mobileLayout.matches);
}

const styles = {
  support: { description: 'Highest score for access to support facilities', color: 'var(--route-support, #006348)' },
  fastest: { description: 'Lowest estimated travel time', color: 'var(--route-fastest, #cf7b04)' },
  shortest: { description: 'Least distance to your destination', color: 'var(--route-shortest, #1779bf)' }
};

export function priorityPresentation(kind: RoutePriority) {
  return { kind, name: priorityNames[kind] + ' Route', ...styles[kind] };
}

export function routePresentation(route: RouteOption) {
  return route.priority ? priorityPresentation(route.priority) :
    { kind: 'other', name: route.name, description: route.tagline, color: 'var(--route-other, #526596)' };
}
