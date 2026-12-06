import { memo } from 'react';
import {
  Check,
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { BACKGROUND_GRADIENTS } from '../lib/appearance';
import { getStrings } from '../lib/i18n';
import { BUILT_IN_SCENES } from '../lib/study-scenes';
import type { AppLanguage, Settings, StudyScene } from '../types';

export interface StudyScenesPanelProps {
  settings: Settings;
  language: AppLanguage;
  onApplyScene: (scene: StudyScene) => void;
  onRestorePrevious: () => void;
  onSaveCurrentScene: (name: string) => void;
  onRenameScene: (id: string, name: string) => void;
  onDuplicateScene: (scene: StudyScene) => void;
  onDeleteScene: (id: string) => void;
}

function sceneSwatchStyle(scene: StudyScene) {
  const bg = scene.snapshot.background;
  if (bg.kind === 'gradient') {
    const grad =
      BACKGROUND_GRADIENTS.find((g) => g.id === bg.gradientId) ?? BACKGROUND_GRADIENTS[0];
    return { backgroundImage: grad.css };
  }
  if (bg.kind === 'solid') {
    return { backgroundColor: bg.solidColor };
  }
  if (scene.snapshot.themeMode === 'dark') {
    return { backgroundColor: '#191d26' };
  }
  return { backgroundColor: '#f6efe4' };
}

function StudyScenesPanelImpl({
  settings,
  language,
  onApplyScene,
  onRestorePrevious,
  onSaveCurrentScene,
  onRenameScene,
  onDuplicateScene,
  onDeleteScene,
}: StudyScenesPanelProps) {
  const s = getStrings(language).studyScenes;
  const en = language === 'en';
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onSaveCurrentScene(trimmed);
    setNewName('');
  };

  const commitRename = (id: string) => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameScene(id, trimmed);
    }
    setEditingId(null);
  };

  const renderSceneCard = (scene: StudyScene) => {
    const isActive = settings.activeSceneId === scene.id;
    const builtInCopy = scene.builtIn
      ? s.builtIn[scene.id as keyof typeof s.builtIn]
      : undefined;
    const displayName = builtInCopy?.name ?? (en && scene.nameEn ? scene.nameEn : scene.name);
    const displayDesc = builtInCopy?.desc;
    const isEditing = editingId === scene.id;

    return (
      <div
        key={scene.id}
        data-testid={`study-scene-${scene.id}`}
        className={`study-scene-card${isActive ? ' is-active' : ''}`}
      >
        <div className="study-scene-top">
          <span
            className="study-scene-swatch"
            style={sceneSwatchStyle(scene)}
            aria-hidden="true"
          />
          <div className="study-scene-info">
            {isEditing ? (
              <div className="study-scene-rename-row">
                <label htmlFor={`rename-scene-${scene.id}`} className="sr-only">
                  {s.renameBtn}
                </label>
                <input
                  id={`rename-scene-${scene.id}`}
                  type="text"
                  className="field-input"
                  aria-label={s.renameBtn}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitRename(scene.id);
                    } else if (e.key === 'Escape') {
                      setEditingId(null);
                    }
                  }}
                  autoFocus
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={s.renameBtn}
                  onClick={() => commitRename(scene.id)}
                >
                  <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span className="sr-only">{s.renameBtn}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={en ? 'Cancel' : 'Hủy'}
                  onClick={() => setEditingId(null)}
                >
                  <X size={13} strokeWidth={2} aria-hidden="true" />
                  <span className="sr-only">{en ? 'Cancel' : 'Hủy'}</span>
                </button>
              </div>
            ) : (
              <div className="study-scene-title-row">
                <span className="study-scene-name">{displayName}</span>
                {isActive && <span className="study-scene-active-badge">{s.activeBadge}</span>}
              </div>
            )}
            {displayDesc && <p className="study-scene-desc">{displayDesc}</p>}
          </div>
        </div>

        <div className="study-scene-actions">
          <button
            type="button"
            className={`btn btn-sm${isActive ? ' btn-primary' : ''}`}
            onClick={() => onApplyScene(scene)}
          >
            <Sparkles size={12} strokeWidth={2.1} aria-hidden="true" />
            <span>{s.applyBtn}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onDuplicateScene(scene)}
            aria-label={`${s.duplicateBtn}: ${displayName}`}
            title={s.duplicateBtn}
          >
            <Copy size={12} strokeWidth={2} aria-hidden="true" />
            <span>{s.duplicateBtn}</span>
          </button>
          {!scene.builtIn && (
            <>
              <button
                type="button"
                className="icon-btn"
                aria-label={`${s.renameBtn}: ${displayName}`}
                title={s.renameBtn}
                onClick={() => {
                  setEditingId(scene.id);
                  setDraftName(scene.name);
                }}
              >
                <Pencil size={13} strokeWidth={2} aria-hidden="true" />
                <span className="sr-only">{s.renameBtn}</span>
              </button>
              <button
                type="button"
                className="icon-btn is-danger"
                aria-label={`${s.deleteBtn}: ${displayName}`}
                title={s.deleteBtn}
                onClick={() => onDeleteScene(scene.id)}
              >
                <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                <span className="sr-only">{s.deleteBtn}</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="study-scenes-panel" data-testid="study-scenes-panel">
      <form className="study-scene-create-row" onSubmit={handleCreate}>
        <label htmlFor="scene-create-input" className="sr-only">
          {s.createPlaceholder}
        </label>
        <input
          id="scene-create-input"
          type="text"
          className="field-input"
          data-testid="scene-create-input"
          aria-label={s.createPlaceholder}
          placeholder={s.createPlaceholder}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-sm"
          data-testid="scene-create-btn"
          disabled={!newName.trim()}
        >
          <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>{s.saveCurrentBtn}</span>
        </button>
        {settings.previousSceneSnapshot !== null && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            data-testid="scene-restore-prev-btn"
            onClick={onRestorePrevious}
          >
            <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
            <span>{s.restorePrevBtn}</span>
          </button>
        )}
      </form>

      <div className="study-scene-group">
        <span className="appearance-mini-label">{s.builtInLabel}</span>
        <div className="study-scenes-grid">
          {BUILT_IN_SCENES.map((scene) => renderSceneCard(scene))}
        </div>
      </div>

      {settings.studyScenes.length > 0 && (
        <div className="study-scene-group">
          <span className="appearance-mini-label">{s.customLabel}</span>
          <div className="study-scenes-grid">
            {settings.studyScenes.map((scene) => renderSceneCard(scene))}
          </div>
        </div>
      )}

      <div className="study-scene-safety-note">
        <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
        <span>{s.safetyNote}</span>
      </div>
    </div>
  );
}

export const StudyScenesPanel = memo(StudyScenesPanelImpl);
