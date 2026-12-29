import {
  type FieldComponentProps,
  getSchemaComponent,
  registerSchemaComponent,
  registerZodTypeComponent,
  unwrapSchema,
} from './schemaRegistry';
import { SelectObjectMode } from '@/game/editor/modes/selectObjectMode';
import { Vec2PosMode } from '@/game/editor/modes/vec2PosMode';
import { $styleDefaultsVersion } from '@/game/editor/state';
import { LAYERS } from '@/game/levelConfig';
import {
  getLevelObjectClass,
  getLevelObjectId,
} from '@/game/levelObjectRegistry';
import type { Floor } from '@/game/objects/floor';
import type { LevelObject } from '@/game/objects/levelObject';
import { PolyObject } from '@/game/objects/polyObject';
import { pass } from '@/render/drawable';
import {
  type StyleData,
  createStyleComponent,
  createStylePreset,
  getStyleIds,
  getStylePresetIds,
  resolveStyle,
  resolveStyleStack,
  styleSchema,
  styleStackSchema,
  updateStyleParam,
} from '@/render/style';
import type { EditScene } from '@/scenes/editScene';
import { isCurrentScene, useEditScene } from '@/ui/sceneContext';
import {
  InstantRelAbsVec2Schema,
  NormalVec2Schema,
  RelAbsVec2Schema,
  Vec2Schema,
  booleanSchema,
  floorShapeSchema,
  numberSchema,
  objectIdSchema,
  polyShapeSchema,
  rgbSchema,
  rotationSchema,
  stringSchema,
} from '@/utils/data';
import { excludeShape, unionPolygons } from '@/utils/shapeUtils';
import { Vector2 } from '@/utils/vec';
import { Icon } from '@iconify/react';
import { useStore } from '@nanostores/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import z, { ZodArray } from 'zod';

// showInEditor meta: when true, display a picker button to set Vec2 from scene
// relativeTo meta: when set, the picker will be relative to the specified object's value
// multiplier meta: when set, multiplies the value by that amount in the picker
function Vec2Field({
  value,
  onChange,
  schema,
  object,
  meta = schema.meta?.(),
}: FieldComponentProps<typeof Vec2Schema>) {
  const levelScene = useEditScene();
  const showPicker = meta?.showInEditor === true;
  const relativeTo = meta?.relativeTo;
  const multiplier = meta?.multiplier ?? 1;
  const [isPicking, setIsPicking] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const setX = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange(new Vector2(Number(e.target.value), value.y)),
    [onChange, value],
  );
  const setY = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange(new Vector2(value.x, Number(e.target.value))),
    [onChange, value],
  );

  useEffect(() => {
    if (!isHovered) return;

    if (!isCurrentScene(levelScene)) return;

    const vec = value
      .mult(multiplier)
      .add((object as any)[relativeTo as string] ?? new Vector2(0, 0));
    levelScene.editManager.specialDrawables.set('Vec2FieldPreview', {
      render: function* () {
        yield pass(LAYERS.EDITOR, ctx => {
          ctx.fillStyle = 'rgba(0, 255, 0, 0.9)';
          ctx.beginPath();
          ctx.arc(vec.x, vec.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#000000';
          ctx.stroke();
        });
      },
    });

    return () => {
      levelScene.editManager.specialDrawables.delete('Vec2FieldPreview');
    };
  }, [isHovered, multiplier, object, relativeTo, value, levelScene]);

  const startPicker = useCallback(() => {
    if (!isCurrentScene(levelScene)) return;

    const editManager = levelScene.editManager;
    const restoreMode = editManager.currentMode;

    // if already in a Vec2PosMode, cancel it
    if (editManager.currentMode instanceof Vec2PosMode) {
      editManager.currentMode.cancel();
      return;
    }

    const mode = new Vec2PosMode(
      editManager,
      value,
      (object as any)[relativeTo as string] ?? new Vector2(0, 0),
      multiplier,
      pos => onChange(pos),
      () => {
        setIsPicking(false);
        editManager.overrideMode = false;
      },
      restoreMode,
    );

    // The manager is an external mutable editor controller.
    // eslint-disable-next-line react-hooks/immutability
    editManager.currentMode = mode;
    editManager.overrideMode = true;
    setIsPicking(true);
  }, [value, multiplier, object, relativeTo, onChange, levelScene]);

  if (!showPicker)
    return (
      <div className="flex gap-2">
        <input
          className="w-20 rounded bg-gray-800 px-2 text-white"
          type="number"
          value={value.x}
          onChange={setX}
        />
        <input
          className="w-20 rounded bg-gray-800 px-2 text-white"
          type="number"
          value={value.y}
          onChange={setY}
        />
      </div>
    );

  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-2">
        <input
          className="w-20 rounded bg-gray-800 px-2 text-white"
          type="number"
          value={value.x}
          onChange={setX}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        />
        <input
          className="w-20 rounded bg-gray-800 px-2 text-white"
          type="number"
          value={value.y}
          onChange={setY}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        />
      </div>
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={startPicker}
        title={isPicking ? 'Cancel picking' : 'Pick position'}
      >
        {isPicking ? 'Cancel' : 'Pick'}
      </button>
    </div>
  );
}

