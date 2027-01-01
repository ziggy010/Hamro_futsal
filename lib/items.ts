/**
 * What the venue sells, with the price of one piece. To change a price, edit it
 * here: bills already started keep the price they were given.
 * Never reuse an id for a different item.
 */
export const ITEMS = [
  { id: "shikhar-ice", name: "Shikhar Ice", price: 20 },
  { id: "red-lite", name: "Red/Lite", price: 25 },
  { id: "water", name: "Water", price: 20 },
] as const;
