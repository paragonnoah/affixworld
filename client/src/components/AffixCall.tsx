import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

type Props = { roomId: string; token?: string; kind: "audio" | "video"; onEnd?: () => void };

export function AffixCall({ roomId, token, kind, onEnd }: Props) {
  const client = trpc.useUtils().client;
  const [status, setStatus] = useState("Ready to join");
  const [phase, setPhase] = useState<"ready" | "joining" | "waiting" | "connected" | "ended" | "error">("ready");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(kind === "audio");
  const [needsPlay, setNeedsPlay] = useState(false);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const peerId = useRef(crypto.randomUUID());
  const joined = useRef(false);
  const stopped = useRef(false);
  const joining = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deadline = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useRef(true);
  const access = { roomId, token, peerId: peerId.current };

  function cleanup() {
    stopped.current = true;
    clearTimeout(timer.current); clearTimeout(deadline.current);
    pc.current?.close(); pc.current = null;
    stream.current?.getTracks().forEach(track => track.stop()); stream.current = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
  }
  function endRemote() {
    if (joined.current) { joined.current = false; void client.calls.end.mutate(access).catch(() => {}); }
  }
  function fail(reason: unknown) {
    if (stopped.current) return;
    endRemote(); cleanup();
    if (active.current) {
      setPhase("error");
      const name = reason instanceof DOMException ? reason.name : "";
      setError(name === "NotAllowedError" ? "Allow microphone/camera access in your browser, then try a new call."
        : name === "NotFoundError" ? "No microphone or camera was found. Connect a device and try again."
        : reason instanceof Error ? reason.message : "The call could not connect. Please start a new call.");
      setStatus("Call could not connect");
    }
  }

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; endRemote(); cleanup(); };
  }, [roomId, token]);

  async function join() {
    if (joining.current) return;
    joining.current = true;
    stopped.current = false; setError(""); setPhase("joining"); setStatus("Requesting microphone access…");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error("Calls need a supported browser over HTTPS.");
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: kind === "video" ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } : false });
      if (stopped.current || !active.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      if (localVideo.current) localVideo.current.srcObject = media;
      const connection = await client.calls.join.mutate(access);
      joined.current = true;
      if (stopped.current || !active.current) { endRemote(); cleanup(); return; }
      const peer = new RTCPeerConnection({ iceServers: connection.iceServers });
      pc.current = peer;
      media.getTracks().forEach(track => peer.addTrack(track, media));
      let sendQueue = Promise.resolve();
      const send = (signal: Parameters<typeof client.calls.signal.mutate>[0]["signal"]) => {
        sendQueue = sendQueue.then(async () => { if (!stopped.current) await client.calls.signal.mutate({ ...access, signal }); });
        sendQueue.catch(fail);
        return sendQueue;
      };
      peer.onicecandidate = event => { if (event.candidate) void send({ type: "candidate", candidate: { ...event.candidate.toJSON(), candidate: event.candidate.candidate } }); };
      peer.ontrack = event => {
        const element = remoteVideo.current;
        if (element) {
          element.srcObject = event.streams[0] || new MediaStream([event.track]);
          void element.play().catch(() => setNeedsPlay(true));
        }
      };
      peer.onconnectionstatechange = () => {
        if (stopped.current) return;
        if (peer.connectionState === "connected") {
          clearTimeout(deadline.current); setPhase("connected"); setStatus("Connected");
        } else if (peer.connectionState === "failed") {
          fail(new Error("The network could not connect this call. Try another network or ask Affix support to check call connectivity."));
        } else if (peer.connectionState === "disconnected") setStatus("Connection interrupted — reconnecting…");
      };
      setPhase("waiting"); setStatus(connection.role === "host" ? "Waiting for your contact…" : "Connecting to Affix…");
      deadline.current = setTimeout(() => fail(new Error("No connection was established. Please start a new call and make sure both people join.")), 120_000);
      if (connection.role === "host") {
        const offer = await peer.createOffer(); await peer.setLocalDescription(offer);
        await send({ type: "offer", sdp: offer.sdp! });
      }
      let cursor = 0;
      const pendingCandidates: RTCIceCandidateInit[] = [];
      const poll = async () => {
        if (stopped.current) return;
        try {
          const result = await client.calls.poll.mutate({ ...access, after: cursor });
          if (stopped.current) return;
          if (result.ended) { joined.current = false; cleanup(); setPhase("ended"); setStatus("Call ended"); return; }
          for (const signal of result.signals) {
            if (stopped.current) return;
            if (signal.type === "candidate") pendingCandidates.push(signal.candidate);
            else if (signal.type === "offer" && connection.role === "guest") {
              await peer.setRemoteDescription({ type: "offer", sdp: signal.sdp });
              const answer = await peer.createAnswer(); await peer.setLocalDescription(answer);
              await send({ type: "answer", sdp: answer.sdp! });
            } else if (signal.type === "answer" && connection.role === "host") {
              await peer.setRemoteDescription({ type: "answer", sdp: signal.sdp });
            }
          }
          if (peer.remoteDescription) {
            while (pendingCandidates.length) await peer.addIceCandidate(pendingCandidates.shift()!);
          }
          cursor = result.cursor;
          if (!stopped.current) timer.current = setTimeout(poll, 2000);
        } catch (reason) { fail(reason); }
      }
      void poll();
    } catch (reason) { fail(reason); }
  }

  function hangUp() { endRemote(); cleanup(); setPhase("ended"); setStatus("Call ended"); }
  const inCall = phase === "waiting" || phase === "connected";
  return <div className="space-y-4" data-testid="affix-call" data-call-phase={phase}>
    <div className="relative overflow-hidden rounded-xl bg-slate-950 aspect-video min-h-48">
      <video ref={remoteVideo} autoPlay playsInline className={`w-full h-full object-contain ${kind === "audio" ? "invisible" : ""}`} aria-label="Remote participant" />
      {kind === "audio" && <div className="absolute inset-0 flex items-center justify-center text-white"><Mic className="h-14 w-14" /></div>}
      {kind === "video" && <video ref={localVideo} autoPlay playsInline muted className="absolute bottom-3 right-3 w-1/4 aspect-video rounded-lg bg-slate-800 object-cover" aria-label="Your camera preview" />}
    </div>
    <p role="status" className="text-center text-sm font-medium">{status}</p>
    {error && <p role="alert" className="text-sm text-red-600 text-center">{error}</p>}
    {needsPlay && <Button variant="outline" onClick={() => { remoteVideo.current?.play().then(() => setNeedsPlay(false)).catch(() => setError("Tap again to enable call sound.")); }}>Enable call sound</Button>}
    <div className="flex flex-wrap justify-center gap-3">
      {phase === "ready" && <Button onClick={join}>Join {kind} call</Button>}
      {inCall && <>
        <Button variant="outline" aria-label={muted ? "Unmute microphone" : "Mute microphone"} onClick={() => {
          stream.current?.getAudioTracks().forEach(track => { track.enabled = muted; }); setMuted(!muted);
        }}>{muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</Button>
        {kind === "video" && <Button variant="outline" aria-label={cameraOff ? "Turn camera on" : "Turn camera off"} onClick={() => {
          stream.current?.getVideoTracks().forEach(track => { track.enabled = cameraOff; }); setCameraOff(!cameraOff);
        }}>{cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}</Button>}
      </>}
      {(inCall || phase === "joining") && <Button variant="destructive" onClick={hangUp}><PhoneOff className="h-5 w-5 mr-2" />End call</Button>}
      {(phase === "ended" || phase === "error") && onEnd && <Button variant="outline" onClick={onEnd}>Close</Button>}
    </div>
    <p className="text-xs text-center text-muted-foreground">Calls stay on Affix. Your microphone and camera only start when you join.</p>
  </div>;
}
