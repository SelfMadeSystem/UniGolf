import type { Renderer } from './renderer';
import { atom } from 'nanostores';

export const $renderer = atom<Renderer | null>(null);
