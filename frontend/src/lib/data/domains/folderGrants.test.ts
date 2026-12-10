import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ addFolderLive: vi.fn() }));

vi.mock('./config', () => ({ addFolderLive: mocks.addFolderLive }));

import { createFolderGrant } from './folderGrants';

describe('createFolderGrant', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('saves the folder before allowing the request once', async () => {
    mocks.addFolderLive.mockResolvedValue(true);
    const allowOnce = vi.fn();
    const grant = createFolderGrant('E:/Projects', 'read-write', allowOnce);

    grant?.onGrant();
    await Promise.resolve();

    expect(mocks.addFolderLive).toHaveBeenCalledWith('E:/Projects');
    expect(allowOnce).toHaveBeenCalledOnce();
  });

  it('keeps the file request denied when saving the folder fails', async () => {
    mocks.addFolderLive.mockResolvedValue(false);
    const allowOnce = vi.fn();
    const grant = createFolderGrant('E:/Projects', 'read-only', allowOnce);

    grant?.onGrant();
    await Promise.resolve();

    expect(allowOnce).not.toHaveBeenCalled();
  });

  it('does not offer a folder grant when all folders are already allowed', () => {
    expect(createFolderGrant('E:/Projects', 'all', vi.fn())).toBeUndefined();
  });
});
