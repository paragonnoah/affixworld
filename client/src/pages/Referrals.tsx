import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Copy, Share2, Users, DollarSign, TrendingUp, Trophy, Gift,
  CheckCircle, Clock, ArrowLeft, ChevronRight, Crown, Star, Zap, Medal,
  ArrowUpRight, Wallet, X, BookOpen,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh } from "@/lib/currency";
import PremiumHeader from "@/components/PremiumHeader";

const TIER_CONFIG = {
  starter:  { label: "Starter Partner",  color: "text-gray-600",   bg: "bg-gray-100",   border: "border-gray-200",  icon: Star,   rate: "5%"   },
  verified: { label: "Verified Partner", color: "text-blue-600",   bg: "bg-blue-50",    border: "border-blue-200",  icon: CheckCircle, rate: "5.5%" },
  elite:    { label: "Elite Partner",    color: "text-purple-600", bg: "bg-purple-50",  border: "border-purple-200",icon: Crown,  rate: "6%"   },
  legend:   { label: "Affix Legend",     color: "text-amber-600",  bg: "bg-amber-50",   border: "border-amber-200", icon: Trophy, rate: "Custom" },
};

const PLATFORMS = [
  { name: "WhatsApp", color: "#25D366", icon: "💬", url: (msg: string) => `https://wa.me/?text=${encodeURIComponent(msg)}` },
  { name: "Facebook", color: "#1877F2", icon: "📘", url: (msg: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(msg.split("\n").pop()!)}` },
  { name: "X/Twitter", color: "#000000", icon: "🐦", url: (msg: string) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(msg)}` },
  { name: "TikTok",   color: "#010101", icon: "🎵", url: (msg: string) => `https://www.tiktok.com/` },
];

