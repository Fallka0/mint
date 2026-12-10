// Rarity colours for slab labels (the only place rarity colour appears).

export const RARITY_COLOR: Record<string, string> = {
  common: '#8a8a90',
  uncommon: '#4fa83a',
  rare: '#3d8bff',
  epic: '#a35cff',
  legendary: '#f0963a',
  mythic: '#e8c23a',
  icon: '#2fb0b8',
  marvel: '#d8362f',
  dc: '#4a6ad8',
  starwars: '#8a9aaa',
  gaminglegends: '#6a4fe0',
  dark: '#c42ba8',
  frozen: '#8cc8f0',
  lava: '#e0662a',
  shadow: '#6a6a6a',
  slurp: '#2fe0c8',
}

const NAMES: Record<string, string> = {
  icon: 'Icon Series',
  marvel: 'Marvel',
  dc: 'DC',
  starwars: 'Star Wars',
  gaminglegends: 'Gaming Legends',
  dark: 'Dark Series',
  frozen: 'Frozen Series',
  lava: 'Lava Series',
  shadow: 'Shadow Series',
  slurp: 'Slurp Series',
}

export function rarityLabel(r: string): string {
  return NAMES[r] ?? r.charAt(0).toUpperCase() + r.slice(1)
}
