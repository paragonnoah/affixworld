export const FREE_SHIPPING_THRESHOLD = 21000;

export const SHIPPING_ZONES = [
  { id: "pickup", label: "In Store Pick Up", cost: 0, type: "pickup" as const },
  {
    id: "diaspora",
    label: "Diaspora (Kitengela Via Rembo)",
    cost: 200,
    type: "delivery" as const,
  },
  {
    id: "nairobi-cbd",
    label: "Nairobi CBD",
    cost: 200,
    type: "delivery" as const,
  },
  {
    id: "zone1",
    label:
      "Zone 1 – Upper-Hill, Statehouse, Rhapta Rd, Parklands, Pangani, City Stadium",
    cost: 300,
    type: "delivery" as const,
  },
  {
    id: "zone2",
    label:
      "Zone 2 – N/West, Madaraka, South B/C, Mbagathi, Kilimani, Riara Rd, Jamhuri, Yaya, Prestige, Kileleshwa, Westlands",
    cost: 400,
    type: "delivery" as const,
  },
  {
    id: "central",
    label: "The Central Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "coastal",
    label: "The Coastal Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "eastern",
    label: "The Eastern Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "north-east",
    label: "The North Eastern Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "nyanza",
    label: "The Nyanza Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "rift-valley",
    label: "The Rift Valley Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "western",
    label: "The Western Region",
    cost: 450,
    type: "delivery" as const,
  },
  {
    id: "zone3",
    label:
      "Zone 3 – Kikuyu, Kinoo, Muthiga, Kahawa Sukari, Kahawa West, KU, Nyayo Estate, Kayole, Nasra Garden, JKIA, Kerarapon-Karen",
    cost: 500,
    type: "delivery" as const,
  },
  {
    id: "zone4",
    label: "Zone 4 – Kiambu Town, Ruiru, Kimbo, Utawala",
    cost: 700,
    type: "delivery" as const,
  },
  {
    id: "couriers",
    label: "To Door Couriers (G4s And Fargo Couriers)",
    cost: 1000,
    type: "delivery" as const,
  },
  {
    id: "zone5",
    label: "Zone 5 – Ngong Town, Rongai",
    cost: 1000,
    type: "delivery" as const,
  },
  {
    id: "zone6",
    label: "Zone 6 – Thika Town, Juja",
    cost: 1000,
    type: "delivery" as const,
  },
];

/** Free shipping for delivery zones once subtotal reaches the threshold; pickup is already free. */
export function resolveShippingCost(
  zoneId: string,
  subtotal: number
): { cost: number; waived: number; freeShippingApplied: boolean } {
  const zone = SHIPPING_ZONES.find(z => z.id === zoneId) ?? SHIPPING_ZONES[0];
  const freeShippingApplied =
    zone.type === "delivery" && subtotal >= FREE_SHIPPING_THRESHOLD;
  return {
    cost: freeShippingApplied ? 0 : zone.cost,
    waived: freeShippingApplied ? zone.cost : 0,
    freeShippingApplied,
  };
}
