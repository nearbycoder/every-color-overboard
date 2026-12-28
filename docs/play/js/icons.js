// Small line drawings, all on a 24-unit grid.
const S = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
export const icon = {
  // Qualities
  colour: S('<circle cx="9" cy="9" r="5.2"/><circle cx="15" cy="9.6" r="5.2"/><circle cx="12" cy="15" r="5.2"/>'),
  contrast: S('<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6a8.4 8.4 0 0 1 0 16.8z" fill="currentColor"/>'),
  fine: S('<path d="M3 6h18M3 9h18M3 12h18M3 15h18M3 18h18"/>'),
  symmetry: S('<path d="M12 3v18" stroke-dasharray="1.6 2.6"/><path d="M9.6 6C5 4 2.800 8 5 12c-1.600 3.400 1 7 4.600 5.400M14.400 6c4.600-2 6.800 2 4.600 6 1.600 3.400-1 7-4.600 5.400"/>'),
  swirl: S('<path d="M12.300 12.200c.9-1.300 2.900-.3 2.600 1.500-.4 2.300-3.600 2.800-5.200.9C7.500 12 9 8.300 12.400 7.700c4.100-.7 7.300 3 6.700 7-.7 4.600-5.600 7.200-10 5.600"/>'),
  space: S('<rect x="3.600" y="4.600" width="16.800" height="14.800" stroke-dasharray="2.300 2.500"/><circle cx="8" cy="15.400" r="1.700" fill="currentColor"/>'),
  // Drops
  dropper: S('<path d="M12 3.500c3.400 4.600 5.500 7.300 5.500 10.300a5.500 5.500 0 0 1-11 0c0-3 2.100-5.700 5.500-10.300z"/>'),
  brush: S('<path d="M19.500 3.500 11 12M12.600 9.400l2.300 2.300c-1 2.800-3.300 4-6.300 4.300.4-3 1.500-5.400 4-6.600z"/><path d="M4 14h.01M6 19h.01M11 20h.01M3.500 9.500h.01" stroke-width="2.700"/>'),
  flower: S('<path d="M12 12.500c-3.600 0-5-2.600-4.600-7.500l2.700 2L12 3.500 13.900 7l2.700-2c.4 4.900-1 7.500-4.600 7.500zM12 12.500V21M12 19.500c-3.600 0-5.200-1.600-5.500-4.200 3 0 5 1.300 5.500 4.200zM12 20c2.700 0 4.300-1.300 4.600-3.600-2.500 0-4.200 1.200-4.600 3.600z"/>'),
  gall: S('<path d="M12 3.500c3.400 4.600 5.500 7.300 5.500 10.300a5.500 5.500 0 0 1-11 0c0-3 2.100-5.700 5.500-10.300z" stroke-dasharray="2.200 2.400"/><path d="m9.500 13 2 1.800-1.200 2.200M13.500 11l-.6 2.600 2.200 1.200"/>'),
  rings: S('<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="5.200"/><circle cx="12" cy="12" r="8.700"/>'),
  // Strokes
  breath: S('<path d="M3 9h10.500c3.300 0 3.300-4.700.4-4.700-1.500 0-2.300 1-2.300 2.100M3 13h15c3.700 0 3.700 5.400.4 5.400-1.700 0-2.500-1.100-2.500-2.300M3 17h7.500"/>'),
  comb: S('<path d="M3.500 6.500h17v3.500h-17zM6 10v8M10 10v8M14 10v8M18 10v8"/>'),
  rake: S('<path d="M3.500 6.500h17v2.500h-17zM5 9v9M12 9v9M19 9v9"/>'),
  finecomb: S('<path d="M3.500 6h17v4h-17zM4.700 10v8M6.900 10v8M9.100 10v8M11.300 10v8M13.500 10v8M15.700 10v8M17.900 10v8M20 10v8"/>'),
  eddy: S('<path d="M20 4 12.500 11.500M12 12.500c1.700-.6 2.900 1.100 2 2.600-1.200 2-4.700 1.600-5.500-.8-.9-2.900 1.300-5.500 4-5.900M6 9c-2.500 4-1 10 4.500 11 4.700.8 8.500-2.400 8.500-6.500"/>'),
  stylus: S('<path d="m20 4-9.500 9.500M10.500 13.500 7 20.500M4 20.500c4-3 7 1 10-1s4-1.500 6-.5"/>'),
  // Drawers
  inks: S('<path d="M7.500 8.500h9l1.500 4c1 4-1 8-6 8s-7-4-6-8zM8.300 8.500c-1.300-1-1.300-2.600 0-3.500h7.400c1.300.9 1.300 2.500 0 3.500M9.500 12.500v3.500"/>'),
  tools: S('<path d="M3.500 5.500h12v3.300h-12zM5.500 8.800v6M9.500 8.800v6M13.500 8.800v6M20 4v16"/>'),
  helpers: S('<circle cx="8.500" cy="7.500" r="3.200"/><path d="M2.800 19.500c0-4 2.300-6.500 5.700-6.500s5.700 2.500 5.700 6.500"/><circle cx="17" cy="9.500" r="2.400"/><path d="M16 14.500c3.200-.4 5.200 1.700 5.200 5"/>'),
  trade: S('<path d="M4 10h16v10H4zM3 10l2-5.500h14L21 10M8 10v2.200a2 2 0 0 1-4 0M12 10v2.200a2 2 0 0 1-4 0M16 10v2.200a2 2 0 0 1-4 0M20 10v2.200a2 2 0 0 1-4 0"/>'),
  guild: S('<path d="M12 3l7.500 2.800v5.400c0 4.600-3 7.800-7.500 9.800-4.500-2-7.500-5.200-7.500-9.800V5.800zM8.500 11c2 2.500 5 2.500 7 0M8.500 14.500c2 2 5 2 7 0"/>'),
  pigment: S('<path d="M4.500 13h15c0 4.500-3 7.500-7.500 7.500S4.500 17.500 4.500 13zM14 13l5-9.500M7 9.500h.01M10 7h.01M11.500 10h.01" /><path d="M7 9.500h.01M10 7h.01M11.500 10h.01" stroke-width="2.700"/>'),
  // Doing
  undo: S('<path d="M8.500 5 4 9.500 8.500 14M4.500 9.500H14c3.500 0 6 2.200 6 5.200S17.500 20 14 20h-3"/>'),
  skim: S('<path d="M3 7c3-2 5 2 9 0s6 2 9 0M4 12h16M7 12v6.500h10V12"/>'),
  lift: S('<path d="M5 20.500V8c0-2.500 2-4.500 5-4.500h9V16c0 2.500-2 4.500-4.500 4.500zM10 14.500l3-3.500 3 3.500M13 11v6"/>'),
  turns: S('<path d="M5 9a8 8 0 0 1 14-1M19 4v4.500h-4.500M19 15a8 8 0 0 1-14 1M5 20v-4.500h4.500"/>'),
  menu: S('<path d="M4 7h16M4 12h16M4 17h10"/>'),
  close: S('<path d="m6 6 12 12M18 6 6 18"/>')
}
export const QUALITY = [['Colour', icon.colour], ['Contrast', icon.contrast], ['Fineness', icon.fine], ['Symmetry', icon.symmetry], ['Swirl', icon.swirl], ['Empty space', icon.space]]
export const DROPS = [['Dropper', icon.dropper, 'One drop. Hold to pour it wider.'], ['Brush', icon.brush, 'A flick of nine small beads.'], ['Flower', icon.flower, 'A whole bloom from one tap.'], ['Gall', icon.gall, 'Clear drops that crack ink into veins.'], ['Rings', icon.rings, 'Five rings, ink and water in turn.']]
export const DRAGS = [['Breath', icon.breath, 'Blow softly across the water.'], ['Comb', icon.comb, 'Seven teeth. Feathers.'], ['Rake', icon.rake, 'Five far-apart tines. Big waves.'], ['Fine comb', icon.finecomb, 'Close teeth. Engraved lines.'], ['Eddy stick', icon.eddy, 'Stir, and the bath winds up.'], ['Stylus', icon.stylus, 'One thin line, drawn by hand.']]
export const DRAWERS = [['Inks', icon.inks], ['Tools', icon.tools], ['Helpers', icon.helpers], ['Trade', icon.trade], ['Guild', icon.guild], ['Pigments', icon.pigment]]
export const INK_NAMES = ['Clear water', 'Indigo', 'Madder', 'Weld Yellow', 'Eggshell White', 'Malachite', 'Lampblack', 'Verdigris', 'Cochineal', 'Smalt', 'Saffron', 'Murex', 'Shy Violet', 'Drowned Green', 'Gold Leaf', 'Moon Silver', 'Wanderer', 'Rose Window', 'Opal']
export const GUILDS = [null,
  ['The Peacock', 'Combs, crossed and crossed again.', 'Wants many close strokes. Combs grow teeth, answer themselves, and pay for every crossing.'],
  ['The Stone', 'Weight, veins and nerve.', 'Wants few marks and big ones. One print dresses two places, and restraint pays threefold.'],
  ['The Garden', 'Flowers that spread.', 'Drops come up as flowers, prints climb to the next wall, and the city pays more the longer it blooms.'],
  ['The Tempest', 'Water that will not wait.', 'The bath moves by itself. Pull two and three different sheets from one, and hang them quickly.']]
