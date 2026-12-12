# Affix inbox and WhatsApp calling verification

Updated 2026-09-19 (Africa/Nairobi). Production: https://affix-stay-ride.com/admin
Test contact authorized by the owner: Nica$hio Waraga. Only labeled test messages were forwarded/deleted.

## Implementation

- `client/src/pages/AdminPanel.tsx`: four-action message menu, pointer placement, touch long-press, selection, clipboard, server forwarding and persistent per-admin deletion.
- `client/src/components/WhatsAppCall.tsx`: integrated Meta/WebRTC call UI, permission/setup checks, incoming answer/decline, outgoing connect, media controls, duration and cleanup.
- `server/lib/whatsappCalls.ts`: admin-only Meta API operations, signed incoming webhooks, durable call IDs/ownership, duplicate and terminal-event protection.
- `server/whatsappCalls.test.ts`: provider errors, authorization, webhook signatures and call state regression tests.
- Earlier changes in `server/routers.ts`, `server/db.ts`, `server/lib/broadcast.ts`, `server/lib/webhooks.ts`, `server/_core/index.ts`, and `client/src/main.tsx` supply forwarding, delivery tracking, per-admin hiding, startup schema and call polling.

## Database and API

Startup creates `inboxMessageHidden` and `whatsappCalls`; adds `inboxMessages.deliveryError` if absent. Per-admin deletion retains the shared original and hides it from that admin's reads. Forwarding accepts message IDs and destination phones; server fetches originals and preserves supported media IDs. `waCalls` contains settings, subscription, permission, incoming, start, claim, accept, poll and end operations. Secrets stay server-side.

## Configuration

Existing app settings: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `FB_APP_SECRET` (or existing `META_APP_SECRET`), `FB_VERIFY_TOKEN`. `APP_URL` must match the public callback origin. Subscribe Meta `whatsapp_business_account` to `calls` and `messages` at `/api/webhooks/facebook`; enable calling and use WebRTC rather than SIP for the Affix browser interface. Outbound calls require customer permission and Meta account/number eligibility.

## Live evidence

Final release `index-x2oZXViD.js` loaded in the production admin browser after deployment. Earlier releases `index-CdbSAkdN.js` and `index-CHkLOowV.js` each received live checks before subsequent fixes.

- Right-click test bubble: exactly Select, Forward, Copy, Delete; menu stayed inside desktop and 375px mobile viewports.
- Escape and outside pointer click closed the menu; ordinary right-click on page background remained untouched.
- Touch long-press opened the same menu.
- Copy: system clipboard matched full test message.
- Select: correct bubble visibly selected; additional selection showed two selected; exiting removed all selected highlights and state.
- Forward: selected authorized test contact in actual modal; server created message 1245; Meta later confirmed delivered.
- Delete: original labeled test message 1241 disappeared immediately and remained absent from a fresh inbox API read and full reload.
- Meta call permission request was read; current permission is permanent and `canCall=true`.
- Meta audio enabled; signed call webhook subscription previously verified active with matching callback.
- Actual outgoing call passed microphone setup and reached Meta; Meta rejected it with code 131044, “Business eligibility payment issue for calling.” UI showed failure, never connected. Inbound calling remains unverified: the user confirmed Nica has no call option in normal WhatsApp. No inbound event arrived during testing. The account reports audio enabled, but this does not prove customer-side availability.

## Checks and limitations

`pnpm test`: 48 tests passed (final run). `pnpm build`: passed. Prettier run on the call component/service/test files. `pnpm check`: fails on pre-existing errors in AdminPanel, CollectionDetail, OrderTracking, Stays, db and routers; no new call/menu errors reported.

Meta rejected enabling video with code 100: “Video calling feature is not available for this application.” Video cannot be claimed working until Meta enables it.

The connected messaging APIs do not provide customer-copy recall. Delete is per-admin only; the delete-for-everyone endpoint refuses the operation without deleting shared records. This does not satisfy removal from customers' WhatsApp apps.

Standalone Affix browser-room tests from earlier work are not evidence of WhatsApp calling. Every production deployment receives a live bundle/route smoke check; functional checks are recorded separately and must not be inferred from a build or API acceptance.

## Follow-up: calling before billing correction

Release `index-BHjSm_t1.js` deployed and loaded live. 54 tests passed across six files; production build passed; type checking still has the unrelated baseline errors.

- Re-applied audio enabled/default call icon settings through Meta successfully.
- Read-back confirms call icon visible, calling hours unrestricted, WebRTC active, and call webhook subscription correct.
- Added official `voice_call` interactive invitation endpoint and admin UI button; provider failure is never reported as successful delivery.
- Live UI sent invitation 1246 only to the authorized test contact. Meta confirmed **delivered**. Customer was asked to tap the in-message call button; actual incoming connection still pending.
- Fixed combined call/message webhook handling and retention of top-level provider failure details, with regression tests.
- Removed verification-token disclosure from the public webhook page and mismatch logs.
- Retried outgoing audio through the deployed UI after refreshing call settings: Meta again rejected with error 131044, business eligibility payment issue for calling. Closed the failed call and left the admin inbox ready for incoming calls.
- Live unsigned call-webhook request returned 403 as expected. No incoming call event observed during this follow-up.
