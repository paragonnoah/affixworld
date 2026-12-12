import { describe, expect, it } from "vitest";
import { containsContactInfo } from "./lib/contentFilter";

describe("containsContactInfo — catches attempts to share contact details", () => {
  it.each([
    "07 96 49 39 36",
    "0796493936",
    "0796-493-936",
    "0.7.9.6.4.9.3.9.3.6",
    "0 7 9 6 4 9 3 9 3 6",
    "call me on 0796 493 936 please",
    "+254 796 493 936",
    "254-796-493-936",
    "reach me on 0(796)493(936)",
    "0_7_9_6_4_9_3_9_3_6",
    "seven nine six four nine three nine three six zero",
    "test at example dot com",
    "test[at]example[dot]com",
    "testATexample DOT com",
    "email me test@example.com",
    "find me on whatsapp",
    "check wa.me/1234",
    "im on telegram",
    "check out www.example.com",
  ])("blocks %s", text => expect(containsContactInfo(text)).toBe(true));
});

describe("containsContactInfo — leaves ordinary booking-chat text alone", () => {
  it.each([
    "Hello there",
    "zero seven nine six",
    "add me on ig",
    "KSh 1,000,000 total for the stay",
    "Room 12 - 34 has 2 beds",
    "See you at 16:36",
    "date is 20/09/2026",
    "I have 2 cats 3 dogs 4 birds 5 fish 6 hamsters 7 turtles",
    "Ill arrive at 6, room 402, see you at 7",
    "The total is 2500000 shillings",
    "Price is 1 200 000 for the month",
    "My flight number is BA2490 arriving at 6",
    null,
    undefined,
    "",
  ])("allows %s", text => expect(containsContactInfo(text)).toBe(false));
});
