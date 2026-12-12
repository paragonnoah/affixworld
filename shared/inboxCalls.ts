/** The private guest token lives in the fragment, so web servers/referrers do not receive it. */
export function createInboxCallInvitation(kind: "audio" | "video", origin: string, roomId: string, token: string) {
  const url = `${new URL(origin).origin}/call/${encodeURIComponent(roomId)}#${encodeURIComponent(token)}`;
  return { url, message: `Affix is inviting you to ${kind === "audio" ? "an audio" : "a video"} call. Join securely on Affix: ${url}` };
}
