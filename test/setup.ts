import './realm';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { db } from '../src/data/db';

// jsdomは<dialog>の開閉とスクロールを実装していない。
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
// 新しいChromeと同じくPromiseを返す。
window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo;
URL.createObjectURL = () => 'blob:test';
URL.revokeObjectURL = () => {};

beforeEach(async () => {
  window.location.hash = '';
  await Promise.all(db.tables.map((table) => table.clear()));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
