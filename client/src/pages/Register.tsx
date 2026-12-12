import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Eye, EyeOff, UserPlus, Mail, CheckCircle, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import AffixLogoMark from "@/components/AffixLogoMark";

export default function Register() {
  const [, setLocation] = useLocation();

  // Step state
  const [step, setStep] = useState<1 | 2>(1);

  // Form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);

  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [referralCode, setReferralCode] = useState("");
  const [referralValid, setReferralValid] = useState<null | boolean>(null);
  const [referrerName, setReferrerName] = useState("");

  // Resend cooldown
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const utils = trpc.useUtils();
  const validateCode = trpc.referral.validateCode.useQuery(
    { code: referralCode },
    { enabled: referralCode.length >= 4, staleTime: 5000 }
  );

  // ── Mutations ──────────────────────────────────────────────────────────────

  const sendOtpMutation = trpc.auth.sendOtp.useMutation({
    onSuccess: () => {
      toast.success(`Code sent to ${email}`);
      startCooldown();
    },
    onError: (err) => {
      if (err.data?.code === "PRECONDITION_FAILED") setNeedsPasswordSetup(true);
      toast.error(err.message ?? "Failed to send code");
    },
  });
  const setupMutation = trpc.auth.requestPasswordSetup.useMutation({
    onSuccess: () => toast.success("Check your email for a secure Set Password link."),
    onError: error => toast.error(error.message),
  });

  const verifyOtpMutation = trpc.auth.verifyOtp.useMutation({
    onError: (err) => {
      toast.error(err.message ?? "Invalid code");
    },
  });

  const registerMutation = trpc.auth.register.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      toast.success("Account created! Welcome to Affix.");
      setLocation("/");
    },
    onError: (err) => {
      toast.error(err.message ?? "Registration failed");
    },
  });

  // ── Helpers ────────────────────────────────────────────────────────────────

  function startCooldown() {
    setResendCooldown(30);
    if (cooldownRef.current) clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(cooldownRef.current!);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  // Read ?ref= from URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) setReferralCode(ref.toUpperCase());
    return () => { if (cooldownRef.current) clearInterval(cooldownRef.current); };
  }, []);

  // Update referral validity
  useEffect(() => {
    if (validateCode.data) {
      setReferralValid(validateCode.data.valid);
      if (validateCode.data.valid) setReferrerName(validateCode.data.referrerName ?? "");
    } else if (referralCode.length < 4) {
      setReferralValid(null);
    }
  }, [validateCode.data, referralCode]);

  // ── Step 1 submit: send OTP ────────────────────────────────────────────────

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error("Please enter your name and email");
      return;
    }
    if (phone.replace(/\D/g, "").length < 9) {
      toast.error("Please enter a valid phone number");
      return;
    }
    if (!acceptedTerms) {
      toast.error("You must accept the Terms & Conditions and Privacy Policy to continue");
      return;
    }
    sendOtpMutation.mutate(
      { email, name, purpose: "signup" },
      {
        onSuccess: () => {
          setStep(2);
        },
      }
    );
  };

  // ── Step 2 submit: verify OTP then register ────────────────────────────────

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) {
      toast.error("Please enter the 6-digit code");
      return;
    }
    if (!password) {
      toast.error("Please set a password");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords do not match");
      return;
    }

    verifyOtpMutation.mutate(
      { email, otp },
      {
        onSuccess: () => {
          registerMutation.mutate({ name, email, password, phone, referralCode: referralValid ? referralCode : undefined });
        },
      }
    );
  };

  const isLoading =
    sendOtpMutation.isPending ||
    verifyOtpMutation.isPending ||
    registerMutation.isPending;

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <a href="/">
            <AffixLogoMark height={52} />
          </a>
          <p
            className="text-sm mt-2 tracking-widest uppercase font-semibold"
            style={{ color: "#E8460A" }}
          >
            Stay · Ride · Wear
          </p>
        </div>

        {/* Step indicators */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {[1, 2].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  step > s
                    ? "bg-green-500 text-white"
                    : step === s
                    ? "bg-accent text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {step > s ? <CheckCircle className="w-4 h-4" /> : s}
              </div>
              {s < 2 && (
                <div
                  className={`w-10 h-0.5 transition-colors ${
                    step > s ? "bg-green-500" : "bg-muted"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        <Card className="p-8 shadow-lg border">
          {/* ── Step 1 ── */}
          {step === 1 && (
            <>
              <div className="flex items-center gap-3 mb-1">
                <div className="w-9 h-9 bg-accent/10 rounded-lg flex items-center justify-center">
                  <Mail className="w-5 h-5 text-accent" />
                </div>
                <h1 className="text-2xl font-bold">Create your account</h1>
              </div>
              <p className="text-sm text-muted-foreground mb-6 pl-12">
                We'll send a quick verification code to your email
              </p>

              <form onSubmit={handleStep1Submit} className="space-y-4">
                <div>
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    type="text"
                    placeholder="John Kamau"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="email">Email Address</Label>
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
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="Country code required, e.g. +254 7xx xxx xxx"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    autoComplete="tel"
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="referralCode">Referral Code <span className="text-muted-foreground font-normal">(optional)</span></Label>
                  <div className="relative mt-1">
                    <Input
                      id="referralCode"
                      type="text"
                      placeholder="e.g. NICASHIO25"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      className={`pr-10 font-mono uppercase ${referralValid === true ? "border-green-500" : referralValid === false ? "border-red-400" : ""}`}
                    />
                    {referralValid === true && <CheckCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-green-500" />}
                  </div>
                  {referralValid === true && <p className="text-xs text-green-600 mt-1">✓ Referred by {referrerName}</p>}
                  {referralValid === false && referralCode.length >= 4 && <p className="text-xs text-red-500 mt-1">Invalid referral code</p>}
                </div>

                <div className="flex items-start gap-3 pt-1">
                  <input
                    id="acceptedTerms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-border accent-accent cursor-pointer flex-shrink-0"
                  />
                  <label htmlFor="acceptedTerms" className="text-sm text-muted-foreground leading-relaxed cursor-pointer">
                    I agree to the{" "}
                    <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold hover:underline">
                      Terms & Conditions
                    </a>
                    {", "}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold hover:underline">
                      Privacy Policy
                    </a>
                    {", and "}
                    <a href="/refund" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold hover:underline">
                      Refund Policy
                    </a>
                  </label>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-accent hover:bg-accent/90 text-white mt-2"
                  size="lg"
                  disabled={sendOtpMutation.isPending || !acceptedTerms}
                >
                  {sendOtpMutation.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Sending code…
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4 mr-2" />
                      Continue with Email
                    </>
                  )}
                </Button>
                {needsPasswordSetup && (
                  <div className="rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
                    <p className="mb-3">This email already has an Affix account from a booking, but no password has been set.</p>
                    <Button type="button" variant="outline" className="w-full bg-white" disabled={setupMutation.isPending} onClick={() => setupMutation.mutate({ email })}>
                      {setupMutation.isPending ? "Sending secure link…" : "Set password"}
                    </Button>
                  </div>
                )}
              </form>

              <p className="text-center text-sm text-muted-foreground mt-6">
                Already have an account?{" "}
                <a
                  href="/login"
                  className="text-accent font-semibold hover:underline"
                >
                  Sign in
                </a>
              </p>
            </>
          )}

          {/* ── Step 2 ── */}
          {step === 2 && (
            <>
              <div className="flex items-center gap-3 mb-1">
                <div className="w-9 h-9 bg-green-100 rounded-lg flex items-center justify-center">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <h1 className="text-2xl font-bold">Verify your email</h1>
              </div>

              {/* Email confirmation notice */}
              <div className="mt-4 mb-6 px-4 py-3 bg-muted/50 rounded-lg border border-border">
                <p className="text-sm text-muted-foreground">
                  We sent a 6-digit code to
                </p>
                <p className="font-semibold text-foreground mt-0.5 break-all">
                  {email}
                </p>
              </div>

              <form onSubmit={handleStep2Submit} className="space-y-5">
                {/* OTP input */}
                <div>
                  <Label htmlFor="otp">Verification Code</Label>
                  <Input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    placeholder="000000"
                    maxLength={6}
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    className="mt-1 text-center text-2xl font-mono tracking-[0.5em] h-14"
                    autoComplete="one-time-code"
                  />
                  {/* Resend link */}
                  <div className="mt-2 text-right">
                    {resendCooldown > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        Resend in{" "}
                        <span className="font-semibold tabular-nums">
                          0:{String(resendCooldown).padStart(2, "0")}
                        </span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="text-xs text-accent hover:underline font-semibold flex items-center gap-1 ml-auto"
                        onClick={() =>
                          sendOtpMutation.mutate({ email, name, purpose: "signup" })
                        }
                        disabled={sendOtpMutation.isPending}
                      >
                        <RefreshCw className="w-3 h-3" />
                        Resend code
                      </button>
                    )}
                  </div>
                </div>

                {/* Password */}
                <div>
                  <Label htmlFor="password">Password</Label>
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
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <Label htmlFor="confirm">Confirm Password</Label>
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
                  disabled={isLoading}
                >
                  {verifyOtpMutation.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Verifying code…
                    </>
                  ) : registerMutation.isPending ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Creating account…
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4 mr-2" />
                      Create Account
                    </>
                  )}
                </Button>
              </form>

              <button
                type="button"
                className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                onClick={() => {
                  setStep(1);
                  setOtp("");
                  setPassword("");
                  setConfirm("");
                }}
              >
                ← Back — change email
              </button>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
