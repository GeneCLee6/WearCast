import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

/**
 * Shared setup for component tests (jsdom environment).
 * Shared setup for component-layer tests: jest-dom matchers + DOM cleanup between cases.
 */
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
