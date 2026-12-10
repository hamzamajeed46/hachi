import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ browseAllowedFolders: vi.fn() }));

vi.mock('../../../lib/data/domains/config', () => ({
  browseAllowedFolders: mocks.browseAllowedFolders,
}));

import FolderBrowser from './FolderBrowser';

describe('FolderBrowser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('browses into a folder and returns the selected path', async () => {
    mocks.browseAllowedFolders
      .mockResolvedValueOnce({
        current_path: null,
        parent_path: null,
        directories: ['E:\\'],
      })
      .mockResolvedValueOnce({
        current_path: 'E:\\',
        parent_path: null,
        directories: ['E:\\Projects'],
      })
      .mockResolvedValueOnce({
        current_path: 'E:\\Projects',
        parent_path: 'E:\\',
        directories: [],
      });
    const onSelect = vi.fn();

    render(<FolderBrowser onCancel={vi.fn()} onSelect={onSelect} scope="read-write" />);

    expect(screen.getByText(/read and write/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'E:' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Projects' }));
    await waitFor(() => expect(screen.getByText('E:\\Projects')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Select this folder' }));

    expect(onSelect).toHaveBeenCalledWith('E:\\Projects');
  });
});
