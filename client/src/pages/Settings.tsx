import { useState, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, Lock, Store, ArrowLeft, Wallet, Smartphone, Building2, Mail, RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useLocation } from "wouter";
import PremiumHeader from "@/components/PremiumHeader";
import { ImageUploader } from "@/components/ImageUploader";

export default function Settings() {
  const { user, refresh } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  const [profile, setProfile] = useState({ name: "", phone: "", bio: "" });
  const [profileImage, setProfileImage] = useState<string[]>([]);
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [emailChange, setEmailChange] = useState({ newEmail: "", otp: "", step: 0, cooldown: 0 });
  const [payout, setPayout] = useState({
    preferredPayoutMethod: "mpesa" as "mpesa" | "bank",
    mpesaPhone: "",
    bankName: "",
    accountName: "",
    bankAccount: "",
  });

  useEffect(() => {
    if (user) {
      setProfile({ name: user.name ?? "", phone: (user as any).phone ?? "", bio: (user as any).bio ?? "" });
      if ((user as any).profileImage) setProfileImage([(user as any).profileImage]);
    }
  }, [user]);

  const updateProfile = trpc.user.updateProfile.useMutation({
    onSuccess: () => { toast.success("Profile updated!"); utils.auth.me.invalidate(); refresh(); },
    onError: e => toast.error(e.message),
  });

  const changePassword = trpc.user.changePassword.useMutation({
    onSuccess: () => { toast.success("Password changed!"); setPasswords({ current: "", next: "", confirm: "" }); },
    onError: e => toast.error(e.message),
  });

  const sendEmailOtp = trpc.auth.sendOtp.useMutation({
    onSuccess: () => {
      setEmailChange(e => ({ ...e, step: 2, cooldown: 30 }));
      toast.success("Verification code sent to your current email");
      const t = setInterval(() => setEmailChange(e => {
        if (e.cooldown <= 1) { clearInterval(t); return { ...e, cooldown: 0 }; }
        return { ...e, cooldown: e.cooldown - 1 };
      }), 1000);
    },
    onError: e => toast.error(e.message),
  });

  const changeEmail = trpc.auth.changeEmail.useMutation({
    onSuccess: () => {
      toast.success("Email updated successfully!");
      setEmailChange({ newEmail: "", otp: "", step: 0, cooldown: 0 });
      utils.auth.me.invalidate(); refresh();
    },
    onError: e => toast.error(e.message),
  });

  const becomeHost = trpc.user.becomeHost.useMutation({
    onSuccess: () => { toast.success("You're now a host! Redirecting…"); utils.auth.me.invalidate(); setTimeout(() => setLocation("/host"), 1500); },
    onError: e => toast.error(e.message),
  });

  const { data: hostProfile } = trpc.hostProfile.get.useQuery(undefined, {
    enabled: user?.role === "host",
  });

  useEffect(() => {
    if (hostProfile) {
      setPayout({
        preferredPayoutMethod: (hostProfile.preferredPayoutMethod as "mpesa" | "bank") ?? "mpesa",
        mpesaPhone: hostProfile.mpesaPhone ?? "",
        bankName: hostProfile.bankName ?? "",
        accountName: hostProfile.accountName ?? "",
        bankAccount: (hostProfile as any).bankAccount ?? "",
      });
    }
  }, [hostProfile]);

  const updateHostProfile = trpc.hostProfile.update.useMutation({
    onSuccess: () => { toast.success("Payout settings saved!"); utils.hostProfile.get.invalidate(); },
    onError: e => toast.error(e.message),
  });

  const handleSavePayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (payout.preferredPayoutMethod === "mpesa" && !payout.mpesaPhone) {
      toast.error("Please enter your M-Pesa phone number");
      return;
    }
    if (payout.preferredPayoutMethod === "bank" && (!payout.bankName || !payout.accountName || !payout.bankAccount)) {
      toast.error("Please fill in all bank details");
      return;
    }
    updateHostProfile.mutate({
      preferredPayoutMethod: payout.preferredPayoutMethod,
      mpesaPhone: payout.preferredPayoutMethod === "mpesa" ? payout.mpesaPhone : undefined,
      bankName: payout.preferredPayoutMethod === "bank" ? payout.bankName : undefined,
      accountName: payout.preferredPayoutMethod === "bank" ? payout.accountName : undefined,
      bankAccount: payout.preferredPayoutMethod === "bank" ? payout.bankAccount : undefined,
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile.mutate({ ...profile, profileImage: profileImage[0] ?? undefined });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.next !== passwords.confirm) { toast.error("New passwords don't match"); return; }
    if (passwords.next.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    changePassword.mutate({ currentPassword: passwords.current, newPassword: passwords.next });
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">Please sign in to access settings</p>
          <a href="/login"><Button>Sign In</Button></a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />
      <div className="container max-w-2xl py-10">
        <div className="flex items-center gap-3 mb-8">
          <button onClick={() => setLocation("/dashboard")} className="p-2 hover:bg-muted rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-3xl font-bold">Settings</h1>
            <p className="text-muted-foreground text-sm">Manage your account preferences</p>
          </div>
        </div>

        <Tabs defaultValue="profile">
          <TabsList className={`grid mb-8 w-full ${user.role === "host" ? "grid-cols-4" : "grid-cols-3"}`}>
            <TabsTrigger value="profile"><User className="w-4 h-4 mr-2" />Profile</TabsTrigger>
            <TabsTrigger value="password"><Lock className="w-4 h-4 mr-2" />Password</TabsTrigger>
            {user.role === "user" && <TabsTrigger value="host"><Store className="w-4 h-4 mr-2" />Become Host</TabsTrigger>}
            {user.role !== "user" && <TabsTrigger value="account">Account</TabsTrigger>}
            {user.role === "host" && <TabsTrigger value="payout"><Wallet className="w-4 h-4 mr-2" />Payout</TabsTrigger>}
          </TabsList>

          {/* Profile */}
          <TabsContent value="profile">
            <Card className="p-6">
              <form onSubmit={handleSaveProfile} className="space-y-5">
                {/* Avatar */}
                <div className="flex items-center gap-4 pb-4 border-b">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center overflow-hidden border-2 border-border">
                      {profileImage[0] ? (
                        <img src={profileImage[0]} alt="Avatar" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-2xl font-bold text-accent">{(user.name ?? "?")[0].toUpperCase()}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">{user.name}</p>
                    <p className="text-sm text-muted-foreground capitalize">{user.role}</p>
                  </div>
                </div>

                <ImageUploader
                  value={profileImage}
                  onChange={setProfileImage}
                  maxImages={1}
                  label="Profile Photo"
                />

                <div>
                  <Label>Full Name</Label>
                  <Input className="mt-1" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input className="mt-1 bg-muted" value={user.email ?? ""} disabled />
                  {emailChange.step === 0 && (
                    <button
                      type="button"
                      className="text-xs text-accent font-medium mt-1 hover:underline flex items-center gap-1"
                      onClick={() => setEmailChange(e => ({ ...e, step: 1 }))}
                    >
                      <Mail className="w-3 h-3" />Change email
                    </button>
                  )}
                  {emailChange.step >= 1 && (
                    <div className="mt-3 p-4 bg-muted/40 border border-border rounded-xl space-y-3">
                      <p className="text-sm font-semibold flex items-center gap-2"><Mail className="w-4 h-4 text-accent" />Change Email Address</p>
                      {emailChange.step === 1 && (
                        <>
                          <div>
                            <Label className="text-xs">New Email Address</Label>
                            <Input className="mt-1" type="email" placeholder="new@email.com" value={emailChange.newEmail} onChange={e => setEmailChange(p => ({ ...p, newEmail: e.target.value }))} />
                          </div>
                          <p className="text-xs text-muted-foreground">A verification code will be sent to your <strong>current</strong> email ({user.email}) to confirm the change.</p>
                          <div className="flex gap-2">
                            <Button type="button" size="sm" className="bg-accent text-white"
                              disabled={!emailChange.newEmail || sendEmailOtp.isPending}
                              onClick={() => {
                                if (!emailChange.newEmail.includes("@")) { toast.error("Enter a valid email"); return; }
                                sendEmailOtp.mutate({ email: user.email ?? "", name: user.name ?? "", purpose: "email_change" });
                              }}>
                              {sendEmailOtp.isPending ? "Sending…" : "Send Code"}
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => setEmailChange({ newEmail: "", otp: "", step: 0, cooldown: 0 })}>Cancel</Button>
                          </div>
                        </>
                      )}
                      {emailChange.step === 2 && (
                        <>
                          <p className="text-xs text-muted-foreground">Enter the 6-digit code sent to <strong>{user.email}</strong></p>
                          <div>
                            <Label className="text-xs">Verification Code</Label>
                            <Input className="mt-1 text-center text-xl tracking-[0.5em] font-mono" maxLength={6} placeholder="000000" value={emailChange.otp} onChange={e => setEmailChange(p => ({ ...p, otp: e.target.value.replace(/\D/g, "") }))} />
                          </div>
                          <div className="flex gap-2 items-center">
                            <Button type="button" size="sm" className="bg-accent text-white"
                              disabled={emailChange.otp.length !== 6 || changeEmail.isPending}
                              onClick={() => changeEmail.mutate({ newEmail: emailChange.newEmail, otp: emailChange.otp })}>
                              {changeEmail.isPending ? "Updating…" : "Confirm Change"}
                            </Button>
                            <button type="button"
                              className="text-xs text-accent hover:underline flex items-center gap-1 disabled:opacity-40"
                              disabled={emailChange.cooldown > 0 || sendEmailOtp.isPending}
                              onClick={() => sendEmailOtp.mutate({ email: user.email ?? "", name: user.name ?? "", purpose: "email_change" })}>
                              <RefreshCw className="w-3 h-3" />{emailChange.cooldown > 0 ? `Resend in ${emailChange.cooldown}s` : "Resend code"}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <Label>Phone</Label>
                  <Input className="mt-1" placeholder="Country code required, e.g. +254 7xx xxx xxx" value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} />
                </div>
                <div>
                  <Label>Bio</Label>
                  <textarea
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                    placeholder="Tell us a bit about yourself…"
                    value={profile.bio}
                    onChange={e => setProfile(p => ({ ...p, bio: e.target.value }))}
                  />
                </div>
                <Button type="submit" className="w-full bg-accent text-white" disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? "Saving…" : "Save Profile"}
                </Button>
              </form>
            </Card>
          </TabsContent>

          {/* Password */}
          <TabsContent value="password">
            <Card className="p-6">
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <Label>Current Password</Label>
                  <Input className="mt-1" type="password" value={passwords.current} onChange={e => setPasswords(p => ({ ...p, current: e.target.value }))} />
                </div>
                <div>
                  <Label>New Password</Label>
                  <Input className="mt-1" type="password" placeholder="Min 6 characters" value={passwords.next} onChange={e => setPasswords(p => ({ ...p, next: e.target.value }))} />
                </div>
                <div>
                  <Label>Confirm New Password</Label>
                  <Input className="mt-1" type="password" value={passwords.confirm} onChange={e => setPasswords(p => ({ ...p, confirm: e.target.value }))} />
                </div>
                <Button type="submit" className="w-full bg-accent text-white" disabled={changePassword.isPending}>
                  {changePassword.isPending ? "Updating…" : "Update Password"}
                </Button>
              </form>
            </Card>
          </TabsContent>

          {/* Become Host */}
          {user.role === "user" && (
            <TabsContent value="host">
              <Card className="p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-4">
                  <Store className="w-8 h-8 text-accent" />
                </div>
                <h3 className="text-xl font-bold mb-2">Become a Host</h3>
                <p className="text-muted-foreground mb-6 max-w-sm mx-auto">
                  List your stays and rides on Affix. Earn income and manage bookings from your host dashboard.
                </p>
                <div className="grid grid-cols-3 gap-4 mb-8 text-sm">
                  {[["List Properties", "Stays & rides"], ["Manage Bookings", "Approve or decline"], ["Track Earnings", "Platform payouts"]].map(([t, s]) => (
                    <div key={t} className="bg-muted rounded-xl p-4">
                      <p className="font-semibold">{t}</p>
                      <p className="text-muted-foreground text-xs mt-1">{s}</p>
                    </div>
                  ))}
                </div>
                <Button
                  className="bg-accent text-white hover:bg-accent/90 px-8"
                  onClick={() => becomeHost.mutate()}
                  disabled={becomeHost.isPending}
                >
                  {becomeHost.isPending ? "Processing…" : "Switch to Host Account"}
                </Button>
              </Card>
            </TabsContent>
          )}

          {/* Payout Settings — hosts only */}
          {user.role === "host" && (
            <TabsContent value="payout">
              <Card className="p-6">
                <div className="mb-6">
                  <h3 className="font-semibold text-lg">Payout Settings</h3>
                  <p className="text-sm text-muted-foreground mt-1">Choose how you'd like to receive your earnings from Affix.</p>
                </div>

                <form onSubmit={handleSavePayout} className="space-y-5">
                  {/* Method selector */}
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPayout(p => ({ ...p, preferredPayoutMethod: "mpesa" }))}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${payout.preferredPayoutMethod === "mpesa" ? "border-accent bg-accent/5" : "border-border hover:border-muted-foreground"}`}
                    >
                      <Smartphone className={`w-6 h-6 ${payout.preferredPayoutMethod === "mpesa" ? "text-accent" : "text-muted-foreground"}`} />
                      <span className={`text-sm font-semibold ${payout.preferredPayoutMethod === "mpesa" ? "text-accent" : ""}`}>M-Pesa</span>
                      <span className="text-xs text-muted-foreground">Mobile money (within 24h)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayout(p => ({ ...p, preferredPayoutMethod: "bank" }))}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${payout.preferredPayoutMethod === "bank" ? "border-accent bg-accent/5" : "border-border hover:border-muted-foreground"}`}
                    >
                      <Building2 className={`w-6 h-6 ${payout.preferredPayoutMethod === "bank" ? "text-accent" : "text-muted-foreground"}`} />
                      <span className={`text-sm font-semibold ${payout.preferredPayoutMethod === "bank" ? "text-accent" : ""}`}>Bank Transfer</span>
                      <span className="text-xs text-muted-foreground">1–3 business days</span>
                    </button>
                  </div>

                  {/* M-Pesa fields */}
                  {payout.preferredPayoutMethod === "mpesa" && (
                    <div>
                      <Label>M-Pesa Phone Number</Label>
                      <Input
                        className="mt-1"
                        placeholder="e.g. 0712 345 678"
                        value={payout.mpesaPhone}
                        onChange={e => setPayout(p => ({ ...p, mpesaPhone: e.target.value }))}
                      />
                      <p className="text-xs text-muted-foreground mt-1">Enter the phone number registered on M-Pesa where payouts will be sent.</p>
                    </div>
                  )}

                  {/* Bank fields */}
                  {payout.preferredPayoutMethod === "bank" && (
                    <div className="space-y-4">
                      <div>
                        <Label>Bank Name</Label>
                        <Input
                          className="mt-1"
                          placeholder="e.g. Equity Bank, KCB, NCBA"
                          value={payout.bankName}
                          onChange={e => setPayout(p => ({ ...p, bankName: e.target.value }))}
                        />
                      </div>
                      <div>
                        <Label>Account Holder Name</Label>
                        <Input
                          className="mt-1"
                          placeholder="Name as it appears on your account"
                          value={payout.accountName}
                          onChange={e => setPayout(p => ({ ...p, accountName: e.target.value }))}
                        />
                      </div>
                      <div>
                        <Label>Account Number</Label>
                        <Input
                          className="mt-1"
                          placeholder="Your bank account number"
                          value={payout.bankAccount}
                          onChange={e => setPayout(p => ({ ...p, bankAccount: e.target.value }))}
                        />
                      </div>
                    </div>
                  )}

                  <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground">
                    <p className="font-medium text-foreground mb-1">How payouts work</p>
                    <p>After a booking is completed and escrow is released, your earnings are immediately available for withdrawal. Withdrawals are processed within 24 hours of requesting.</p>
                  </div>

                  <Button type="submit" className="w-full bg-accent text-white" disabled={updateHostProfile.isPending}>
                    {updateHostProfile.isPending ? "Saving…" : "Save Payout Settings"}
                  </Button>
                </form>
              </Card>
            </TabsContent>
          )}

          {/* Account info for non-user roles */}
          {user.role !== "user" && (
            <TabsContent value="account">
              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-muted-foreground">Account type</span>
                  <span className={`px-3 py-1 rounded-full text-sm font-semibold ${user.role === "admin" ? "bg-red-100 text-red-700" : "bg-purple-100 text-purple-700"}`}>{user.role}</span>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-muted-foreground">Email</span>
                  <span className="font-medium">{user.email}</span>
                </div>
                {user.role === "host" && (
                  <div className="pt-2">
                    <a href="/host">
                      <Button variant="outline" className="w-full">Go to Host Dashboard</Button>
                    </a>
                  </div>
                )}
                {user.role === "admin" && (
                  <div className="pt-2">
                    <a href="/admin">
                      <Button variant="outline" className="w-full">Go to Admin Panel</Button>
                    </a>
                  </div>
                )}
              </Card>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
}
