import { useSyncExternalStore } from 'react';
import type { RouteOption } from './types';

const mobileLayout = window.matchMedia('(max-width: 767px)');
function subscribe(listener: () => void) {
  mobileLayout.addEventListener('change', listener);
  return () => mobileLayout.removeEventListener('change', listener);
}
export function useMobileRouteLayout() {
  return useSyncExternalStore(subscribe, () => mobileLayout.matches);
}

// A single route can be both shortest and fastest. Keep the server's choice of label.
export function routePresentation(route: RouteOption, mobile = false) {
  if (route.is_recommended && route.safety_available && route.safety_score != null) {
    return { kind: 'support', name: mobile ? 'Most Nearby Support' : 'Support-Facility-Based Route', description: 'Better access to nearby support facilities', color: 'var(--route-support, #006348)', order: 0 } as const;
  }
  if (/shortest/i.test(route.name)) {
    return { kind: 'shortest', name: route.name, description: 'Least distance to your destination', color: 'var(--route-shortest, #1779bf)', order: 1 } as const;
  }
  if (/fastest/i.test(route.name)) {
    return { kind: 'fastest', name: route.name, description: 'Lowest estimated travel time', color: 'var(--route-fastest, #cf7b04)', order: 2 } as const;
  }
  return { kind: 'other', name: route.name, description: route.tagline, color: 'var(--route-other, #526596)', order: 3 } as const;
}
