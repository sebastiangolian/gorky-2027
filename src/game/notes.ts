import type { CrewKind, FoeKind } from './kinds';

/** What the crew has worked out about every creature, in their own words. */
export const NOTES: Record<FoeKind, readonly [CrewKind, string]> = {
  shuck: ['rook', 'Weighs nothing. One good shove and it is somebody else\'s problem, or the sea\'s.'],
  wheeze: ['juno', 'It needs a straight line. Stand behind a lamp, a wall or a friend it likes less than you.'],
  drudge: ['mara', 'Three cells wide and slow to change its mind. Walk round it. Or turn it round, and let it tidy up its own.'],
  wickeater: ['hessel', 'It drinks lamps. Leave one burning where you want it to go, and be there first.'],
  angler: ['mara', 'It wants to reel you in, so stand where the way to it goes through a wall. My harpoon does the same thing better.'],
  gaff: ['juno', 'You cannot outrun it, but it is not picky: it hits whatever gets in between. So let one of its friends stand in between.'],
  burr: ['juno', 'Do not touch it. Push it into a crowd, then shoot it. Best firework I have seen since the harvest fair.'],
  hullback: ['rook', 'Too heavy to move, too stupid to turn. Get it to charge at another one and go and have a sandwich.'],
  bloom: ['juno', 'Everything small comes from here. Burn it, light it, but do not leave it for later.'],
  murk: ['edda', 'Lamps are money down the drain near this one. Throw something heavy, or set fire to it.'],
  brood: ['rook', 'Two more inside, like those wooden dolls. Shove it into the water and you get none.'],
  tender: ['edda', 'Somebody has to do the looking after, even among them. I am sorry, dear. You first.'],
  auger: ['rook', 'I know that pump. It only runs straight, and it never looks what is in front of it. So put something in front of it.'],
  eel: ['mara', 'It ties a better knot than I do. Do not pull. Hit it, or get somebody to hit it for you.'],
  ballast: ['rook', 'Five tons and no brakes. Stand where it is not going to be, and see to it that the rail there is broken.'],
  wake: ['edda', 'It is owed something, and it knows where we keep it. Roll barrels at it. That is the only interest I pay.'],
  toll: ['mara', 'Two cells away it rings you. Next to it, it crushes you. Three cells away it has to come and ask nicely.'],
  choir: ['hessel', 'In the dark they mend each other. Keep a light on them. They were always better in the evenings.'],
  undertow: ['hessel', 'It strikes twice, and it always leaves a gap between the two. I watched it for four nights. There is always a gap.'],
};