function NormalVec2Field({
  value,
  onChange,
}: FieldComponentProps<typeof Vec2Schema>) {
  const angle = Math.round((value.angle() * 180) / Math.PI);

  const setAngle = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newAngle = (Number(e.target.value) * Math.PI) / 180;
      onChange(Vector2.fromAngle(newAngle));
    },
    [onChange],
  );

  const rotateCw = useCallback(() => {
    onChange(value.ccw90());
  }, [value, onChange]);

  const rotateCcw = useCallback(() => {
    onChange(value.cw90());
  }, [value, onChange]);

  return (
    <div className="flex items-center gap-2">
      <input
        className="w-20 rounded bg-gray-800 px-2 text-white"
        type="number"
        value={angle}
        min={-180}
        max={180}
        onChange={setAngle}
      />
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={rotateCw}
        title="Rotate clockwise"
      >
        CW
      </button>
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={rotateCcw}
        title="Rotate counter-clockwise"
      >
        CCW
      </button>
    </div>
  );
}

function RelAbsVec2Field({
  value,
  onChange,
  schema,
  object,
  meta = schema.meta?.(),
}: FieldComponentProps<typeof RelAbsVec2Schema>) {
  const setRelative = useCallback(
    (relative: boolean) => {
      let { vec: v, relative: r } = value;
      if (r === relative) return;
      if (relative) {
        // Convert to relative
        if (meta?.relativeTo) {
          const ref = (object as any)[meta.relativeTo];
          v = v.sub(ref);
        }
      } else {
        // Convert to absolute
        if (meta?.relativeTo) {
          const ref = (object as any)[meta.relativeTo];
          v = v.add(ref);
        }
      }
      onChange({ vec: v, relative });
    },
    [meta, object, onChange, value],
  );
  return (
    <div className="flex items-center gap-2">
      <Vec2Field
        value={value.vec}
        onChange={v => onChange({ ...value, vec: v })}
        schema={unwrapSchema(schema).shape.vec}
        object={object}
        meta={{
          ...meta,
          relativeTo: value.relative ? meta?.relativeTo : undefined,
        }}
      />
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={value.relative}
          onChange={e => setRelative(e.target.checked)}
        />
        Relative
      </label>
    </div>
  );
}

function InstantRelAbsVec2Field({
  value,
  onChange,
  schema,
  object,
  meta = schema.meta?.(),
}: FieldComponentProps<typeof InstantRelAbsVec2Schema>) {
  const setInstant = useCallback(
    (instant: boolean) => {
      if (value.instant === instant) return;
      onChange({ ...value, instant });
    },
    [onChange, value],
  );
  return (
    <div className="flex items-center gap-2">
      <RelAbsVec2Field
        value={value}
        onChange={v => onChange({ ...value, ...v })}
        schema={schema}
        object={object}
        meta={meta}
      />
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={value.instant}
          onChange={e => setInstant(e.target.checked)}
        />
        Instant
      </label>
    </div>
  );
}

