import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AffixLogoMark from "@/components/AffixLogoMark";
import { toast } from "sonner";

export default function CompleteAccount() {
  const [, setLocation] = useLocation();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const accept = trpc.auth.acceptInvite.useMutation({
    onSuccess: () => {
      toast.success("Your password has been created. You can now sign in.");
      setLocation("/login");
    },
    onError: error => toast.error(error.message),
  });
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 6) return toast.error("Use at least 6 characters.");
    if (password !== confirm) return toast.error("Passwords do not match.");
    accept.mutate({ token, password });
  };
  return <div className="min-h-screen bg-muted/30 flex items-center justify-center p-4">
    <form onSubmit={submit} className="w-full max-w-md rounded-2xl border bg-background p-8 shadow-sm space-y-5">
      <div className="flex justify-center"><AffixLogoMark height={52} /></div>
      <div className="text-center"><h1 className="text-2xl font-bold">Complete your Affix account</h1><p className="text-sm text-muted-foreground mt-2">Create a password to access your booking and account.</p></div>
      {!token && <p className="text-sm text-destructive">This invitation link is incomplete.</p>}
      <div><Label htmlFor="password">Password</Label><Input id="password" type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={6} /></div>
      <div><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" type="password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={6} /></div>
      <Button className="w-full" type="submit" disabled={!token || accept.isPending}>{accept.isPending ? "Creating account…" : "Create password"}</Button>
    </form>
  </div>;
}
