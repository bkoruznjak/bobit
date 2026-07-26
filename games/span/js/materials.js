export const MATERIALS = {
  wooden_beam: {
    id: 'wooden_beam',
    name: 'Wooden Beam',
    kind: 'beam',
    cost: 12,
    massPerLength: 0.05,
    breakStrain: 0.12,
    color: '#c49a6c',
    outline: '#8a6840',
    thickness: 8,
  },
  support_box: {
    id: 'support_box',
    name: 'Support Box',
    kind: 'box',
    cost: 28,
    mass: 22,
    size: 32,
    color: '#6b5b4a',
    outline: '#3f352c',
  },
};

export function getMaterial(id) {
  return MATERIALS[id] || MATERIALS.wooden_beam;
}