function ColorField({
  value,
  onChange,
}: FieldComponentProps<typeof rgbSchema>) {
  return (
    <input
      className="w-24 rounded bg-gray-800 px-2 text-white"
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  );
}

function PolyShapeField({
  value,
  onChange,
  object,
}: FieldComponentProps<typeof polyShapeSchema>) {
  const levelScene = useEditScene();
  const [picking, setPicking] = useState<'union' | 'exclude' | null>(null);

  const onSelected = useCallback(
    (objectB: PolyObject, type: 'union' | 'exclude') => {
      if (!isCurrentScene(levelScene)) return;
      const objectA = object as PolyObject;
      const polyA = objectA.getPhysicsPolygons();
      const polyB = objectB.getPhysicsPolygons();
      const newPoly = (
        type === 'union'
          ? unionPolygons([polyA, polyB])
          : excludeShape(polyA, polyB)
      ).flat();
      const points = newPoly.flat().flat();
      let min = new Vector2(Infinity);
      let max = new Vector2(-Infinity);

      for (const point of points) {
        min = min.min(point);
        max = max.max(point);
      }
      const pos = min.avg(max);
      const scale = max.sub(min);
      const ogPos = objectA.get('position');
      const ogScale = objectA.get('scale');
      const ogRot = objectA.get('rotation');
      objectA.set('position', pos);
      objectA.set('scale', scale);
      objectA.set('rotation', 0);
      levelScene.removeObjectFromLevel(objectB);

      const undo = () => {
        objectA.set('position', ogPos);
        objectA.set('scale', ogScale);
        objectA.set('rotation', ogRot);
        levelScene.addObjectToLevel(objectB);
      };

      const redo = () => {
        objectA.set('position', pos);
        objectA.set('scale', scale);
        objectA.set('rotation', 0);
        levelScene.removeObjectFromLevel(objectB);
      };

      onChange(
        newPoly.map(p => p.map(v => v.sub(pos).div(scale))),
        undo,
        redo,
      );
    },
    [object, onChange, levelScene],
  );

  const startPicker = useCallback(
    (type: 'union' | 'exclude') => {
      if (!isCurrentScene(levelScene)) return;

      const editManager = levelScene.editManager;
      if (editManager.currentMode instanceof SelectObjectMode) {
        editManager.currentMode.cancel();
        setPicking(null);
        return;
      }

      const restoreMode = editManager.currentMode;
      // The manager is an external mutable editor controller.
      // eslint-disable-next-line react-hooks/immutability
      levelScene.editManager.currentMode = new SelectObjectMode(
        editManager,
        ((obj: LevelObject<any>) =>
          obj !== object && obj instanceof PolyObject) as (
          obj: LevelObject<any>,
        ) => obj is PolyObject,
        object => {
          onSelected(object, type);
          setPicking(null);
        },
        () => {
          editManager.overrideMode = false;
        },
        restoreMode,
      );

      setPicking(type);
      editManager.overrideMode = true;
    },
    [object, onSelected, levelScene],
  );

  return (
    <>
      <select
        className="rounded bg-gray-800 px-2 text-white"
        value={typeof value === 'string' ? value : undefined}
        onChange={e =>
          onChange(e.target.value as z.infer<typeof polyShapeSchema>)
        }
      >
        {polyShapeSchema.options.map(option =>
          option instanceof ZodArray ? null : (
            <option key={option.value} value={option.value}>
              {option.value}
            </option>
          ),
        )}
      </select>
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={() => startPicker('union')}
        title="Union"
      >
        {picking ? 'Cancel' : 'Union'}
      </button>
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={() => startPicker('exclude')}
        title="Exclude"
      >
        {picking ? 'Cancel' : 'Exclude'}
      </button>
    </>
  );
}

