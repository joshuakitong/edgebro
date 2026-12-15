import { useLocation } from 'react-router';

/** Where a page's back link goes, when it was opened from somewhere other than its parent. */
export interface BackLink {
  to: string;
  label: string;
}

/**
 * Router state carried on links: `back` is this page's own back link; `dayBack` is the back
 * link of the day a trade was opened from, handed back to the day when returning to it.
 */
export interface NavState {
  back?: BackLink;
  dayBack?: BackLink;
}

export function useNavState(): NavState {
  return (useLocation().state as NavState | null) ?? {};
}

/** A back link to the current page, filters and all. */
export function useHere(label: string): BackLink {
  const { pathname, search } = useLocation();
  return { to: `${pathname}${search}`, label };
}
