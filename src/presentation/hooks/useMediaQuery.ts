import { useSyncExternalStore } from 'react';

/**
 * The width at which the app shell switches from the single-column phone flow to the fixed-height
 * desktop shell. It must match the `min-width: 1024px` media queries in App.css (DESIGN.md 3.0).
 */
export const WIDE_LAYOUT_QUERY = '(min-width: 1024px)';

/**
 * useMediaQuery: whether a CSS media query currently matches, updating as the viewport changes.
 *
 * Layout itself stays in CSS. This exists for the few cases where the breakpoint changes behaviour
 * or semantics rather than appearance - the assistant is a docked panel on wide screens but a modal
 * dialog on phones, and those need different ARIA roles and focus handling, which CSS cannot switch.
 *
 * Without matchMedia (jsdom, very old browsers) it reports false, i.e. the phone behaviour.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true,
    () => false,
  );
}
