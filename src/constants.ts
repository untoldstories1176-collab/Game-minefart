export interface BlockConfig {
  id: string;
  color: string;
  label: string;
  opacity?: number;
}

export const BLOCK_TYPES: Record<string, BlockConfig> = {
  dirt: { id: 'dirt', color: '#8B4513', label: 'Dirt' },
  grass: { id: 'grass', color: '#228B22', label: 'Grass' },
  stone: { id: 'stone', color: '#808080', label: 'Stone' },
  wood: { id: 'wood', color: '#A0522D', label: 'Wood' },
  glass: { id: 'glass', color: '#ADD8E6', opacity: 0.6, label: 'Glass' },
};

export type BlockType = keyof typeof BLOCK_TYPES;

export const MOVE_SPEED = 0.1;
export const JUMP_FORCE = 0.15;
export const GRAVITY = 0.005;
