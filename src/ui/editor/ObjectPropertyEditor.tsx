import './fieldComponents';
import { getSchemaComponent } from './schemaRegistry';
import type { HistoryState } from '@/game/editor/historyManager';
import {
  $selectedObjects,
  clonePropertyValue,
  setCopiedObjectProperties,
} from '@/game/editor/state';
import { Floor } from '@/game/objects/floor';
import { LevelObject } from '@/game/objects/levelObject';
import { Water } from '@/game/objects/water';
import { isCurrentScene, useEditScene } from '@/ui/sceneContext';
import { useStore } from '@nanostores/react';
import { atom } from 'nanostores';
import { useCallback, useState, useSyncExternalStore } from 'react';
import z from 'zod';

export function ObjectPropertyEditor() {
  const selectedObjects = useStore($selectedObjects);

  // Only show editor for exactly one selected object
  if (selectedObjects.length !== 1) return null;

  const obj = selectedObjects[0];
  if (!obj || !(obj instanceof LevelObject)) return null;

  return <SingleObjectPropertyEditor object={obj} />;
}

const $advancedOpen = atom(false);

function SingleObjectPropertyEditor({ object }: { object: LevelObject }) {
  const advancedOpen = useStore($advancedOpen);
  const schema = object.schema;
  const shape = schema.shape;
  const [selectedFields, setSelectedFields] = useState<string[]>([]);

  const copySelectedFields = useCallback(() => {
    const entries = selectedFields
      .filter(fieldKey => fieldKey in (shape ?? {}))
      .map(
        fieldKey =>
          [fieldKey, clonePropertyValue(object.get(fieldKey as any))] as const,
      );

    if (entries.length === 0) return;

    setCopiedObjectProperties(Object.fromEntries(entries));
  }, [object, selectedFields, shape]);

  return (
    <details
      open={advancedOpen}
      onToggle={e => {
        const target = e.target as HTMLDetailsElement;
        $advancedOpen.set(target.open);
      }}
    >
      <summary className="cursor-pointer text-gray-300">
        Advanced Options
      </summary>
      <div className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="text-gray-400">
            {selectedFields.length === 0
              ? 'No fields selected'
              : `${selectedFields.length} field${selectedFields.length === 1 ? '' : 's'} selected`}
          </div>
          <button
            className="rounded bg-blue-600 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-700"
            onClick={copySelectedFields}
            disabled={selectedFields.length === 0}
            title="Copy selected properties"
          >
            Copy
          </button>
        </div>
        {(['Behavior and geometry', 'Style'] as const).map(group => {
          const entries = Object.entries(shape ?? {}).filter(([key]) => {
            if (
              key === 'style' &&
              (object instanceof Floor || object instanceof Water)
            )
              return false;
            const isStyle = key === 'style' || key.endsWith('Color');
            return group === 'Style' ? isStyle : !isStyle;
          });
          if (entries.length === 0) return null;
          return (
            <section key={group} className="flex flex-col gap-2">
              <h3 className="font-semibold text-gray-400">{group}</h3>
              {entries.map(([key, fieldSchema]) => (
                <PropertyField
                  key={`${object.id}:${key}`}
                  fieldKey={key}
                  fieldSchema={fieldSchema as z.ZodType}
                  object={object}
                  selected={selectedFields.includes(key)}
                  onToggleSelected={() => {
                    if (key === 'id') return;
                    setSelectedFields(current =>
                      current.includes(key)
                        ? current.filter(fieldKey => fieldKey !== key)
                        : [...current, key],
                    );
                  }}
                />
              ))}
            </section>
          );
        })}
      </div>
    </details>
  );
}

function useObjectData(object: LevelObject, fieldKey: string) {
  return useSyncExternalStore(
    callback => {
      const onChange = () => callback();
      const off = object.on(fieldKey as any, onChange);
      return () => off();
    },
    () => (object.getData() as Record<string, unknown>)[fieldKey],
    () => (object.getData() as Record<string, unknown>)[fieldKey],
  );
}

type PropertyHistoryState = HistoryState & {
  time: number;
  key: string;
  object: LevelObject<any>;
};

function PropertyField({
  fieldKey,
  fieldSchema,
  object,
  selected,
  onToggleSelected,
}: {
  fieldKey: string;
  fieldSchema: z.ZodType;
  object: LevelObject;
  selected: boolean;
  onToggleSelected: () => void;
}) {
  const scene = useEditScene();
  const value = useObjectData(object, fieldKey);
  const FieldComp = getSchemaComponent(fieldSchema);

  const handleChange = useCallback(
    // History entries are owned and mutated by the external editor controller.
    // eslint-disable-next-line react-hooks/immutability
    (newValue: unknown, undo?: () => void, redo?: () => void) => {
      if (!isCurrentScene(scene)) return;
      const result = fieldSchema.safeParse(newValue);
      if (!result.success) {
        console.error(
          'Invalid value for field',
          fieldKey,
          newValue,
          result.error,
        );
        console.error(z.prettifyError(result.error));
        return;
      }
      const oldValue = object.get(fieldKey as any);
      object.set(fieldKey as any, newValue);
      const now = Date.now();
      const latestHistory = scene.editManager.history.latest;
      out: if (
        latestHistory &&
        'time' in latestHistory &&
        'key' in latestHistory &&
        'object' in latestHistory
      ) {
        const prev = latestHistory as PropertyHistoryState;
        if (
          fieldKey === 'style' ||
          now - prev.time > 1000 ||
          prev.key !== fieldKey ||
          prev.object !== object
        )
          break out;
        // eslint-disable-next-line react-hooks/immutability
        prev.time = now;
        prev.redo = () => {
          object.set(fieldKey as any, newValue);
        };
        return;
      }
      const state: PropertyHistoryState = {
        name: `Set ${fieldKey}`,
        time: now,
        key: fieldKey,
        object,
        redo() {
          object.set(fieldKey as any, newValue);
          redo?.();
        },
        undo() {
          object.set(fieldKey as any, oldValue);
          undo?.();
        },
      };
      scene.editManager.history.push(state);
    },
    [fieldSchema, object, fieldKey, scene],
  );

  const copyId = useCallback(async () => {
    const text = String(value ?? '');

    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    document.execCommand('copy');
    textArea.remove();
  }, [value]);

  if (fieldKey === 'id') {
    return (
      <button
        type="button"
        className="cursor-pointer rounded px-1 py-0.5 text-left text-gray-500 italic transition hover:bg-gray-800 hover:text-gray-300"
        onClick={() => {
          void copyId();
        }}
        title="Click to copy ID"
      >
        ID: {value as string}
      </button>
    );
  }

  if (!FieldComp) {
    return null;
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-2 text-gray-300">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelected()}
          />
          {fieldKey}
        </label>
        {/* Lint not applicable since it's not "created" every render, just fetched */}
        {/* eslint-disable-next-line react-hooks/static-components */}
        <FieldComp
          value={value}
          onChange={handleChange}
          schema={fieldSchema}
          object={object}
          key={fieldKey}
        />
      </div>
    </div>
  );
}