function HowItWorksModal({ onClose, referralCode, referralLink, milestones = [] }: { onClose: () => void; referralCode: string; referralLink: string; milestones?: any[] }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: "90vh" }}>
        {/* Header */}
        <div className="bg-gradient-to-br from-accent to-orange-600 rounded-t-2xl px-6 py-5 text-white flex-shrink-0">
          <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/20 transition-colors">
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3 mb-1">
            <BookOpen className="w-6 h-6 opacity-90" />
            <h2 className="text-xl font-black">How the Affix Referral Program Works</h2>
          </div>
          <p className="text-white/90 text-sm">Earn by sharing Affix Stay.Ride.Wear with friends, followers, clients, and family.</p>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto px-6 py-5 space-y-6 text-sm text-gray-700">

          {/* Every user gets */}
          <div>
            <p className="font-semibold text-gray-900 mb-2">Every registered user automatically gets:</p>
            <ul className="space-y-1 pl-4">
              {["A unique referral code", "A personal referral link"].map(i => (
                <li key={i} className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />{i}</li>
              ))}
            </ul>
            <p className="mt-2">Share your code or link and earn commissions whenever your referrals:</p>
            <ul className="space-y-1 pl-4 mt-1">
              {["Book stays", "Book rides", "Buy Affix Royale wear", "Host properties on Affix"].map(i => (
                <li key={i} className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />{i}</li>
              ))}
            </ul>
          </div>

          {/* How you earn */}
          <div className="p-4 bg-green-50 border border-green-200 rounded-xl">
            <p className="font-bold text-green-800 mb-3">💰 How You Earn</p>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[["🏨", "Stay bookings", "5%"], ["🚗", "Ride bookings", "5%"], ["👕", "Royale Wear", "5%"]].map(([icon, label, rate]) => (
                <div key={label} className="bg-white rounded-lg p-3 border border-green-100">
                  <p className="text-2xl">{icon}</p>
                  <p className="font-black text-green-700 text-lg">{rate}</p>
                  <p className="text-xs text-gray-500">{label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-green-700">If your referral becomes a host, you also continue earning commissions whenever their property gets booked.</p>
          </div>

          {/* Your details */}
          {referralCode && (
            <div className="p-4 bg-accent/5 border border-accent/20 rounded-xl">
              <p className="font-bold text-accent mb-2">📋 Your Details</p>
              <div className="space-y-2">
                <div>
                  <p className="text-xs text-gray-500">Your referral code</p>
                  <p className="font-mono font-black text-accent text-lg tracking-widest">{referralCode}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Your referral link</p>
                  <p className="font-mono text-xs bg-white border border-border rounded px-2 py-1.5 break-all">{referralLink}</p>
                </div>
              </div>
            </div>
          )}

          {/* When paid */}
          <div>
            <p className="font-bold text-gray-900 mb-2">⏱ When Commissions Are Paid</p>
            <p className="mb-1">Commissions are credited after:</p>
            <ul className="space-y-1 pl-4 mb-3">
              {["The booking or order is completed", "The escrow/safety period clears", "There is no cancellation, refund, or dispute"].map(i => (
                <li key={i} className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0" />{i}</li>
              ))}
            </ul>
            <p className="mb-1">You'll receive:</p>
            <ul className="space-y-1 pl-4">
              {["Email notifications", "In-app notifications", "Dashboard updates whenever you earn"].map(i => (
                <li key={i} className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0" />{i}</li>
              ))}
            </ul>
          </div>

          {/* Track performance */}
          <div>
            <p className="font-bold text-gray-900 mb-2">📊 Track Your Performance</p>
            <ul className="space-y-1 pl-4">
              {["View total referrals", "Track total earnings", "Monitor milestone progress", "Request withdrawals", "View payout history", "Copy your referral code or link instantly", "Share directly to WhatsApp, Facebook, Instagram, TikTok, and X"].map(i => (
                <li key={i} className="flex items-center gap-2"><CheckCircle className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />{i}</li>
              ))}
            </ul>
          </div>

          {/* Partner tiers */}
          <div>
            <p className="font-bold text-gray-900 mb-3">🏆 Partner Tiers</p>
            <div className="space-y-2">
              {[
                { key: "starter",  label: "Starter Partner",  badge: "⚪", color: "bg-gray-50 border-gray-200",    tier: "starter"  },
                { key: "verified", label: "Verified Partner", badge: "🔵", color: "bg-blue-50 border-blue-200",    tier: "verified" },
                { key: "elite",    label: "Elite Partner",    badge: "🟣", color: "bg-purple-50 border-purple-200", tier: "elite"   },
                { key: "legend",   label: "Affix Legends",    badge: "🌟", color: "bg-amber-50 border-amber-200",   tier: "legend"  },
              ].map(t => {
                const ms = milestones.find((m: any) => m.tier === t.tier && m.type === "referral_count");
                const unlock = t.tier === "starter"
                  ? "Default level for all users."
                  : ms
                    ? `Unlocked after ${ms.threshold} successful referrals.`
                    : t.tier === "verified" ? "Unlocked after 10 successful referrals." : t.tier === "elite" ? "Unlocked after 50 referrals." : "Unlocked after 100 referrals.";
                const benefit = t.tier === "starter" ? "" : t.tier === "verified" ? " Benefits: higher commissions, priority payouts, verified badge." : t.tier === "elite" ? " Benefits: higher commissions, exclusive campaigns, free stays, rides, and merchandise." : " Invitation-only top partner level.";
                return (
                  <div key={t.key} className={`p-3 rounded-lg border ${t.color}`}>
                    <p className="font-semibold text-sm">{t.badge} {t.label}</p>
                    <p className="text-xs text-gray-600 mt-0.5">{unlock}{benefit}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Campaigns */}
          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-xl">
            <p className="font-bold text-yellow-800 mb-2">📣 Referral Rewards Campaigns</p>
            <p className="mb-2">Referral rewards run in campaign cycles.</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="font-semibold text-green-700 text-xs mb-1">✅ When campaigns are ON</p>
                <p className="text-xs text-gray-600">Commissions accumulate normally</p>
              </div>
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-3">
                <p className="font-semibold text-orange-700 text-xs mb-1">⏸ When rewards are paused</p>
                <p className="text-xs text-gray-600">You can still refer — tracking continues — payouts resume next cycle</p>
              </div>
            </div>
            <p className="text-xs text-yellow-700 mt-2">You'll always be notified whenever campaigns start or pause.</p>
          </div>

          {/* Footer CTA */}
          <div className="p-4 bg-gradient-to-r from-accent/10 to-orange-50 border border-accent/20 rounded-xl text-center">
            <p className="font-black text-accent text-base mb-1">SHARE. EARN. GROW.</p>
            <p className="text-xs text-gray-600">Affix Stay.Ride.Wear is building a community-powered earning ecosystem where anyone can earn by helping others discover great stays, rides, hosting opportunities, and fashion.</p>
          </div>
        </div>

        {/* Footer button */}
        <div className="px-6 py-4 border-t flex-shrink-0">
          <Button className="w-full bg-accent hover:bg-accent/90 text-white font-semibold" onClick={onClose}>
            Got it — Start Referring!
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function Referrals() {
  const [, setLocation] = useLocation();
  const [showPayout, setShowPayout] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<"mpesa" | "bank">("mpesa");
  const [accountDetails, setAccountDetails] = useState("");
  const [activeTab, setActiveTab] = useState("overview");

  const { data: codeData } = trpc.referral.getMyCode.useQuery();
  const { data: stats, refetch: refetchStats } = trpc.referral.getMyStats.useQuery();
  const { data: referrals = [] } = trpc.referral.getMyReferrals.useQuery();
  const { data: commissions = [] } = trpc.referral.getMyCommissions.useQuery();
  const { data: milestones = [] } = trpc.referral.getMilestones.useQuery();
  const { data: payouts = [] } = trpc.referral.getMyPayouts.useQuery();
  const { data: leaderboard = [] } = trpc.referral.getLeaderboard.useQuery({ period: "monthly" });

  const payoutMutation = trpc.referral.requestPayout.useMutation({
    onSuccess: () => {
      toast.success("Payout request submitted!");
      setShowPayout(false);
      refetchStats();
    },
    onError: (e) => toast.error(e.message ?? "Failed to request payout"),
  });

  const referralLink = codeData ? `https://affixworld.com/register?ref=${codeData.code}` : "";
  const tier = (stats?.tier ?? "starter") as keyof typeof TIER_CONFIG;
  const tierInfo = TIER_CONFIG[tier];
  const TierIcon = tierInfo.icon;

  const shareMessage = codeData
    ? `Join me on Affix — Kenya's best platform for stays, rides & fashion! 🔥\nUse my referral code ${codeData.code} and sign up:\n${referralLink}`
    : "";

  const copyLink = () => { navigator.clipboard.writeText(referralLink); toast.success("Referral link copied!"); };
  const copyCode = () => { if (!codeData) return; navigator.clipboard.writeText(codeData.code); toast.success("Referral code copied!"); };

  const nextMilestone = milestones.find((m: any) => !m.unlocked);

  return (
    <div className="min-h-screen bg-background">
      {showHowItWorks && (
        <HowItWorksModal
          onClose={() => setShowHowItWorks(false)}
          referralCode={codeData?.code ?? ""}
          referralLink={referralLink}
          milestones={milestones as any[]}
        />
      )}
      <PremiumHeader />

      {/* Page header */}
      <div className="border-b bg-muted/30">
        <div className="container py-6 md:py-8">
          <button onClick={() => setLocation("/dashboard")} className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-4 text-sm">
            <ArrowLeft className="w-4 h-4" /> Dashboard
          </button>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-4xl font-display font-bold">Referrals & Earnings</h1>
              <p className="text-muted-foreground mt-1 text-sm">Invite friends, earn commissions, unlock rewards</p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowHowItWorks(true)}
                className="gap-1.5 border-accent text-accent hover:bg-accent hover:text-white font-semibold"
              >
                <BookOpen className="w-4 h-4" /> How it Works
              </Button>
              <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${tierInfo.border} ${tierInfo.bg}`}>
                <TierIcon className={`w-4 h-4 ${tierInfo.color}`} />
                <span className={`font-bold text-sm ${tierInfo.color}`}>{tierInfo.label}</span>
                <span className={`text-xs ${tierInfo.color} opacity-70`}>· {tierInfo.rate}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Campaign paused banner */}
      {stats && !stats.campaignActive && (
        <div className="bg-yellow-50 border-b border-yellow-200">
          <div className="container py-3 flex items-center gap-3">
            <Clock className="w-4 h-4 text-yellow-600 flex-shrink-0" />
            <p className="text-sm text-yellow-800"><strong>Referral Rewards Paused.</strong> Keep referring — your earnings will accumulate when the campaign resumes.</p>
          </div>
        </div>
      )}

      <div className="container py-6 md:py-8">

        {/* Next step progress */}
        {nextMilestone && (
          <Card className="p-4 mb-6 bg-gradient-to-r from-accent/5 to-transparent border-accent/20">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-accent" />
                <span className="font-semibold text-sm">Next: {nextMilestone.name}</span>
              </div>
              <span className="text-sm font-medium text-muted-foreground">{nextMilestone.progress}%</span>
            </div>
            <div className="w-full bg-muted rounded-full h-2 mb-2">
              <div className="bg-accent h-2 rounded-full transition-all" style={{ width: `${nextMilestone.progress}%` }} />
            </div>
            <p className="text-sm text-muted-foreground">
              {nextMilestone.type === "referral_count"
                ? `${nextMilestone.current}/${nextMilestone.threshold} (${nextMilestone.remaining} referral${nextMilestone.remaining !== 1 ? "s" : ""} to go)`
                : `${ksh(nextMilestone.current)} / ${ksh(nextMilestone.threshold)} (${ksh(nextMilestone.remaining)} to go)`}
              {nextMilestone.bonusAmount > 0 && <span className="text-green-600 font-medium ml-2">+{ksh(nextMilestone.bonusAmount)} bonus on unlock</span>}
            </p>
          </Card>
        )}

        {/* Stats row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <Card className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-2"><Users className="w-3.5 h-3.5" /> Total Referrals</div>
            <p className="text-2xl font-bold">{stats?.totalReferrals ?? 0}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-2"><DollarSign className="w-3.5 h-3.5" /> Total Earned</div>
            <p className="text-lg font-bold text-green-600 leading-tight">{ksh(stats?.totalEarned ?? 0)}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-2"><Clock className="w-3.5 h-3.5" /> Pending</div>
            <p className="text-lg font-bold text-amber-500 leading-tight">{ksh(stats?.pendingEarnings ?? 0)}</p>
          </Card>
          <Card className="p-4 cursor-pointer hover:border-accent transition-colors" onClick={() => setShowPayout(true)}>
            <div className="flex items-center gap-2 text-muted-foreground text-xs mb-2"><Wallet className="w-3.5 h-3.5" /> My Balance</div>
            <p className="text-lg font-bold text-accent leading-tight">{ksh(stats?.balance ?? 0)}</p>
            {(stats?.balance ?? 0) >= 500 && <p className="text-xs text-accent mt-1">Tap to withdraw →</p>}
          </Card>
        </div>

        {/* Referral link card */}
        <Card className="p-5 mb-6 border-accent/30">
          <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
            <Share2 className="w-4 h-4 text-accent" /> Your Referral Link
          </h2>
          <div className="space-y-3">
            {/* Link */}
            <div className="flex gap-2">
              <div className="flex-1 bg-muted rounded-lg px-3 py-2.5 font-mono text-xs truncate text-muted-foreground">{referralLink || "Loading…"}</div>
              <Button variant="outline" size="sm" onClick={copyLink} className="flex-shrink-0 gap-1"><Copy className="w-3.5 h-3.5" /> Copy</Button>
            </div>
            {/* Code */}
            <div className="flex gap-2">
              <div className="flex-1 bg-accent/5 border border-accent/20 rounded-lg px-3 py-2.5 font-mono text-lg font-black tracking-[0.25em] text-accent text-center">{codeData?.code ?? "…"}</div>
              <Button variant="outline" size="sm" onClick={copyCode} className="flex-shrink-0 gap-1 border-accent/30 text-accent"><Copy className="w-3.5 h-3.5" /> Code</Button>
            </div>
          </div>
          {/* Share buttons */}
          <div className="grid grid-cols-2 gap-2 mt-4">
            {PLATFORMS.map((p) => (
              <button
                key={p.name}
                onClick={() => window.open(p.url(shareMessage), "_blank")}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-white text-sm font-semibold hover:opacity-90 active:scale-95 transition-all"
                style={{ backgroundColor: p.color }}
              >
                <span>{p.icon}</span> {p.name}
              </button>
            ))}
          </div>
        </Card>

        {/* How it Works */}
        <Card className="p-5 mb-6 border-accent/20 bg-gradient-to-br from-accent/5 to-orange-50/50">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <span className="text-xl">💡</span> How it Works
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { step: "1", icon: "🔗", title: "Share Your Link", desc: "Copy your unique referral link or code and share it with anyone — friends, family, or social media." },
              { step: "2", icon: "👤", title: "They Sign Up", desc: "When someone uses your link to create an Affix account, they become your referral." },
              { step: "3", icon: "🏨", title: "They Transact", desc: "Your referral books a stay, rents a ride, or shops Royale Wear on Affix." },
              { step: "4", icon: "💰", title: "You Earn 5%", desc: "After their payment clears escrow, 5% commission is credited to your referral balance." },
            ].map(item => (
              <div key={item.step} className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-accent text-white font-black text-sm flex items-center justify-center flex-shrink-0">{item.step}</div>
                <div>
                  <p className="font-semibold text-sm">{item.icon} {item.title}</p>
                  <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Commission rates */}
          <div className="mt-5 p-4 bg-white rounded-xl border border-accent/20">
            <p className="text-sm font-semibold text-accent mb-3">Commission rates</p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Stay booking", rate: "5%", icon: "🏨" },
                { label: "Ride booking", rate: "5%", icon: "🚗" },
                { label: "Royale Wear",  rate: "5%", icon: "👕" },
                { label: "Min. payout",  rate: "KSh 500", icon: "💳" },
              ].map(r => (
                <div key={r.label} className="flex items-center gap-3 p-3 bg-accent/5 rounded-lg">
                  <span className="text-2xl">{r.icon}</span>
                  <div>
                    <p className="font-black text-accent text-base leading-none">{r.rate}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{r.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Partner milestones */}
          <div className="mt-5 p-4 bg-white rounded-xl border border-accent/20">
            <p className="text-sm font-semibold text-accent mb-3">Partner milestones</p>
            <div className="space-y-0">
              {(["starter", "verified", "elite", "legend"] as const).map(t => {
                const ms = (milestones as any[]).find((m: any) => m.tier === t && m.type === "referral_count");
                const cfg = TIER_CONFIG[t];
                const badge = t === "starter" ? "⭐" : t === "verified" ? "🔵" : t === "elite" ? "👑" : "🏆";
                const trigger = t === "starter"
                  ? "Sign up and get your code"
                  : ms ? `${ms.threshold} successful referrals` : cfg.label;
                const benefit = t === "starter"
                  ? "5% commission on all referrals"
                  : t === "legend"
                    ? "Custom rate + dedicated support"
                    : `${cfg.rate} commission${t === "verified" ? " + Verified badge" : " + priority payouts"}`;
                return (
                  <div key={t} className="py-3 border-b border-border/40 last:border-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-lg">{badge}</span>
                      <p className="text-sm font-bold">{cfg.label}</p>
                    </div>
                    <p className="text-sm text-muted-foreground pl-7">Unlock: {trigger}</p>
                    <p className="text-sm text-green-700 font-medium pl-7">{benefit}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
            <strong>💡 Note:</strong> Commissions are credited after the transaction clears our escrow period. Campaign rewards may be paused between cycles — referral tracking always continues.
          </div>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 flex-wrap h-auto gap-1">
            <TabsTrigger value="overview">My Referrals</TabsTrigger>
            <TabsTrigger value="milestones">Milestones</TabsTrigger>
            <TabsTrigger value="earnings">Earnings</TabsTrigger>
            <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
            <TabsTrigger value="payouts">Payouts</TabsTrigger>
          </TabsList>

          {/* My Referrals */}
          <TabsContent value="overview">
            {referrals.length === 0 ? (
              <div className="text-center py-16">
                <Users className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No referrals yet</h3>
                <p className="text-muted-foreground text-sm max-w-xs mx-auto">Share your referral link above and start earning when friends join Affix.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {referrals.map((r: any) => (
                  <Card key={r.id} className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center font-bold text-accent">
                        {(r.referredName || "U")[0].toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-sm">{r.referredName}</p>
                        <p className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleDateString("en-KE", { dateStyle: "medium" })}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-green-600">{ksh(r.earned)}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${r.status === "converted" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
                        {r.status}
                      </span>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Milestones */}
          <TabsContent value="milestones">
            <div className="space-y-4">
              {milestones.map((ms: any) => (
                <Card key={ms.id} className={`p-5 transition-all ${ms.unlocked ? "border-green-200 bg-green-50/30" : ""}`}>
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-2xl ${ms.unlocked ? "bg-green-100" : "bg-muted"}`}>
                      {ms.unlocked ? ms.badgeName?.split(" ")[0] : "🔒"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold">{ms.name}</h3>
                        {ms.unlocked && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Unlocked ✓</span>}
                        {ms.bonusAmount > 0 && <span className="text-xs bg-accent/10 text-accent px-2 py-0.5 rounded-full font-medium">+{ksh(ms.bonusAmount)}</span>}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5">{ms.description}</p>
                      {!ms.unlocked && (
                        <div className="mt-3">
                          <div className="flex justify-between text-xs text-muted-foreground mb-1">
                            <span>{ms.type === "referral_count" ? `${ms.current} / ${ms.threshold} referrals` : `${ksh(ms.current)} / ${ksh(ms.threshold)}`}</span>
                            <span>{ms.progress}%</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2">
                            <div className="bg-accent h-2 rounded-full transition-all" style={{ width: `${ms.progress}%` }} />
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            {ms.type === "referral_count" ? `${ms.remaining} more referral${ms.remaining !== 1 ? "s" : ""} needed` : `${ksh(ms.remaining)} more revenue needed`}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Earnings */}
          <TabsContent value="earnings">
            {commissions.length === 0 ? (
              <div className="text-center py-16">
                <TrendingUp className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-semibold mb-2">No commissions yet</h3>
                <p className="text-muted-foreground text-sm">Commissions are credited after your referrals complete bookings or purchases.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {commissions.map((c: any) => (
                  <Card key={c.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm capitalize">{c.type.replace("_", " ")} #{c.entityId}</p>
                      <p className="text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleDateString("en-KE", { dateStyle: "medium" })}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-green-600">{ksh(c.amount)}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${
                        c.status === "cleared" ? "bg-green-100 text-green-700"
                        : c.status === "paid" ? "bg-blue-100 text-blue-700"
                        : c.status === "paused" ? "bg-yellow-100 text-yellow-700"
                        : "bg-gray-100 text-gray-600"
                      }`}>{c.status}</span>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Leaderboard */}
          <TabsContent value="leaderboard">
            <div className="space-y-3">
              {leaderboard.length === 0 && <p className="text-center text-muted-foreground py-12">No data yet</p>}
              {leaderboard.map((entry: any, i: number) => (
                <Card key={entry.userId} className={`p-4 flex items-center gap-4 ${i < 3 ? "border-accent/30" : ""}`}>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0 ${i === 0 ? "bg-yellow-100 text-yellow-600" : i === 1 ? "bg-gray-100 text-gray-600" : i === 2 ? "bg-amber-100 text-amber-600" : "bg-muted text-muted-foreground"}`}>
                    {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold">{entry.name}</p>
                    <p className="text-xs text-muted-foreground capitalize">{TIER_CONFIG[entry.partnerTier as keyof typeof TIER_CONFIG]?.label ?? entry.partnerTier}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-accent">{entry.referrals}</p>
                    <p className="text-xs text-muted-foreground">referrals</p>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Payouts */}
          <TabsContent value="payouts">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-semibold text-lg">Payout History</h3>
              {(stats?.balance ?? 0) >= 500 && (
                <Button size="sm" className="bg-accent text-white" onClick={() => setShowPayout(true)}>
                  <ArrowUpRight className="w-4 h-4 mr-1" /> Request Payout
                </Button>
              )}
            </div>
            {payouts.length === 0 ? (
              <p className="text-center text-muted-foreground py-12">No payouts yet. Minimum withdrawal is KSh 500.</p>
            ) : (
              <div className="space-y-3">
                {payouts.map((p: any) => (
                  <Card key={p.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="font-medium">{ksh(p.amount)}</p>
                      <p className="text-xs text-muted-foreground">{p.method.toUpperCase()} · {new Date(p.createdAt).toLocaleDateString("en-KE", { dateStyle: "medium" })}</p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                      p.status === "paid" ? "bg-green-100 text-green-700"
                      : p.status === "approved" ? "bg-blue-100 text-blue-700"
                      : p.status === "rejected" ? "bg-red-100 text-red-700"
                      : "bg-yellow-100 text-yellow-700"
                    }`}>{p.status}</span>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Payout modal */}
      {showPayout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold">Request Payout</h2>
            <p className="text-sm text-muted-foreground">Available balance: <strong className="text-foreground">{ksh(stats?.balance ?? 0)}</strong></p>
            <div>
              <Label>Amount (KSh)</Label>
              <Input className="mt-1" type="number" min="500" max={stats?.balance ?? 0} value={payoutAmount} onChange={e => setPayoutAmount(e.target.value)} placeholder="e.g. 1000" />
            </div>
            <div>
              <Label>Payment Method</Label>
              <div className="flex gap-3 mt-2">
                {(["mpesa", "bank"] as const).map(m => (
                  <button key={m} onClick={() => setPayoutMethod(m)} className={`flex-1 py-2.5 rounded-xl border-2 text-sm font-semibold capitalize transition-colors ${payoutMethod === m ? "border-accent text-accent bg-accent/5" : "border-border"}`}>{m === "mpesa" ? "📱 M-Pesa" : "🏦 Bank"}</button>
                ))}
              </div>
            </div>
            <div>
              <Label>{payoutMethod === "mpesa" ? "M-Pesa Number" : "Bank Account Details"}</Label>
              <Input className="mt-1" value={accountDetails} onChange={e => setAccountDetails(e.target.value)} placeholder={payoutMethod === "mpesa" ? "e.g. 0712345678" : "Bank name, Account no., Account name"} />
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowPayout(false)}>Cancel</Button>
              <Button
                className="flex-1 bg-accent text-white"
                disabled={payoutMutation.isPending || !payoutAmount || !accountDetails}
                onClick={() => payoutMutation.mutate({ amount: parseFloat(payoutAmount), method: payoutMethod, accountDetails })}
              >
                {payoutMutation.isPending ? "Submitting…" : "Submit Request"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
