import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../src/components/FloodMap.jsx', () => ({ default: () => null }));
const { default: App } = await import('../src/App.jsx');

afterEach(cleanup);

it('kolom email login kosong dan tidak memuat alamat instansi', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
  render(<App />);
  fireEvent.click((await screen.findAllByRole('button', { name: /Masuk Pengelola/ }))[0]);
  expect(screen.getByLabelText('Email Pengelola').value).toBe('');
  expect(document.body.innerHTML).not.toMatch(/@palembang\.go\.id/);
});