function FloorShapeField({
  value,
  onChange,
  object,
}: FieldComponentProps<typeof floorShapeSchema>) {
  // Converts the floor's polygon shape into a floor shape and turns the polygon
  // shape into a square.
  const onConvertHandler = useCallback(() => {
    const floor = object as Floor;
    const poly = floor.getBasePolygons();
    const prevShape = floor.getData().shape;
    floor.set('shape', 'rectangle');
    const min = poly
      .flat()
      .reduce(
        (acc, polygon) => acc.min(polygon),
        new Vector2(Infinity, Infinity),
      );
    onChange(
      poly.map(polygon => polygon.map(point => point.sub(min))),
      () => floor.set('shape', prevShape),
      () => floor.set('shape', 'rectangle'),
    );
  }, [object, onChange]);

  return (
    <div className="flex flex-col gap-2">
      <input
        className="w-full rounded bg-gray-800 px-2 text-white"
        type="text"
        value={JSON.stringify(value)}
        onChange={e => {
          try {
            const parsed = JSON.parse(e.target.value);
            onChange(parsed);
          } catch {
            // Ignore JSON parse errors
          }
        }}
      />
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={onConvertHandler}
      >
        Convert to Floor Shape
      </button>
    </div>
  );
}

function RotationField({
  value,
  onChange,
}: FieldComponentProps<typeof rotationSchema>) {
  return (
    <select
      className="rounded bg-gray-800 px-2 text-white"
      value={value}
      onChange={e =>
        onChange(Number(e.target.value) as z.output<typeof rotationSchema>)
      }
    >
      {rotationSchema.options.map(option => (
        <option key={option.value} value={option.value}>
          {option.value}°
        </option>
      ))}
    </select>
  );
}

function NumberField({
  value,
  schema,
  onChange,
  meta = schema.meta?.(),
}: FieldComponentProps<z.ZodNumber>) {
  const [draft, setDraft] = useState<string | null>(null);
  let min = -Infinity;
  let max = Infinity;

  if ('minValue' in schema && typeof schema.minValue === 'number')
    min = schema.minValue;
  if ('maxValue' in schema && typeof schema.maxValue === 'number')
    max = schema.maxValue;

  const step = meta?.step ?? 1;

  return (
    <input
      className="w-24 rounded bg-gray-800 px-2 text-white aria-invalid:ring-1 aria-invalid:ring-red-500"
      type="number"
      value={draft ?? value}
      aria-invalid={
        draft !== null &&
        (draft === '' || !schema.safeParse(Number(draft)).success)
      }
      min={min}
      max={max}
      step={step}
      onBlur={() => setDraft(null)}
      onChange={e => {
        const next = e.target.value;
        setDraft(next);
        if (next === '') return;
        const result = schema.safeParse(Number(next));
        if (result.success) onChange(result.data);
      }}
    />
  );
}

function BooleanField({ value, onChange }: FieldComponentProps<z.ZodBoolean>) {
  return (
    <input
      type="checkbox"
      checked={value}
      onChange={e => onChange(Boolean(e.target.checked))}
    />
  );
}

function StringField({ value, onChange }: FieldComponentProps<z.ZodString>) {
  return (
    <input
      className="w-full rounded bg-gray-800 px-2 text-white"
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
    />
  );
}

function EnumField({
  value,
  schema,
  onChange,
}: FieldComponentProps<z.ZodEnum<any>>) {
  let enumSchema = schema;
  while (
    enumSchema.type !== 'enum' &&
    'unwrap' in enumSchema &&
    typeof enumSchema.unwrap === 'function'
  ) {
    enumSchema = enumSchema.unwrap();
  }
  return (
    <select
      className="w-full rounded bg-gray-800 px-2 text-white"
      value={enumSchema.options.indexOf(value)}
      onChange={e => onChange(enumSchema.options[+e.target.value])}
    >
      {enumSchema.options.map((option, i) => (
        <option key={option} value={i}>
          {typeof option === 'number' ? enumSchema.enum[option] : option}
        </option>
      ))}
    </select>
  );
}

