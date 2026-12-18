// DRAFTLINE card set: 12 unique cards, 2 copies each in a 24-card deck.
// Every ship has a DRAFT: it only attacks while the tide is at least that deep.
// Big ships hit hard but sit GROUNDED in the mud whenever the tide runs low.
(function (root) {
  'use strict';
  var CARDS = [
    { id: 'reed-skiff',      name: 'Reed Skiff',      kind: 'ship', cost: 1, power: 1, hull: 1, draft: 1,
      trait: 'SCOUT', text: 'SCOUT · Deploy at tide ≤ 2: draw 1.', sails: 1, hullColor: '#8a6b3f', sailColor: '#f2e3c2', scale: 0.62 },
    { id: 'net-dory',        name: 'Net Dory',        kind: 'ship', cost: 1, power: 2, hull: 1, draft: 2,
      text: 'Fast hull; afloat above tide 1.', sails: 1, hullColor: '#5d7a52', sailColor: '#e8f0d8', scale: 0.7 },
    { id: 'lantern-cutter',  name: 'Lantern Cutter',  kind: 'ship', cost: 2, power: 2, hull: 2, draft: 2,
      trait: 'PILOT', text: 'PILOT · Neighbours need -1 draft.', sails: 2, hullColor: '#31556e', sailColor: '#ffe9a8', scale: 0.8 },
    { id: 'salt-sloop',      name: 'Salt Sloop',      kind: 'ship', cost: 2, power: 3, hull: 1, draft: 3,
      trait: 'RAM', text: 'RAM · +2⚔ vs GROUNDED ships.', sails: 2, hullColor: '#7a4a56', sailColor: '#f6d9de', scale: 0.82 },
    { id: 'reef-runner',     name: 'Reef Runner',     kind: 'ship', cost: 3, power: 3, hull: 2, draft: 1,
      trait: 'SHOAL', text: 'SHOAL · +1⚔ while tide ≤ 2.', sails: 2, hullColor: '#2e7d74', sailColor: '#d2f2ec', scale: 0.88 },
    { id: 'brine-brigantine',name: 'Brine Brigantine',kind: 'ship', cost: 3, power: 3, hull: 3, draft: 3,
      trait: 'BULWARK', text: 'BULWARK · Deploy afloat: +2 Harbor.', sails: 3, hullColor: '#4a3f6b', sailColor: '#ddd6f5', scale: 0.95 },
    { id: 'anchor-galleon',  name: 'Anchor Galleon',  kind: 'ship', cost: 4, power: 4, hull: 5, draft: 4,
      trait: 'REFLOAT', text: 'REFLOAT · Rising water lifts it from grounded: +2⚔.', sails: 3, hullColor: '#6e3b2a', sailColor: '#f7e0c8', scale: 1.05 },
    { id: 'leviathan-hulk',  name: 'Leviathan Hulk',  kind: 'ship', cost: 5, power: 6, hull: 6, draft: 5,
      trait: 'WAKE', text: 'WAKE · Ship hits also deal 2 to Harbor.', sails: 4, hullColor: '#26343f', sailColor: '#cfe3ef', scale: 1.18 },
    { id: 'tide-up',         name: 'Tide Up',         kind: 'spell', cost: 1, spell: 'tideUp',
      text: 'Tide +2 for 2 turns. Both fleets feel it.' },
    { id: 'tide-down',       name: 'Tide Down',       kind: 'spell', cost: 1, spell: 'tideDown',
      text: 'Tide -2 for 2 turns. Grounds heavy ships.' },
    { id: 'storm',           name: 'Storm',           kind: 'spell', cost: 2, spell: 'storm',
      text: '2 damage to every draft 4+ ship.' },
    { id: 'repair',          name: 'Repair',          kind: 'spell', cost: 1, spell: 'repair',
      text: 'Restore 3 hull, or 3 Harbor.' }
  ];
  var BY_ID = {};
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });
  root.DL = root.DL || {};
  root.DL.CARDS = CARDS;
  root.DL.CARD_BY_ID = BY_ID;
  if (typeof module !== 'undefined' && module.exports) module.exports = { CARDS: CARDS, CARD_BY_ID: BY_ID };
})(typeof window !== 'undefined' ? window : globalThis);
