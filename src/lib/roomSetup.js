export const ROOM_FUNCTION_OPTIONS = {
  living: ['Family Lounge', 'Entertainment', 'Formal Seating'],
  bedroom: ['Sleep Focus', 'Work + Sleep', 'Guest Room'],
  kitchen: ['Daily Cooking', 'Chef Setup', 'Compact Utility'],
  bathroom: ['Quick Utility', 'Spa Feel', 'Family Utility'],
  utility: ['Storage + Laundry', 'Home Office', 'Gym Corner'],
};

export const FURNITURE_CATALOG = {
  living: ['Sofa', 'TV Unit', 'Coffee Table', 'Bookshelf'],
  bedroom: ['Bed', 'Cupboard', 'Study Desk', 'Night Stand'],
  kitchen: ['Cabinet', 'Island Counter', 'Fridge', 'Dining Set'],
  bathroom: ['Vanity', 'Storage Rack', 'Shower Zone'],
  utility: ['Work Desk', 'Wardrobe', 'Gym Bench', 'Laundry Rack'],
};

export const ROOM_LAYOUT_PRESETS = {
  living: ['Conversation', 'TV Focus', 'Open Flow'],
  bedroom: ['Sleep Focus', 'Storage Focus', 'Work + Sleep'],
  kitchen: ['Cooking Triangle', 'Dining Edge', 'Compact Utility'],
  bathroom: ['Daily Utility', 'Spa Layout'],
  utility: ['Office Mode', 'Storage Mode', 'Gym Mode'],
};

export const DIY_DECOR_THEMES = [
  { id: 'warm', name: 'Warm Earth', accent: '#c48f63' },
  { id: 'cool', name: 'Urban Cool', accent: '#6a9fb5' },
  { id: 'mono', name: 'Minimal Mono', accent: '#8e8e8e' },
  { id: 'lux', name: 'Luxury Gold', accent: '#c9a24b' },
];

export function buildRoomSetupModel(property) {
  const bedrooms = Math.max(1, Number(property?.bedrooms || 2));
  const bathrooms = Math.max(1, Number(property?.bathrooms || 1));
  const totalArea = Math.max(600, Number(property?.areaSqft || 900));
  const livingArea = Math.round(totalArea * 0.32);
  const bedroomArea = Math.round(totalArea * 0.16);
  const bathroomArea = Math.round(totalArea * 0.08);
  const kitchenArea = Math.round(totalArea * 0.16);
  const utilityArea = Math.max(80, totalArea - (livingArea + (bedrooms * bedroomArea) + (bathrooms * bathroomArea) + kitchenArea));

  const rooms = [{ id: 'living', label: 'Living', type: 'living', area: livingArea }];
  for (let i = 1; i <= bedrooms; i += 1) rooms.push({ id: `bed-${i}`, label: `Bed ${i}`, type: 'bedroom', area: bedroomArea });
  rooms.push({ id: 'kitchen', label: 'Kitchen', type: 'kitchen', area: kitchenArea });
  for (let i = 1; i <= bathrooms; i += 1) rooms.push({ id: `bath-${i}`, label: `Bath ${i}`, type: 'bathroom', area: bathroomArea });
  rooms.push({ id: 'utility', label: 'Utility / Flex', type: 'utility', area: utilityArea });
  return rooms;
}

export function createDefaultRoomConfig(room) {
  return {
    roomId: room.id,
    functionMode: (ROOM_FUNCTION_OPTIONS[room.type] || ['General'])[0],
    layoutPreset: (ROOM_LAYOUT_PRESETS[room.type] || ['Balanced'])[0],
    layout: [],
  };
}

