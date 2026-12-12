import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

type Target = {
  id: string;
  phone: string;
  name?: string;
  kind: "audio" | "video";
  incoming?: boolean;
};

export function WhatsAppCallManager({
  outbound,
  onClose,
}: {
  outbound: Target | null;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const { data: incoming = [] } = trpc.waCalls.incoming.useQuery(undefined, {
    refetchInterval: 3000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  const ignored = useRef(new Set<string>());
  useEffect(() => {
    if (outbound) setTarget(outbound);
  }, [outbound?.id]);
  useEffect(() => {
    if (target) return;
    const next = incoming.find(call => !ignored.current.has(call.id));
    if (next) setTarget({ ...next, incoming: true });
  }, [incoming, target]);
  function close() {
    if (target) ignored.current.add(target.id);
    setTarget(null);
    onClose();
  }
  return (
    <Dialog
      open={!!target}
      onOpenChange={open => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="sm:max-w-2xl max-h-[95vh] overflow-y-auto"
        onInteractOutside={event => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {target?.incoming ? "Incoming WhatsApp" : "WhatsApp"} {target?.kind}{" "}
            call
          </DialogTitle>
          <DialogDescription>
            {target?.name || target?.phone} · The customer uses WhatsApp. You
            talk here in Affix.
          </DialogDescription>
        </DialogHeader>
        {target && (
          <WhatsAppCall
            key={target.id}
            target={target}
            onClose={close}
            incomingAvailable={
              !target.incoming || incoming.some(call => call.id === target.id)
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

async function gatherIce(peer: RTCPeerConnection) {
  if (peer.iceGatheringState === "complete") return;
  await new Promise<void>((resolve, reject) => {
    const done = () => {
      if (peer.iceGatheringState === "complete") {
        clearTimeout(timeout);
        peer.removeEventListener("icegatheringstatechange", done);
        resolve();
      }
    };
    const timeout = setTimeout(() => {
      peer.removeEventListener("icegatheringstatechange", done);
      reject(
        new Error(
          "Could not prepare a network connection. Check your network and try again."
        )
      );
    }, 12000);
    peer.addEventListener("icegatheringstatechange", done);
    done();
  });
}

function WhatsAppCall({
  target,
  onClose,
  incomingAvailable,
}: {
  target: Target;
  onClose: () => void;
  incomingAvailable: boolean;
}) {
  const client = trpc.useUtils().client;
  const settings = trpc.waCalls.settings.useQuery(undefined, {
    retry: false,
    staleTime: 10000,
  });
  const webhook = trpc.waCalls.webhookStatus.useQuery(undefined, {
    enabled: settings.data?.webhookReady === true,
    retry: false,
    staleTime: 30000,
  });
  const subscribeWebhook = trpc.waCalls.subscribeWebhook.useMutation({
    onSuccess: () => {
      toast.success("WhatsApp call webhooks connected");
      webhook.refetch();
    },
    onError: e => toast.error(e.message),
  });
  const permissions = trpc.waCalls.permissions.useQuery(
    { phone: target.phone },
    {
      enabled: !target.incoming && settings.data?.enabled === true,
      retry: false,
      refetchInterval: 10000,
    }
  );
  const requestPermission = trpc.waCalls.requestPermission.useMutation({
    onSuccess: () => {
      toast.success("WhatsApp permission request sent");
      permissions.refetch();
    },
    onError: e => toast.error(e.message),
  });
  const sendCallButton = trpc.waCalls.sendCallButton.useMutation({
    onSuccess: () =>
      toast.success(
        "Call invitation submitted to WhatsApp. Check the inbox for delivery."
      ),
    onError: e => toast.error(e.message),
  });
  const enable = trpc.waCalls.enable.useMutation({
    onSuccess: () => settings.refetch(),
    onError: e => toast.error(e.message),
  });
  const deviceId = useRef(crypto.randomUUID());
  const access = { id: target.id, deviceId: deviceId.current };
  const [phase, setPhase] = useState<
    "ready" | "starting" | "ringing" | "connected" | "ended" | "error"
  >("ready");
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [status, setStatus] = useState(
    target.incoming ? "Incoming call" : "Ready to call"
  );
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [needsPlay, setNeedsPlay] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false);
  const starting = useRef(false);
  const owned = useRef(false);
  const accepted = useRef(false);
  const mounted = useRef(true);
  const dismissed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready =
    settings.data?.enabled &&
    settings.data.webhookReady &&
    webhook.data?.subscribed &&
    !settings.data.sipEnabled &&
    (target.kind === "audio" || settings.data.videoEnabled);

  useEffect(() => {
    if (phase !== "connected") return;
    const started = connectedAt ?? Date.now();
    if (connectedAt === null) setConnectedAt(started);
    const tick = () => setDuration(Math.floor((Date.now() - started) / 1000));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [phase, connectedAt]);
  useEffect(() => {
    if (
      target.incoming &&
      !incomingAvailable &&
      phase === "ready" &&
      !starting.current
    ) {
      dismissed.current = true;
      stopped.current = true;
      setPhase("ended");
      setStatus("Call ended or answered elsewhere");
    }
  }, [incomingAvailable, phase, target.incoming]);

  function cleanup() {
    stopped.current = true;
    clearTimeout(timer.current);
    clearTimeout(timeout.current);
    pc.current?.close();
    pc.current = null;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    if (localVideo.current) localVideo.current.srcObject = null;
  }
  async function terminate() {
    if (dismissed.current || (!owned.current && !target.incoming)) return;
    await client.waCalls.end.mutate(access);
    owned.current = false;
  }
  function fail(reason: unknown) {
    if (stopped.current) return;
    cleanup();
    void terminate().catch(() => {});
    if (mounted.current) {
      setPhase("error");
      setStatus("Call could not connect");
      setError(
        reason instanceof DOMException && reason.name === "NotAllowedError"
          ? "Allow microphone/camera access in your browser and try again."
          : reason instanceof Error
            ? reason.message
            : "WhatsApp call failed."
      );
    }
  }
  useEffect(
    () => () => {
      mounted.current = false;
      cleanup();
      void terminate().catch(() => {});
    },
    []
  );

  async function start() {
    if (starting.current) return;
    starting.current = true;
    stopped.current = false;
    setPhase("starting");
    setStatus("Preparing microphone…");
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("Use a supported browser over HTTPS to call.");
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video:
          target.kind === "video"
            ? { width: { ideal: 640 }, height: { ideal: 480 } }
            : false,
      });
      if (stopped.current) {
        media.getTracks().forEach(t => t.stop());
        return;
      }
      stream.current = media;
      if (localVideo.current) localVideo.current.srcObject = media;
      const peer = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        bundlePolicy: "max-bundle",
      });
      pc.current = peer;
      media.getTracks().forEach(track => peer.addTrack(track, media));
      peer.ontrack = event => {
        if (remoteVideo.current) {
          remoteVideo.current.srcObject =
            event.streams[0] || new MediaStream([event.track]);
          void remoteVideo.current.play().catch(() => setNeedsPlay(true));
        }
      };
      peer.onconnectionstatechange = () => {
        if (stopped.current) return;
        if (peer.connectionState === "connected" && accepted.current) {
          setPhase("connected");
          setStatus("Connected on WhatsApp");
          clearTimeout(timeout.current);
        }
        if (peer.connectionState === "failed")
          fail(
            new Error("WhatsApp media connection failed. Try another network.")
          );
        if (peer.connectionState === "disconnected")
          setStatus("Connection interrupted…");
      };
      if (target.incoming) {
        const call = await client.waCalls.claim.mutate(access);
        owned.current = true;
        if (stopped.current) {
          void terminate();
          return;
        }
        await peer.setRemoteDescription({ type: "offer", sdp: call.sdp });
        await peer.setLocalDescription(await peer.createAnswer());
        await gatherIce(peer);
        if (stopped.current) return;
        await client.waCalls.accept.mutate({
          ...access,
          sdp: peer.localDescription!.sdp,
        });
        accepted.current = true;
      } else {
        await peer.setLocalDescription(await peer.createOffer());
        await gatherIce(peer);
        if (stopped.current) return;
        await client.waCalls.start.mutate({
          ...access,
          phone: target.phone,
          kind: target.kind,
          sdp: peer.localDescription!.sdp,
        });
        owned.current = true;
      }
      if (stopped.current) {
        void terminate().catch(() => {});
        return;
      }
      setPhase("ringing");
      setStatus(
        target.incoming ? "Connecting to WhatsApp…" : "Calling on WhatsApp…"
      );
      timeout.current = setTimeout(
        () =>
          fail(new Error("The call was not answered or could not connect.")),
        90000
      );
      const poll = async () => {
        if (stopped.current) return;
        try {
          const state = await client.waCalls.poll.query(access);
          if (stopped.current) return;
          if (state.ended) {
            owned.current = false;
            cleanup();
            setPhase("ended");
            setStatus(
              state.status === "rejected"
                ? "Call declined"
                : state.status === "failed"
                  ? "Call failed or unavailable"
                  : "Call ended"
            );
            if (state.error) setError(state.error);
            return;
          }
          if (
            state.sdp &&
            state.sdpType === "answer" &&
            !peer.remoteDescription
          )
            await peer.setRemoteDescription({ type: "answer", sdp: state.sdp });
          accepted.current = state.status === "accepted";
          if (accepted.current && peer.connectionState === "connected") {
            setPhase("connected");
            setStatus("Connected on WhatsApp");
            clearTimeout(timeout.current);
          } else if (state.status === "ringing")
            setStatus("Ringing on WhatsApp…");
          if (!stopped.current) timer.current = setTimeout(poll, 1500);
        } catch (reason) {
          fail(reason);
        }
      };
      void poll();
    } catch (reason) {
      fail(reason);
    }
  }
  async function end() {
    cleanup();
    setPhase("ended");
    setStatus("Call ended");
    try {
      await terminate();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not end the WhatsApp call. Try again."
      );
    }
  }
  const active = ["starting", "ringing", "connected"].includes(phase);
  return (
    <div
      className="space-y-4"
      data-testid="whatsapp-call"
      data-call-phase={phase}
    >
      <div className="relative overflow-hidden rounded-xl bg-slate-950 aspect-video">
        <video
          ref={remoteVideo}
          autoPlay
          playsInline
          aria-label="WhatsApp participant"
          className={`w-full h-full object-contain ${target.kind === "audio" ? "invisible" : ""}`}
        />
        {target.kind === "audio" && (
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <Phone className="h-14 w-14" />
          </div>
        )}
        {target.kind === "video" && (
          <video
            ref={localVideo}
            autoPlay
            playsInline
            muted
            aria-label="Your camera preview"
            className="absolute bottom-3 right-3 w-1/4 rounded-lg"
          />
        )}
      </div>
      <p role="status" className="text-center font-medium">
        {status}
      </p>
      {connectedAt !== null && (
        <p
          className="text-center text-sm tabular-nums"
          aria-label="Call duration"
        >
          {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, "0")}
        </p>
      )}
      {(error || settings.data?.error) && (
        <p role="alert" className="text-sm text-red-600">
          {error || settings.data?.error}
        </p>
      )}
      {phase === "ready" && (
        <>
          {settings.isLoading && (
            <p className="text-sm">Checking WhatsApp calling setup…</p>
          )}
          {settings.data && !settings.data.webhookReady && (
            <p className="text-sm text-amber-700">
              Add the Meta App Secret in API Settings and subscribe the Meta
              webhook to “calls” before using WhatsApp calls.
            </p>
          )}
          {webhook.isFetching && (
            <p className="text-sm">Checking incoming-call connection…</p>
          )}
          {webhook.data && !webhook.data.subscribed && (
            <div className="space-y-2">
              <p className="text-sm text-amber-700">
                {webhook.data.error ||
                  "Connect Meta call events so incoming calls and call answers reach Affix."}
              </p>
              <Button
                variant="outline"
                disabled={
                  subscribeWebhook.isPending || !webhook.data.callbackMatches
                }
                onClick={() => subscribeWebhook.mutate()}
              >
                Connect incoming WhatsApp calls
              </Button>
            </div>
          )}
          {settings.data?.sipEnabled && (
            <p className="text-sm text-amber-700">
              This number routes calls to a SIP service. It must use WebRTC to
              answer in Affix.
            </p>
          )}
          {settings.data?.webhookReady && !settings.data.enabled && (
            <Button
              disabled={enable.isPending}
              onClick={() => enable.mutate({ kind: "audio" })}
            >
              Enable WhatsApp audio calling
            </Button>
          )}
          {settings.data?.enabled &&
            target.kind === "video" &&
            !settings.data.videoEnabled && (
              <>
                <p className="text-sm text-amber-700">
                  Video calling is not enabled by Meta for this number.
                  Availability depends on your WhatsApp account.
                </p>
                <Button
                  variant="outline"
                  disabled={enable.isPending || !settings.data.webhookReady}
                  onClick={() => enable.mutate({ kind: "video" })}
                >
                  Check / enable WhatsApp video
                </Button>
              </>
            )}
          {!target.incoming && ready && !permissions.data?.canCall && (
            <>
              <p className="text-sm">
                WhatsApp requires the customer’s permission before Affix can
                call them.
              </p>
              {permissions.error && (
                <p className="text-sm text-red-600">
                  {permissions.error.message}
                </p>
              )}
              <Button
                variant="outline"
                disabled={
                  requestPermission.isPending || !permissions.data?.canRequest
                }
                onClick={() =>
                  requestPermission.mutate({ phone: target.phone })
                }
              >
                Request call permission on WhatsApp
              </Button>
              <Button variant="ghost" onClick={() => permissions.refetch()}>
                Refresh permission
              </Button>
            </>
          )}
          <div className="flex gap-3 justify-center">
            <Button
              disabled={
                !ready || (!target.incoming && !permissions.data?.canCall)
              }
              onClick={start}
            >
              {target.incoming ? "Answer" : `Start ${target.kind} call`}
            </Button>
            {target.incoming && (
              <Button variant="destructive" onClick={end}>
                Decline
              </Button>
            )}
          </div>
        </>
      )}
      {!target.incoming && !active && ready && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            If the customer cannot see the phone icon, send a WhatsApp call
            button. Meta's account eligibility and billing requirements still
            apply.
          </p>
          <Button
            variant="outline"
            disabled={sendCallButton.isPending}
            onClick={() => sendCallButton.mutate({ phone: target.phone })}
          >
            Send WhatsApp call button
          </Button>
          {settings.data?.callIconVisible === false && (
            <p className="text-sm text-amber-700">
              The WhatsApp phone icon is hidden for this number.
            </p>
          )}
          {settings.data?.callHoursRestricted && (
            <p className="text-sm text-amber-700">
              This number has restricted calling hours configured in Meta.
            </p>
          )}
        </div>
      )}
      {needsPlay && (
        <Button
          variant="outline"
          onClick={() =>
            remoteVideo.current?.play().then(() => setNeedsPlay(false))
          }
        >
          Enable call sound
        </Button>
      )}
      {active && (
        <div className="flex justify-center gap-3">
          <Button
            variant="outline"
            aria-label={muted ? "Unmute microphone" : "Mute microphone"}
            onClick={() => {
              stream.current?.getAudioTracks().forEach(t => {
                t.enabled = muted;
              });
              setMuted(!muted);
            }}
          >
            {muted ? <MicOff /> : <Mic />}
          </Button>
          {target.kind === "video" && (
            <Button
              variant="outline"
              aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
              onClick={() => {
                stream.current?.getVideoTracks().forEach(t => {
                  t.enabled = cameraOff;
                });
                setCameraOff(!cameraOff);
              }}
            >
              {cameraOff ? <VideoOff /> : <Video />}
            </Button>
          )}
          <Button variant="destructive" onClick={end}>
            <PhoneOff className="mr-2" />
            End call
          </Button>
        </div>
      )}
      {(phase === "ended" || phase === "error") && (
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      )}
      {settings.data && (
        <Button
          size="sm"
          variant="ghost"
          disabled={settings.isFetching}
          onClick={() => {
            settings.refetch();
            webhook.refetch();
          }}
        >
          Refresh calling setup
        </Button>
      )}
    </div>
  );
}