function applyLevelStyleDefault(
  scene: EditScene,
  objectType: string,
  replacement: StyleData | undefined,
) {
  const styleDefaults = { ...scene.level.config.styleDefaults };
  if (replacement) styleDefaults[objectType] = replacement;
  else delete styleDefaults[objectType];
  scene.level.config = { ...scene.level.config, styleDefaults };
  $styleDefaultsVersion.set($styleDefaultsVersion.get() + 1);
}

function StyleField({
  value,
  onChange,
  object,
}: FieldComponentProps<typeof styleSchema>) {
  const scene = useEditScene();
  useStore($styleDefaultsVersion);
  if (!(object instanceof PolyObject)) {
    throw new Error('Style stacks require a polygon object');
  }
  const objectType = getLevelObjectId(
    object.constructor as typeof LevelObject<any>,
  )!;
  const profile = object.styleProfile;
  const stack = resolveStyleStack(
    profile,
    value,
    scene.level.config.styleDefaults[objectType],
  );

  const setLevelDefault = (next: typeof stack | undefined) => {
    if (!isCurrentScene(scene)) return;
    const previous = scene.level.config.styleDefaults[objectType];
    const apply = (replacement: typeof stack | undefined) =>
      applyLevelStyleDefault(scene, objectType, replacement);
    apply(next);
    scene.editManager.history.push({
      name: `Set ${objectType} level style`,
      undo: () => apply(previous),
      redo: () => apply(next),
    });
  };

  return (
    <div className="flex min-w-48 flex-col gap-2">
      <div className="text-gray-400">
        {value === null ? 'Inheriting level default' : 'Object override'}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded bg-gray-800 px-2 py-1 disabled:opacity-50"
          disabled={value === null}
          onClick={() => onChange(null)}
        >
          Use level default
        </button>
        <button
          type="button"
          className="rounded bg-gray-800 px-2 py-1"
          onClick={() => setLevelDefault(styleStackSchema.parse(stack))}
        >
          Set as level default
        </button>
        {scene.level.config.styleDefaults[objectType] && (
          <button
            type="button"
            className="rounded bg-gray-800 px-2 py-1"
            onClick={() => setLevelDefault(undefined)}
          >
            Reset level default
          </button>
        )}
      </div>
      <select
        aria-label="Apply style preset"
        className="rounded bg-gray-800 px-2 text-white"
        value=""
        onChange={e => {
          const id = e.target.value;
          if (id) onChange(createStylePreset(profile, id));
        }}
      >
        <option value="">Apply preset...</option>
        {getStylePresetIds(profile).map(id => (
          <option key={id} value={id}>
            {id}
          </option>
        ))}
      </select>
      {stack.map((component, index) => {
        const definition = resolveStyle(profile, component.id);
        const paramsSchema = definition.params;
        const params = paramsSchema.parse(component.params);
        const move = (offset: number) => {
          const next = [...stack];
          const target = index + offset;
          if (target < 0 || target >= next.length) return;
          [next[index], next[target]] = [next[target]!, next[index]!];
          onChange(next);
        };
        return (
          <div key={component.instanceId} className="rounded bg-gray-900 p-2">
            <div className="flex items-center justify-between gap-1">
              <span>{definition.label}</span>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  title={`Move ${definition.label} up`}
                  disabled={index === 0}
                  onClick={() => move(-1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  title={`Move ${definition.label} down`}
                  disabled={index === stack.length - 1}
                  onClick={() => move(1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  title={`Duplicate ${definition.label}`}
                  onClick={() => {
                    const copy = {
                      ...component,
                      instanceId: createStyleComponent(profile, component.id, 0)
                        .instanceId,
                    };
                    onChange([
                      ...stack.slice(0, index + 1),
                      copy,
                      ...stack.slice(index + 1),
                    ]);
                  }}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  title={`Remove ${definition.label}`}
                  onClick={() => onChange(stack.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
            </div>
            {Object.entries(paramsSchema.shape).map(([key, fieldSchema]) => {
              const Comp = getSchemaComponent(fieldSchema as z.ZodType);
              if (!Comp) return null;
              return (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 text-gray-300"
                >
                  {key}
                  <Comp
                    value={params[key]}
                    schema={fieldSchema as z.ZodType}
                    object={object}
                    onChange={v => {
                      const result = updateStyleParam(
                        profile,
                        component,
                        key,
                        v,
                      );
                      if (!result.success) {
                        console.error(
                          `Invalid style parameter "${key}"`,
                          result.error,
                        );
                        return;
                      }
                      onChange(
                        stack.map((item, i) =>
                          i === index ? { ...item, params: result.data } : item,
                        ),
                      );
                    }}
                  />
                </div>
              );
            })}
          </div>
        );
      })}
      <select
        aria-label="Add style component"
        className="rounded bg-gray-800 px-2 text-white"
        value=""
        onChange={e => {
          if (e.target.value)
            onChange([
              ...stack,
              createStyleComponent(profile, e.target.value, 0),
            ]);
        }}
      >
        <option value="">Add component...</option>
        {getStyleIds(profile).map(id => (
          <option key={id} value={id}>
            {resolveStyle(profile, id).label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ObjectIdField({
  value,
  onChange,
  schema,
  meta = schema.meta?.(),
}: FieldComponentProps<typeof objectIdSchema>) {
  const levelScene = useEditScene();
  const ofType = meta?.ofType;
  const ObjectClass =
    typeof ofType === 'string' ? getLevelObjectClass(ofType) : null;
  const filter = useMemo(
    () =>
      (meta?.filter ??
        (ObjectClass
          ? (obj: LevelObject<any>) => obj instanceof ObjectClass
          : () => true)) as (obj: LevelObject<any>) => obj is LevelObject<any>,
    [meta, ObjectClass],
  );
  const [isPicking, setIsPicking] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (!isHovered) return;

    if (!isCurrentScene(levelScene)) return;

    const object = levelScene.objects.getById(value);
    if (!object) return;
    // The manager is an external mutable editor controller.
    // eslint-disable-next-line react-hooks/immutability
    levelScene.editManager.highlightedObject = object as LevelObject<any>;

    return () => {
      levelScene.editManager.highlightedObject = null;
    };
  }, [isHovered, value, levelScene]);

  const startPicker = useCallback(() => {
    if (!isCurrentScene(levelScene)) return;

    const editManager = levelScene.editManager;

    if (editManager.currentMode instanceof SelectObjectMode) {
      editManager.currentMode.cancel();
      if (isPicking) return;
    }

    const restoreMode = editManager.currentMode;
    const som = new SelectObjectMode(
      editManager,
      filter,
      object => onChange(object.id),
      () => {
        setIsPicking(false);
        editManager.overrideMode = false;
      },
      restoreMode,
    );

    // The manager is an external mutable editor controller.
    // eslint-disable-next-line react-hooks/immutability
    editManager.currentMode = som;
    editManager.overrideMode = true;

    setIsPicking(true);
  }, [levelScene, filter, isPicking, onChange]);

  return (
    <div className="flex items-center gap-2">
      <input
        className="w-24 rounded bg-gray-800 px-2 text-white"
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      />
      <button
        type="button"
        className="rounded bg-gray-700 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-gray-800"
        onClick={startPicker}
        title={
          isPicking
            ? 'Cancel picking'
            : ObjectClass
              ? `Pick an object of type ${ObjectClass.name}`
              : 'Pick an object'
        }
      >
        {isPicking ? 'Cancel' : 'Pick'}
      </button>
    </div>
  );
}

function ArrayField({
  value,
  onChange,
  schema,
  object,
}: FieldComponentProps<z.ZodArray<z.ZodType>>) {
  // must unwrap schema because the schema might be wrapped in effects or refinements, and we need the underlying array schema to access the element type.
  let arraySchema = schema;
  while (
    arraySchema.type !== 'array' &&
    'unwrap' in arraySchema &&
    typeof arraySchema.unwrap === 'function'
  ) {
    arraySchema = arraySchema.unwrap() as z.ZodArray<z.ZodType>;
  }
  const itemSchema = arraySchema.element;
  const ItemComponent = getSchemaComponent(itemSchema);

  const addItem = useCallback(() => {
    onChange([...value, itemSchema.parse(undefined)]);
  }, [value, onChange, itemSchema]);

  const removeItem = useCallback(
    (index: number) => {
      onChange(value.filter((_, i) => i !== index));
    },
    [value, onChange],
  );

  const moveUp = useCallback(
    (index: number) => {
      if (index === 0) {
        // insert a new element at the start of the array
        const newArray = [itemSchema.parse(undefined), ...value];
        onChange(newArray);
        return;
      }
      const newArray = [...value];
      [newArray[index - 1], newArray[index]] = [
        newArray[index],
        newArray[index - 1],
      ];
      onChange(newArray);
    },
    [value, onChange, itemSchema],
  );

  const moveDown = useCallback(
    (index: number) => {
      if (index === value.length - 1) {
        // insert a new element at the end of the array
        const newArray = [...value, itemSchema.parse(undefined)];
        onChange(newArray);
        return;
      }
      const newArray = [...value];
      [newArray[index], newArray[index + 1]] = [
        newArray[index + 1],
        newArray[index],
      ];
      onChange(newArray);
    },
    [value, onChange, itemSchema],
  );

  if (!ItemComponent) {
    console.warn('No component found for item schema:', itemSchema);
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      {value.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <ItemComponent
            value={item}
            onChange={(newValue: z.output<typeof itemSchema>) => {
              const newArray = [...value];
              newArray[index] = newValue;
              onChange(newArray);
            }}
            schema={itemSchema}
            object={object}
          />
          <button
            className="cursor-pointer rounded bg-blue-600 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-blue-800"
            type="button"
            onClick={() => moveUp(index)}
          >
            <Icon icon="mdi:arrow-up" />
          </button>
          <button
            className="cursor-pointer rounded bg-blue-600 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-blue-800"
            type="button"
            onClick={() => moveDown(index)}
          >
            <Icon icon="mdi:arrow-down" />
          </button>
          <button
            className="cursor-pointer rounded bg-red-600 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-red-800"
            type="button"
            onClick={() => removeItem(index)}
          >
            <Icon icon="mdi:delete" />
          </button>
        </div>
      ))}
      <button
        className="ml-auto w-fit cursor-pointer rounded bg-green-600 px-2 py-1 text-white disabled:cursor-not-allowed disabled:bg-green-800"
        type="button"
        onClick={addItem}
      >
        <Icon icon="mdi:plus" />
      </button>
    </div>
  );
}

registerSchemaComponent(Vec2Schema, Vec2Field);
registerSchemaComponent(NormalVec2Schema, NormalVec2Field);
registerSchemaComponent(RelAbsVec2Schema, RelAbsVec2Field);
registerSchemaComponent(InstantRelAbsVec2Schema, InstantRelAbsVec2Field);
registerSchemaComponent(rgbSchema, ColorField);
registerSchemaComponent(polyShapeSchema, PolyShapeField);
registerSchemaComponent(floorShapeSchema, FloorShapeField);
registerSchemaComponent(rotationSchema, RotationField);
registerSchemaComponent(numberSchema, NumberField);
registerSchemaComponent(booleanSchema, BooleanField);
registerSchemaComponent(stringSchema, StringField);
registerSchemaComponent(objectIdSchema, ObjectIdField);
registerSchemaComponent(styleSchema, StyleField);
registerZodTypeComponent('string', StringField);
registerZodTypeComponent('boolean', BooleanField);
registerZodTypeComponent('number', NumberField);
registerZodTypeComponent('array', ArrayField);
registerZodTypeComponent('enum', EnumField);
