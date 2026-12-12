import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function Login() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);

  const utils = trpc.useUtils();

  const loginMutation = trpc.auth.login.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      toast.success("Welcome back!");
      setLocation("/");
    },
    onError: (err) => {
      if (err.data?.code === "PRECONDITION_FAILED") setNeedsPasswordSetup(true);
      toast.error(err.message ?? "Login failed");
    },
  });
  const setupMutation = trpc.auth.requestPasswordSetup.useMutation({
    onSuccess: () => toast.success("Check your email for a secure Set Password link."),
    onError: error => toast.error(error.message),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please fill in all fields");
      return;
    }
    loginMutation.mutate({ email, password });
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <a href="/">
            <AffixLogoMark height={52} />
          </a>
          <p className="text-sm text-muted-foreground mt-2 tracking-widest uppercase font-semibold" style={{ color: "#E8460A" }}>
            Stay · Ride · Wear
          </p>
        </div>

        <Card className="p-8 shadow-lg border">
          <h1 className="text-2xl font-bold mb-1">Sign in</h1>
          <p className="text-sm text-muted-foreground mb-6">
            Enter your email and password to continue
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setNeedsPasswordSetup(false); }}
                autoComplete="email"
                className="mt-1"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <a href="/forgot-password" className="text-xs text-accent hover:underline font-medium">Forgot password?</a>
              </div>
              <div className="relative mt-1">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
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

            <Button
              type="submit"
              className="w-full bg-accent hover:bg-accent/90 text-white mt-2"
              size="lg"
              disabled={loginMutation.isPending}
            >
              {loginMutation.isPending ? (
                "Signing in…"
              ) : (
                <>
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign In
                </>
              )}
            </Button>
            {needsPasswordSetup && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
                <p className="mb-3">This account was created for an existing booking, but its password has not been set.</p>
                <Button type="button" variant="outline" className="w-full bg-white" disabled={setupMutation.isPending} onClick={() => setupMutation.mutate({ email })}>
                  {setupMutation.isPending ? "Sending secure link…" : "Set password"}
                </Button>
              </div>
            )}
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Don't have an account?{" "}
            <a href="/register" className="text-accent font-semibold hover:underline">
              Create one
            </a>
          </p>
        </Card>
      </div>
    </div>
  );
}
