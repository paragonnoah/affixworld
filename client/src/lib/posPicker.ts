// Lets the admin offline-sales POS hand off to the real storefront (Royale Wear, Stays, Rides)
// to pick an existing item/listing there — browse normally, then use "Add Item"/"Add Listing"
// instead of the normal Add to Cart/Buy Now/Request to Book — then return to the POS form with
// that pick added and the rest of the in-progress draft intact.
const ACTIVE_KEY = "affix_pos_picking_active";
const PICKED_ITEM_KEY = "affix_pos_picked_item";
const PICKED_LISTING_KEY = "affix_pos_picked_listing";
const DRAFT_KEY = "affix_pos_draft";

export type PosPickedItem = {
  productId: number;
  name: string;
  quantity: number;
  size?: string;
  color?: string;
  price: number;
};

export type PosPickedListing = {
  type: "stay" | "ride";
  listingId: number;
};

export function startPosPicking(draft?: unknown) {
  try {
    if (draft !== undefined)
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    sessionStorage.setItem(ACTIVE_KEY, "1");
  } catch {}
}

export function isPosPickingActive(): boolean {
  try {
    return sessionStorage.getItem(ACTIVE_KEY) === "1";
  } catch {
    return false;
  }
}

export function submitPosPickedItem(item: PosPickedItem) {
  try {
    sessionStorage.setItem(PICKED_ITEM_KEY, JSON.stringify(item));
    sessionStorage.removeItem(ACTIVE_KEY);
  } catch {}
}

export function submitPosPickedListing(listing: PosPickedListing) {
  try {
    sessionStorage.setItem(PICKED_LISTING_KEY, JSON.stringify(listing));
    sessionStorage.removeItem(ACTIVE_KEY);
  } catch {}
}

/** Call once on the POS form's mount — returns the saved draft (if any) plus whatever was picked, then clears everything. */
export function consumePosPickingResult<T>(): {
  draft: T | null;
  item: PosPickedItem | null;
  listing: PosPickedListing | null;
} {
  let draft: T | null = null;
  let item: PosPickedItem | null = null;
  let listing: PosPickedListing | null = null;
  try {
    const rawDraft = sessionStorage.getItem(DRAFT_KEY);
    if (rawDraft) draft = JSON.parse(rawDraft);
    const rawItem = sessionStorage.getItem(PICKED_ITEM_KEY);
    if (rawItem) item = JSON.parse(rawItem);
    const rawListing = sessionStorage.getItem(PICKED_LISTING_KEY);
    if (rawListing) listing = JSON.parse(rawListing);
    sessionStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem(PICKED_ITEM_KEY);
    sessionStorage.removeItem(PICKED_LISTING_KEY);
    sessionStorage.removeItem(ACTIVE_KEY);
  } catch {}
  return { draft, item, listing };
}
