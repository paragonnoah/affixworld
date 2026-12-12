import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Eye, EyeOff, KeyRound, AlertCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function ResetPassword() {
  const [, setLocation] = useLocation();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const mutation = trpc.auth.resetPassword.useMutation({
    onSuccess: () => {
      toast.success("Password reset! You can now sign in.");
      setLocation("/login");
    },
    onError: (err) => toast.error(err.message ?? "Failed to reset password"),
  });

  if (!token) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="p-8 max-w-md w-full text-center">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h2 className="text-xl font-bold mb-2">Invalid Reset Link</h2>
          <p className="text-muted-foreground text-sm mb-4">This link is missing a reset token. Please request a new one.</p>
          <a href="/forgot-password" className="text-accent font-semibold hover:underline text-sm">Request new link</a>
        </Card>
      </div>
    );
  }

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
          <div className="flex items-center gap-3 mb-1">
            <div className="w-9 h-9 bg-accent/10 rounded-lg flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-accent" />
            </div>
            <h1 className="text-2xl font-bold">Set New Password</h1>
          </div>
          <p className="text-sm text-muted-foreground mb-6 pl-12">
            Choose a strong password for your account.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (password.length < 6) { toast.error("Password must be at least 6 characters"); return; }
              if (password !== confirm) { toast.error("Passwords do not match"); return; }
              mutation.mutate({ token, password });
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="password">New Password</Label>
              <div className="relative mt-1">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <Label htmlFor="confirm">Confirm New Password</Label>
              <Input
                id="confirm"
                type="password"
                placeholder="Repeat your password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                className="mt-1"
              />
            </div>

            <Button
              type="submit"
              className="w-full bg-accent hover:bg-accent/90 text-white"
              size="lg"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Resetting…" : "Reset Password"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Link not working?{" "}
            <a href="/forgot-password" className="text-accent font-semibold hover:underline">Request a new one</a>
          </p>
        </Card>
      </div>
    </div>
  );
}
