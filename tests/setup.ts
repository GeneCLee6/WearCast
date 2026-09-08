import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

/**
 * 元件測試的共用設定（jsdom 環境）。
 * Shared setup for component-layer tests: jest-dom matchers + DOM cleanup between cases.
 */
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
