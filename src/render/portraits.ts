import { CREW, type CrewKind, type FoeKind, type Kind } from '../game/kinds';
import { drawn } from '../ui/drawn';
import { foePicture } from './figures/foes';

const made = new Map<Kind, string>();

/** A small picture of somebody, as the address of a picture. */
export const portrait = (kind: Kind): string => {
  if (kind in CREW) return drawn(kind as CrewKind, 'still', true);
  const known = made.get(kind);
  if (known) return known;
  const url = `data:image/svg+xml,${encodeURIComponent(foePicture(kind as FoeKind))}`;
  made.set(kind, url);
  return url;
};
