import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  apiSend: vi.fn(),
  invalidate: vi.fn(),
  loadApprovals: vi.fn(),
  hydrate: vi.fn(),
}));

vi.mock('../client', () => ({ apiSend: mocks.apiSend, USE_MOCKS: false }));
vi.mock('../cache', () => ({ invalidate: mocks.invalidate }));
vi.mock('../../store/store', () => ({
  useStore: { getState: () => ({ hydrate: mocks.hydrate }) },
}));
vi.mock('./approvals', () => ({ loadApprovals: mocks.loadApprovals }));

import { presentPermissionRequest, resolvePermissionRequest } from './permissionRequests';

describe('resolvePermissionRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.apiSend.mockResolvedValue({ resolved: true });
  });

  it('posts the decision against the request id from the event', async () => {
    await resolvePermissionRequest('request-123', 'allow_once');

    expect(mocks.apiSend).toHaveBeenCalledWith('POST', '/approvals/request-123', {
      action: 'allow_once',
      rationale: '',
    });
    expect(mocks.invalidate).toHaveBeenCalledWith('approvals');
  });

  it('posts approve when allowing the exact scope for the session', async () => {
    await resolvePermissionRequest('request-123', 'approve');

    expect(mocks.apiSend).toHaveBeenCalledWith('POST', '/approvals/request-123', {
      action: 'approve',
      rationale: '',
    });
  });

  it('builds the prompt from the gateway event contract', () => {
    presentPermissionRequest(
      {
        request_id: 'request-123',
        operation: 'read',
        tool: 'filesystem',
        target: 'E:/Projects/private.txt',
        reason: 'Path is outside allowed folders.',
      },
      42,
      true,
    );

    expect(mocks.hydrate).toHaveBeenCalledWith({
      inContext: {
        msgId: 42,
        requestId: 'request-123',
        request: 'Hachi wants to read E:/Projects/private.txt',
        action: 'E:/Projects/private.txt',
        why: 'Path is outside allowed folders.',
        folderGrantPath: 'E:/Projects',
      },
    });
    expect(mocks.hydrate).toHaveBeenCalledWith({
      runLeash: {
        requestId: 'request-123',
        request: 'Hachi wants to read E:/Projects/private.txt',
        action: 'E:/Projects/private.txt',
        why: 'Path is outside allowed folders.',
        folderGrantPath: 'E:/Projects',
      },
      runStreaming: false,
    });
  });

  it('names the action tool and target in an action approval', () => {
    presentPermissionRequest(
      {
        request_id: 'request-123',
        operation: 'action',
        tool: 'send_email',
        target: 'Send the draft to Priya',
        reason: 'The email will leave this device.',
      },
      42,
      true,
    );

    expect(mocks.hydrate).toHaveBeenCalledWith({
      inContext: {
        msgId: 42,
        requestId: 'request-123',
        request: 'Hachi wants to send email',
        action: 'Send the draft to Priya',
        why: 'The email will leave this device.',
      },
    });
  });

  it('does not suggest saving a filesystem root as a folder grant', () => {
    presentPermissionRequest(
      {
        request_id: 'request-123',
        operation: 'read',
        tool: 'filesystem',
        target: 'E:/private.txt',
        reason: 'Path is outside allowed folders.',
      },
      42,
      true,
    );

    expect(mocks.hydrate).toHaveBeenCalledWith({
      inContext: {
        msgId: 42,
        requestId: 'request-123',
        request: 'Hachi wants to read E:/private.txt',
        action: 'E:/private.txt',
        why: 'Path is outside allowed folders.',
      },
    });
  });

  it('keeps failures visible to the caller', async () => {
    mocks.apiSend.mockRejectedValue(new Error('Gateway unavailable'));

    await expect(resolvePermissionRequest('request-123', 'deny')).rejects.toThrow(
      'Gateway unavailable',
    );
    expect(mocks.invalidate).not.toHaveBeenCalled();
  });
});
