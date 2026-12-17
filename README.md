# UniGolfJS

Recreation of MonoGolf in JavaScript. Original [UniGolf](https://github.com/SelfMadeSystem/UniGolf-Godot) was made in Godot, but I felt more comfortable continuing the game in TypeScript.

## Installation

```bash
bun i
```

## Development

```bash
bun run dev
```

## Building

```bash
bun run build
```

Output will be in the `dist` folder. You can serve it with any static file server.

## Testing

```bash
bun test
```

Physics collision detection lives in `src/game/collisionMath.ts`, separate from
scene integration in `src/game/physics.ts`. Collision times are fractions of a
tick. Ball-ball detection currently ignores significant initial overlaps; the
tests cover this existing limitation as well as normal collision response.

`LevelDefinition` contains the editable objects and level configuration.
`LevelRuntime` owns the current object collection, active tee, and checkpoint
stack. Each play session starts with fresh checkpoints. For now the editor and
runtime still share object instances; returning to the editor restores the
play session's initial state before reusing them.

Each level scene lazily owns a `LevelRenderer` with separate floor and water
batch caches. `RenderInfo` includes level-specific frame data because every
current drawable is used in a level view. Patterned-floor drawing remains on
the floor object for now, but its canvas cache belongs to the renderer. Level
objects receive their owning runtime for gameplay and checkpoint operations.
The runtime requests camera focus through a scene-provided callback; delayed
requests are cancelled on state restoration or scene disposal. The application
keeps the active scene store for scene switching and supplies scenes to their
UI through React context.

## Polygon styles

Polygon objects can inherit a level default stack for their object type or use
an individual stack. In an object's Style editor, apply a preset or add,
duplicate, remove and reorder components. Editing an inherited stack creates an
object override; use "Set as level default" to share a stack with other
inheriting objects. An empty stack is allowed. Component order controls drawing
order within the same render layer and z; global render layers still take
precedence.

Wall, moving wall and door components and presets are in `src/render/styles/`.
Their default stack contains separate height fill, outline, top fill and water
wall components. Wall styles share the object's effective render height, so
their top, extrusion and details stay aligned.
`defineStyle` infers each component renderer's parameter type from its Zod
schema. Parameters must have defaults. Invalid stored parameters and unknown
component IDs are reported in the console and replaced with defaults. The
serialized parameter record is dynamically typed because its schema depends
on the selected object type and component ID.

Render state provides optional capabilities such as activation and direction.
Floor and water still use their existing batched renderers, and several other
objects retain additional object-specific rendering.

## License

This project is licensed under the GPL-3.0 License. See the [LICENSE](LICENSE) file for details.
