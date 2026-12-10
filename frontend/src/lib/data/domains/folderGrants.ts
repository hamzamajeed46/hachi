import { addFolderLive } from './config';

export interface FolderGrantPresentation {
  path: string;
  scope: string;
  onGrant: () => void;
}

export function createFolderGrant(
  path: string,
  scope: 'read-only' | 'read-write' | 'all',
  allowOnce: () => void,
): FolderGrantPresentation | undefined {
  if (scope === 'all') return undefined;
  return {
    path,
    scope: scope === 'read-write' ? 'Read and write' : 'Read only',
    onGrant: () => {
      void addFolderLive(path).then((added) => {
        if (added) allowOnce();
      });
    },
  };
}