export function createPresetLayout(roomType, presetName, furniture = []) {
  const base = {
    living: {
      Conversation: [
        { name: 'Sofa', xPct: 28, yPct: 52, widthPct: 24, heightPct: 12, rotationDeg: 0 },
        { name: 'Coffee Table', xPct: 42, yPct: 52, widthPct: 16, heightPct: 9, rotationDeg: 0 },
      ],
      'TV Focus': [
        { name: 'TV Unit', xPct: 74, yPct: 46, widthPct: 20, heightPct: 10, rotationDeg: 0 },
        { name: 'Sofa', xPct: 34, yPct: 52, widthPct: 26, heightPct: 12, rotationDeg: 0 },
      ],
      'Open Flow': [
        { name: 'Sofa', xPct: 30, yPct: 62, widthPct: 24, heightPct: 12, rotationDeg: 0 },
      ],
    },
    bedroom: {
      'Sleep Focus': [
        { name: 'Bed', xPct: 48, yPct: 48, widthPct: 30, heightPct: 16, rotationDeg: 0 },
        { name: 'Night Stand', xPct: 67, yPct: 48, widthPct: 10, heightPct: 8, rotationDeg: 0 },
      ],
      'Storage Focus': [
        { name: 'Bed', xPct: 38, yPct: 52, widthPct: 28, heightPct: 16, rotationDeg: 0 },
        { name: 'Cupboard', xPct: 76, yPct: 36, widthPct: 18, heightPct: 10, rotationDeg: 0 },
      ],
      'Work + Sleep': [
        { name: 'Bed', xPct: 35, yPct: 56, widthPct: 26, heightPct: 16, rotationDeg: 0 },
        { name: 'Study Desk', xPct: 74, yPct: 60, widthPct: 16, heightPct: 10, rotationDeg: 0 },
      ],
    },
    kitchen: {
      'Cooking Triangle': [
        { name: 'Cabinet', xPct: 30, yPct: 30, widthPct: 26, heightPct: 10, rotationDeg: 0 },
        { name: 'Fridge', xPct: 76, yPct: 34, widthPct: 14, heightPct: 10, rotationDeg: 0 },
      ],
      'Dining Edge': [
        { name: 'Dining Set', xPct: 62, yPct: 62, widthPct: 24, heightPct: 12, rotationDeg: 0 },
      ],
      'Compact Utility': [
        { name: 'Cabinet', xPct: 48, yPct: 36, widthPct: 30, heightPct: 10, rotationDeg: 0 },
      ],
    },
    bathroom: {
      'Daily Utility': [
        { name: 'Vanity', xPct: 36, yPct: 32, widthPct: 20, heightPct: 10, rotationDeg: 0 },
        { name: 'Shower Zone', xPct: 72, yPct: 66, widthPct: 18, heightPct: 12, rotationDeg: 0 },
      ],
      'Spa Layout': [
        { name: 'Vanity', xPct: 32, yPct: 36, widthPct: 18, heightPct: 10, rotationDeg: 0 },
        { name: 'Storage Rack', xPct: 72, yPct: 36, widthPct: 16, heightPct: 10, rotationDeg: 0 },
      ],
    },
    utility: {
      'Office Mode': [
        { name: 'Work Desk', xPct: 36, yPct: 56, widthPct: 22, heightPct: 11, rotationDeg: 0 },
      ],
      'Storage Mode': [
        { name: 'Wardrobe', xPct: 42, yPct: 40, widthPct: 28, heightPct: 12, rotationDeg: 0 },
      ],
      'Gym Mode': [
        { name: 'Gym Bench', xPct: 48, yPct: 56, widthPct: 24, heightPct: 10, rotationDeg: 0 },
      ],
    },
  };

  const template = base[roomType]?.[presetName] || [];
  return template.map((item, idx) => ({
    id: `${roomType}-${Date.now()}-${idx}`,
    name: item.name || furniture[idx % Math.max(1, furniture.length)] || 'Unit',
    xPct: item.xPct,
    yPct: item.yPct,
    widthPct: item.widthPct,
    heightPct: item.heightPct,
    rotationDeg: item.rotationDeg || 0,
  }));
}
