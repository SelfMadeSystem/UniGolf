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

## License

This project is licensed under the GPL-3.0 License. See the [LICENSE](LICENSE) file for details.
