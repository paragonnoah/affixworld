export type ManualBookingDraftItem = {
  description: string;
  startAt: string;
  endAt: string;
  quantity: string;
  unitPrice: string;
  notes: string;
};

export type ManualBookingDraft = {
  client: { name: string; email: string; phone: string };
  cc: string;
  reference: string;
  notes: string;
  items: ManualBookingDraftItem[];
};

export const MANUAL_BOOKING_DRAFT_KEY = "affix-admin-manual-booking-draft-v1";

export function hasManualBookingDraftContent(draft: ManualBookingDraft) {
  return Boolean(
    draft.client.name.trim() ||
      draft.client.email.trim() ||
      draft.client.phone.trim() ||
      draft.cc.trim() ||
      draft.reference.trim() ||
      draft.notes.trim() ||
      draft.items.some(
        item =>
          item.description.trim() ||
          item.startAt ||
          item.endAt ||
          item.unitPrice ||
          item.notes.trim() ||
          item.quantity !== "1"
      )
  );
}

export function parseManualBookingDraft(value: string | null) {
  if (!value) return null;
  const draft = JSON.parse(value) as Partial<ManualBookingDraft>;
  if (
    !draft.client ||
    typeof draft.client.name !== "string" ||
    typeof draft.client.email !== "string" ||
    typeof draft.client.phone !== "string" ||
    !Array.isArray(draft.items) ||
    draft.items.length < 1
  ) {
    return null;
  }
  const items = draft.items.filter(
    (item): item is ManualBookingDraftItem =>
      !!item &&
      typeof item.description === "string" &&
      typeof item.startAt === "string" &&
      typeof item.endAt === "string" &&
      typeof item.quantity === "string" &&
      typeof item.unitPrice === "string" &&
      typeof item.notes === "string"
  );
  if (!items.length) return null;
  return {
    client: draft.client,
    cc: typeof draft.cc === "string" ? draft.cc : "",
    reference: typeof draft.reference === "string" ? draft.reference : "",
    notes: typeof draft.notes === "string" ? draft.notes : "",
    items,
  } satisfies ManualBookingDraft;
}
