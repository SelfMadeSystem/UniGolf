import { deserializeLevel, serializeLevel } from '@/game/levelDefinition';
import {
  deleteSavedLevel,
  exportLevelJson,
  listSavedLevels,
  parseLevelJson,
  saveLevel,
} from '@/game/levelStorage';
import { EditScene } from '@/scenes/editScene';
import { $scene } from '@/scenes/state';
import { isCurrentScene, useEditScene } from '@/ui/sceneContext';
import { Icon } from '@iconify/react';
import { useRef, useState } from 'react';

function download(filename: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const btn = 'cursor-pointer rounded px-2 py-1 text-white';

export function LevelManagerDialog({ onClose }: { onClose: () => void }) {
  const levelScene = useEditScene();
  const [levels, setLevels] = useState(listSavedLevels);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => setLevels(listSavedLevels());

  const loadData = (data: unknown) => {
    try {
      const level = deserializeLevel(data as never);
      $scene.set(new EditScene(level));
      onClose();
    } catch (e) {
      console.error('Failed to load level', e);
      setError('Failed to load level: invalid data');
    }
  };

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a name for the level');
    if (!isCurrentScene(levelScene)) return;
    if (
      levels.some(l => l.name === trimmed) &&
      !confirm(`Overwrite existing level "${trimmed}"?`)
    )
      return;
    saveLevel(trimmed, serializeLevel(levelScene.level));
    setError('');
    refresh();
  };

  const handleDelete = (levelName: string) => {
    if (!confirm(`Delete level "${levelName}"?`)) return;
    deleteSavedLevel(levelName);
    refresh();
  };

  const handleExportCurrent = () => {
    if (!isCurrentScene(levelScene)) return;
    const n = name.trim() || 'level';
    download(`${n}.json`, exportLevelJson(n, serializeLevel(levelScene.level)));
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { name: n, data } = parseLevelJson(
        await file.text(),
        file.name.replace(/\.json$/i, ''),
      );
      deserializeLevel(data as never); // validate before storing
      saveLevel(n, data);
      setError('');
      refresh();
    } catch (e) {
      console.error('Failed to import level', e);
      setError('Failed to import: invalid level JSON');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-96 flex-col gap-3 rounded bg-gray-800 p-4 text-white"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Levels</h2>
          <button className="cursor-pointer" title="Close" onClick={onClose}>
            <Icon icon="mdi:close" width={20} height={20} />
          </button>
        </div>

        <div className="flex gap-2">
          <input
            className="min-w-0 flex-1 rounded bg-gray-700 px-2 py-1"
            placeholder="Level name"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.stopPropagation()}
          />
          <button
            className={`${btn} bg-blue-600 hover:bg-blue-700`}
            title="Save current level"
            onClick={handleSave}
          >
            <Icon icon="mdi:content-save" width={18} height={18} />
          </button>
          <button
            className={`${btn} bg-gray-600 hover:bg-gray-500`}
            title="Export current level to JSON"
            onClick={handleExportCurrent}
          >
            <Icon icon="mdi:download" width={18} height={18} />
          </button>
          <button
            className={`${btn} bg-gray-600 hover:bg-gray-500`}
            title="Import level from JSON"
            onClick={() => fileRef.current?.click()}
          >
            <Icon icon="mdi:upload" width={18} height={18} />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={e => handleImport(e.target.files?.[0])}
          />
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <ul className="flex flex-col gap-1 overflow-y-auto">
          {levels.length === 0 && (
            <li className="text-sm text-gray-400">No saved levels</li>
          )}
          {levels.map(l => (
            <li
              key={l.name}
              className="flex items-center gap-2 rounded bg-gray-700 p-2"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate">{l.name}</div>
                <div className="text-xs text-gray-400">
                  {new Date(l.savedAt).toLocaleString()}
                </div>
              </div>
              <button
                className={`${btn} bg-purple-600 hover:bg-purple-700`}
                title="Load"
                onClick={() => loadData(l.data)}
              >
                <Icon icon="mdi:folder-open" width={18} height={18} />
              </button>
              <button
                className={`${btn} bg-gray-600 hover:bg-gray-500`}
                title="Export to JSON"
                onClick={() =>
                  download(`${l.name}.json`, exportLevelJson(l.name, l.data))
                }
              >
                <Icon icon="mdi:download" width={18} height={18} />
              </button>
              <button
                className={`${btn} bg-red-600 hover:bg-red-700`}
                title="Delete"
                onClick={() => handleDelete(l.name)}
              >
                <Icon icon="mdi:delete" width={18} height={18} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
