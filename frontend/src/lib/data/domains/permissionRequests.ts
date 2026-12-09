import { apiSend, USE_MOCKS } from '../client';
import { invalidate } from '../cache';
import { useStore } from '../../store/store';
import { loadApprovals } from './approvals';

type PermissionAction = 'allow_once' | 'approve' | 'deny';

interface PermissionPrompt {
  requestId: string;
  request: string;
  action: string;
  why: string;
}

interface PermissionDecisionResponse {
  resolved: boolean;
}

export function presentPermissionRequest(
  payload: Record<string, unknown>,
  msgId: number,
  isLive: boolean,
): void {
  const requestId = payload.request_id;
  const operation = payload.operation;
  const action = payload.tool;
  const target = payload.target;
  const why = payload.reason;
  if (
    typeof requestId !== 'string' ||
    typeof operation !== 'string' ||
    typeof action !== 'string' ||
    typeof target !== 'string' ||
    typeof why !== 'string'
  ) {
    return;
  }

  const request =
    operation === 'action'
      ? `Hachi wants to ${action.replaceAll('_', ' ')}`
      : `Hachi wants to ${operation} ${target}`;
  const prompt: PermissionPrompt = { requestId, request, action: target, why };
  useStore.getState().hydrate({ inContext: { msgId, ...prompt } });
  void loadApprovals();
  if (isLive) {
    useStore.getState().hydrate({ runLeash: prompt, runStreaming: false });
  }
}

export async function resolvePermissionRequest(
  requestId: string,
  action: PermissionAction,
): Promise<void> {
  if (!USE_MOCKS) {
    await apiSend<PermissionDecisionResponse>('POST', `/approvals/${requestId}`, {
      action,
      rationale: '',
    });
  }
  invalidate('approvals');
  void loadApprovals();
}
