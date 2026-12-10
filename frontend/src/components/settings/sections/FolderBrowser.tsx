import { useCallback, useEffect, useState } from 'react';
import { browseAllowedFolders, type FolderBrowserResponse } from '../../../lib/data/domains/config';
import { useFocusTrap } from '../../../lib/hooks/useFocusTrap';

interface FolderBrowserProps {
  onCancel: () => void;
  onSelect: (path: string) => void;
  scope: 'read-only' | 'read-write';
}

function folderName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '');
  const separator = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return trimmed.slice(separator + 1) || trimmed || path;
}

export default function FolderBrowser({ onCancel, onSelect, scope }: FolderBrowserProps) {
  const trapRef = useFocusTrap<HTMLElement>(true);
  const [location, setLocation] = useState<FolderBrowserResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const openLocation = useCallback(async (path?: string) => {
    setLoading(true);
    setError(null);
    try {
      setLocation(await browseAllowedFolders(path));
    } catch (cause: unknown) {
      setLocation(null);
      setError(cause instanceof Error ? cause.message : 'Could not browse this folder.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void openLocation();
  }, [openLocation]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-browser-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'rgba(28,26,32,.4)',
      }}
      onClick={onCancel}
    >
      <section
        ref={trapRef}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          width: 'min(560px, 100%)',
          maxHeight: 'min(680px, 90vh)',
          padding: 20,
          border: '1px solid var(--hachi-line)',
          borderRadius: 14,
          background: 'var(--hachi-canvas)',
          boxShadow: '0 24px 60px rgba(28,26,32,.24)',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div>
          <h2
            id="folder-browser-title"
            style={{ margin: 0, fontSize: 18, color: 'var(--hachi-ink)' }}
          >
            Choose a folder
          </h2>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--hachi-muted)' }}>
            Browse folders on the computer running Hachi's Gateway. The selected folder grants{' '}
            {scope === 'read-write' ? 'read and write' : 'read-only'} access.
          </p>
        </div>
        <div
          aria-live="polite"
          style={{
            minHeight: 36,
            padding: 9,
            overflowWrap: 'anywhere',
            borderRadius: 8,
            background: 'var(--hachi-cream)',
            color: 'var(--hachi-ink)',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
          }}
        >
          {location?.current_path ?? 'Choose a drive or filesystem root'}
        </div>
        {location?.current_path && !location.parent_path && (
          <p role="status" style={{ margin: 0, fontSize: 12, color: 'var(--hachi-muted)' }}>
            Choose a folder inside this location. Entire drives and filesystem roots cannot be
            granted.
          </p>
        )}
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() => {
              if (location?.parent_path) void openLocation(location.parent_path);
              else void openLocation();
            }}
            disabled={loading || !location?.current_path}
          >
            Up one folder
          </button>
        </div>
        <div
          style={{
            minHeight: 180,
            overflowY: 'auto',
            border: '1px solid var(--hachi-line)',
            borderRadius: 8,
          }}
        >
          {loading ? (
            <p role="status" style={{ padding: 14, color: 'var(--hachi-muted)' }}>
              Loading folders…
            </p>
          ) : error ? (
            <p role="alert" style={{ padding: 14, color: 'var(--hachi-danger)' }}>
              {error}
            </p>
          ) : location?.directories.length ? (
            location.directories.map((path) => (
              <button
                key={path}
                type="button"
                onClick={() => void openLocation(path)}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '10px 14px',
                  border: 0,
                  borderBottom: '1px solid var(--hachi-line)',
                  background: 'transparent',
                  color: 'var(--hachi-ink)',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {folderName(path)}
              </button>
            ))
          ) : (
            <p style={{ padding: 14, color: 'var(--hachi-muted)' }}>No folders here.</p>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (location?.current_path) onSelect(location.current_path);
            }}
            disabled={loading || !location?.current_path || !location.parent_path}
          >
            Select this folder
          </button>
        </div>
      </section>
    </div>
  );
}
