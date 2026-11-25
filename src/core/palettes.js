import { pal } from './color.js';

/** The five snow tones, dark -> light. Snow never uses any other colour. */
export const SNOW_HEX = ['#546088', '#8090ba', '#b8c6e4', '#e2e9f7', '#f8faff'];
/** Five ice tones, each one step lighter than the water it replaces. */
export const ICE_HEX = ['#426280', '#6890ac', '#92bace', '#bedce9', '#eaf6fb'];
/** Falling flakes: far, middle and near layer. */
export const FLAKE_HEX = ['#cdd6e8', '#f0f4fc', '#ffffff'];

export const SNOW = pal(SNOW_HEX);
export const ICE = pal(ICE_HEX);
export const FLAKE = pal(FLAKE_HEX);

/**
 * Summer art palettes. Index 0 is the darkest (used for outlines),
 * the last entry is the brightest highlight. Light comes from the top-left.
 */
export const P = {
  grass: pal(['#183524', '#22462b', '#2e5c33', '#3d7337', '#518b3b', '#6aa344', '#8dbd52', '#b2d86a']),
  forest: pal(['#0b1712', '#112018', '#172b1d', '#1e3522', '#264027', '#30492b']),
  litter: pal(['#2a2518', '#3a3020', '#4b3d27']),
  dirt: pal(['#3b2a20', '#553c2a', '#71513a', '#8d6b49', '#a9865b', '#c3a171']),
  sand: pal(['#6f5e40', '#8f7a52', '#ae9866', '#c8b47f', '#ddcd9b']),
  mud: pal(['#2a2a20', '#3a3828', '#4a4630']),
  pebble: pal(['#4e4a46', '#7b7770', '#a8a49a', '#cfcbc0']),
  water: pal(['#11284a', '#16345a', '#1c4469', '#245678', '#2d6a89', '#3d849e', '#5ea4b8', '#93cfd6', '#c9eef0']),
  reflect: pal(['#10302f', '#16403a', '#1f5148']),
  flower: pal(['#f4f0e3', '#f3d04c', '#ec8daa', '#a78ce4', '#f08a4b', '#e8b43c']),
  oak: pal(['#10261a', '#183621', '#234a29', '#316233', '#447d3b', '#5c9a43', '#7db650', '#a6d065']),
  birch: pal(['#22321a', '#344c20', '#4c6b28', '#688b31', '#88aa3b', '#a9c74b', '#cde268']),
  pine: pal(['#0a1a15', '#10261d', '#173526', '#1f4730', '#295a3a', '#356f46', '#468653']),
  bush: pal(['#11261d', '#1a3826', '#264d2f', '#356538', '#478043', '#5f9b4d', '#80b95c']),
  bark: pal(['#1e140e', '#352419', '#4f3524', '#6c4a31', '#8b6343', '#a67e56']),
  birchBark: pal(['#28282c', '#5f5b52', '#a39d8c', '#cfc9b8', '#ebe6d6', '#faf7ee']),
  stone: pal(['#1f2128', '#30343e', '#474d5a', '#626a78', '#808895', '#a3aab5', '#c7ccd3']),
  moss: pal(['#2f4a24', '#466a2c', '#5f8a36']),
  log: pal(['#24170f', '#3c2718', '#573a24', '#734f31', '#8f6741', '#ab8153']),
  logEnd: pal(['#4a3424', '#7a5a3c', '#a5825a', '#c6a678', '#dcc192']),
  roof: pal(['#24171e', '#3d232a', '#5a3234', '#77443f', '#94594a', '#b0725a', '#c98f6c']),
  glow: pal(['#d2762c', '#f29b3d', '#ffc25a', '#ffe08c', '#fff3c4']),
  wood: pal(['#2a1c14', '#45301f', '#634630', '#835f41', '#a37b54', '#bf9a6c']),
  reed: pal(['#263519', '#3b4f22', '#586e2c', '#7b8c38', '#a1a64a']),
  cattail: pal(['#2e1c12', '#4e321f', '#6f4b2d', '#8c6540']),
  smoke: pal(['#8d93a0', '#b4bac4', '#d9dde3']),
  berry: pal(['#7c1f33', '#b8354d', '#e0607a']),
  metal: pal(['#1c1c22', '#3b3d46', '#6b6e78']),
};
