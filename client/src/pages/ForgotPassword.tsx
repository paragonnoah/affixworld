import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Mail, ArrowLeft, CheckCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const mutation = trpc.auth.forgotPassword.useMutation({
    onSuccess: () => setSent(true),
    onError: (err) => toast.error(err.message ?? "Failed to send reset email"),
  });

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <a href="/"><AffixLogoMark height={52} /></a>
          <p className="text-sm mt-2 tracking-widest uppercase font-semibold" style={{ color: "#E8460A" }}>
            Stay · Ride · Wear
          </p>
        </div>

        <Card className="p-8 shadow-lg border">
          {sent ? (
            <div className="text-center">
              <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-7 h-7 text-green-600" />
              </div>
              <h1 className="text-2xl font-bold mb-2">Check your email</h1>
              <p className="text-muted-foreground text-sm mb-6">
                If an account exists for <strong>{email}</strong>, we've sent a password reset link. Check your inbox and spam folder.
              </p>
              <p className="text-xs text-muted-foreground mb-6">The link expires in 1 hour.</p>
              <a href="/login" className="text-accent font-semibold hover:underline text-sm flex items-center justify-center gap-1">
                <ArrowLeft className="w-4 h-4" /> Back to Sign In
              </a>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-1">
                <div className="w-9 h-9 bg-accent/10 rounded-lg flex items-center justify-center">
                  <Mail className="w-5 h-5 text-accent" />
                </div>
                <h1 className="text-2xl font-bold">Forgot Password</h1>
              </div>
              <p className="text-sm text-muted-foreground mb-6 pl-12">
                Enter your email and we'll send you a reset link.
              </p>

              <form
                onSubmit={(e) => { e.preventDefault(); if (!email) { toast.error("Enter your email"); return; } mutation.mutate({ email }); }}
                className="space-y-4"
              >
                <div>
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1"
                    autoComplete="email"
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full bg-accent hover:bg-accent/90 text-white"
                  size="lg"
                  disabled={mutation.isPending}
                >
                  {mutation.isPending ? "Sending…" : "Send Reset Link"}
                </Button>
              </form>

              <p className="text-center text-sm text-muted-foreground mt-6">
                Remember it?{" "}
                <a href="/login" className="text-accent font-semibold hover:underline">Sign in</a>
              </p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
