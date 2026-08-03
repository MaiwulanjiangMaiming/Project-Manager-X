import React, { memo } from 'react';
import { useT } from '../hooks/useT';

interface EmptyStateProps {
  hasProjects: boolean;
  searchQuery?: string;
  onAddDetectFolder: () => void;
  onImportFromProjectManager: () => void;
  onClearSearch?: () => void;
}

function EmptyState({
  hasProjects,
  searchQuery,
  onAddDetectFolder,
  onImportFromProjectManager,
  onClearSearch,
}: EmptyStateProps) {
  const t = useT();
  const isNoResults = hasProjects && !!searchQuery;

  return (
    <div className="empty-state enhanced">
      {isNoResults ? (
        <>
          <svg
            viewBox="0 0 64 64"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="empty-icon"
          >
            <circle cx="28" cy="28" r="16" />
            <line x1="40" y1="40" x2="56" y2="56" />
          </svg>
          <p className="empty-title">{t('webview.noProjectsTitle')}</p>
          <p className="empty-subtitle">{t('webview.noProjectsDesc')}</p>
        </>
      ) : (
        <>
          <svg
            viewBox="0 0 64 64"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="empty-icon"
          >
            <path d="M32 8L8 20v24l24 12 24-12V20L32 8z" />
            <path d="M32 32L8 20" />
            <path d="M32 32v24" />
            <path d="M32 32l24-12" />
          </svg>
          <p className="empty-title">{t('webview.noProjectsTitle')}</p>
          <p className="empty-subtitle">{t('webview.noProjectsDesc')}</p>
        </>
      )}
      {!hasProjects && (
        <div className="empty-actions">
          <button className="btn-primary" onClick={onAddDetectFolder}>
            {t('webview.addFolderScan')}
          </button>
          <button className="btn-secondary" onClick={onImportFromProjectManager}>
            {t('webview.importFromPM')}
          </button>
        </div>
      )}
      {hasProjects && searchQuery && (
        <div className="empty-actions">
          <button className="btn-secondary" onClick={() => onClearSearch?.()}>
            {t('webview.clearSearch')}
          </button>
        </div>
      )}
    </div>
  );
}

export default memo(EmptyState);
