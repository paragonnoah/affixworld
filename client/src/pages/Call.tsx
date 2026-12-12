import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { AffixCall } from "@/components/AffixCall";
import { trpc } from "@/lib/trpc";

export default function Call() {
  const { roomId = "" } = useParams<{ roomId: string }>();
  const [token] = useState(() => window.location.hash.slice(1));
  const [info, setInfo] = useState<{ kind: "audio" | "video"; ended: boolean } | null>(null);
  const [error, setError] = useState("");
  const client = trpc.useUtils().client;
  useEffect(() => {
    let cancelled = false;
    if (!/^[a-f0-9]{48}$/.test(roomId) || !/^[a-f0-9]{64}$/.test(token)) {
      setError("This invitation is incomplete. Please ask Affix for a new call link."); return;
    }
    client.calls.info.mutate({ roomId, token }).then(result => { if (!cancelled) setInfo(result); }).catch(reason => { if (!cancelled) setError(reason.message); });
    return () => { cancelled = true; };
  }, [roomId, token, client]);
  return <main className="min-h-screen bg-background p-4 flex items-center justify-center">
    <section className="w-full max-w-2xl border border-border rounded-2xl p-5 sm:p-8 space-y-5 shadow-sm">
      <a href="/" className="font-bold tracking-wide text-primary">AFFIX STAY & RIDE</a>
      <h1 className="text-2xl font-bold">{info?.kind === "video" ? "Video" : "Audio"} call with Affix</h1>
      {error ? <p role="alert" className="text-red-600">{error}</p> : !info ? <p role="status">Checking your invitation…</p>
        : info.ended ? <p>This call has ended. Please ask Affix for a new invitation.</p>
        : <AffixCall roomId={roomId} token={token} kind={info.kind} />}
    </section>
  </main>;
}
