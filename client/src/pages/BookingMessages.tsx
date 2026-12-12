import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import PremiumHeader from "@/components/PremiumHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  ChevronLeft,
  Send,
  Lock,
  ShieldCheck,
  MessageCircle,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

function formatTime(ts: Date | string) {
  try {
    return new Date(ts).toLocaleString("en-KE", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return "";
  }
}

export default function BookingMessages() {
  const [, params] = useRoute("/bookings/:id/messages");
  const bookingId = params?.id ? parseInt(params.id) : null;
  const [, setLocation] = useLocation();
  const [body, setBody] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: me } = trpc.auth.me.useQuery();
  const utils = trpc.useUtils();

  const {
    data: msgs = [],
    isLoading,
    error,
  } = trpc.messages.getConversation.useQuery(
    { bookingId: bookingId! },
    { enabled: !!bookingId, refetchInterval: 10000 }
  );

  const sendMutation = trpc.messages.send.useMutation({
    onSuccess: () => {
      setBody("");
      utils.messages.getConversation.invalidate({ bookingId: bookingId! });
    },
    onError: e => toast.error(e.message),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  const handleSend = () => {
    if (!body.trim() || !bookingId) return;
    sendMutation.mutate({ bookingId, body: body.trim() });
  };

  const isBlocked = error?.message?.includes("at least a partial payment");

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PremiumHeader />

      {/* Breadcrumb */}
      <div className="border-b bg-background">
        <div className="container flex items-center justify-between h-12">
          <button
            onClick={() => setLocation("/dashboard")}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </button>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="w-3.5 h-3.5 text-green-600" />
            <span>Secure Booking Chat</span>
          </div>
        </div>
      </div>

      <div className="container py-6 flex-1 flex flex-col max-w-2xl">
        {/* Safety notice */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-amber-800">
            <strong>Stay safe on Affix.</strong> Never share bank details,
            personal phone numbers, or arrange payments outside this platform.
            Affix cannot protect transactions made externally.
          </p>
        </div>

        <Card className="flex-1 flex flex-col p-0 overflow-hidden">
          <div className="px-4 py-3 border-b bg-muted/30">
            <p className="text-sm font-semibold flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-accent" />
              Booking #{bookingId} — Messages
            </p>
            {isBlocked && (
              <p className="text-xs text-muted-foreground">
                Messages unlock once at least a partial payment has been made.
              </p>
            )}
          </div>

          {/* Message list */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[400px] max-h-[60vh]">
            {isLoading && (
              <div className="flex items-center justify-center py-12 text-muted-foreground text-sm">
                Loading messages…
              </div>
            )}
            {isBlocked && (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
                <Lock className="w-10 h-10 text-muted-foreground/40" />
                <p className="text-muted-foreground text-sm">
                  Messaging unlocks once at least a partial payment has been
                  made.
                </p>
              </div>
            )}
            {!isLoading && !isBlocked && (msgs as any[]).length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
                <MessageCircle className="w-10 h-10 text-muted-foreground/30" />
                <p className="text-muted-foreground text-sm">
                  No messages yet. Send the first message.
                </p>
              </div>
            )}
            {(msgs as any[]).map((msg: any) => {
              const isMine = msg.senderId === me?.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${isMine ? "bg-accent text-white rounded-br-sm" : "bg-muted text-foreground rounded-bl-sm"}`}
                  >
                    {!isMine && (
                      <p className="text-[10px] font-semibold mb-1 opacity-70 uppercase tracking-wide">
                        {msg.senderName ??
                          (msg.senderRole === "host" ? "Host" : "Guest")}
                      </p>
                    )}
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {msg.body}
                    </p>
                    <p
                      className={`text-[10px] mt-1 ${isMine ? "text-white/60" : "text-muted-foreground"} text-right`}
                    >
                      {formatTime(msg.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          {!isBlocked && (
            <div className="border-t p-4 flex gap-2 items-end">
              <Textarea
                placeholder="Type a message… (never share external payment details)"
                value={body}
                onChange={e => setBody(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                className="flex-1 min-h-[60px] max-h-[160px] resize-none text-sm"
              />
              <Button
                onClick={handleSend}
                disabled={!body.trim() || sendMutation.isPending}
                className="bg-accent text-white hover:bg-accent/90 h-10 px-4 flex-shrink-0"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
          )}
        </Card>

        <p className="text-[11px] text-center text-muted-foreground mt-4">
          🔒 This conversation is monitored for safety. Never pay outside Affix.
        </p>
      </div>
    </div>
  );
}
