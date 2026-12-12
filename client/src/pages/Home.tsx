import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Home as HomeIcon,
  Car,
  ShoppingBag,
  ArrowRight,
  MapPin,
  Calendar,
  Star,
  Check,
  Zap,
  Users,
  TrendingUp,
  Shield,
  Search,
  BookOpen,
  Sparkles,
  X,
  Gift,
} from "lucide-react";
import AffixLogoMark from "@/components/AffixLogoMark";
import { useState, useEffect } from "react";
import PremiumHeader from "@/components/PremiumHeader";
import { SocialLinksGrid, SocialIconRow } from "@/components/SocialLinks";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { useSeo } from "@/lib/seo";

const POPUP_SESSION_KEY = "affix_campaign_popup_seen";

function CampaignPopup() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  // Always query campaign status (publicProcedure — no auth needed)
  const { data } = trpc.referral.getCampaignActive.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    // Only show to logged-in users when campaign is active
    if (!user || !data?.isActive) return;
    // Use sessionStorage so it reappears each new browser session (new login)
    const seen = sessionStorage.getItem(POPUP_SESSION_KEY);
    if (!seen) setVisible(true);
  }, [user, data]);

  const dismiss = () => {
    sessionStorage.setItem(POPUP_SESSION_KEY, "1");
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-4 bg-black/50">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <button
          onClick={dismiss}
          className="absolute top-3 right-3 p-1.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors z-10"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="bg-gradient-to-br from-accent to-orange-600 px-6 pt-6 pb-8 text-white text-center">
          <Gift className="w-12 h-12 mx-auto mb-3 opacity-90" />
          <h2 className="text-2xl font-black mb-1">Referral Rewards are LIVE! 🚀</h2>
          <p className="text-white/90 text-sm">Earn 5% commission on every booking or order from people you refer.</p>
        </div>
        <div className="px-6 py-5">
          <ul className="space-y-3 mb-5">
            {[
              "Share your unique referral link",
              "Friends book stays, rides, or shop",
              "You earn 5% on every transaction",
              "Unlock partner tiers & bonuses",
            ].map((step, i) => (
              <li key={i} className="flex items-center gap-3 text-sm text-gray-700">
                <span className="w-6 h-6 rounded-full bg-accent/10 text-accent font-bold text-xs flex items-center justify-center flex-shrink-0">{i + 1}</span>
                {step}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <a href="/referrals" className="flex-1">
              <Button className="w-full bg-accent hover:bg-accent/90 text-white font-semibold">
                Learn More & Get Your Link
              </Button>
            </a>
            <Button variant="outline" onClick={dismiss} className="flex-shrink-0">
              Later
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const HOME_SCHEMA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://affixworld.com/#organization",
      "name": "Affix",
      "url": "https://affixworld.com",
      "logo": { "@type": "ImageObject", "url": "https://affixworld.com/affix-logo.png" },
      "description": "Kenya's premium lifestyle platform — furnished stays, car hire, and Royale Wear fashion.",
      "address": { "@type": "PostalAddress", "addressCountry": "KE", "addressLocality": "Nairobi" },
    },
    {
      "@type": "WebSite",
      "@id": "https://affixworld.com/#website",
      "url": "https://affixworld.com",
      "name": "Affix",
      "publisher": { "@id": "https://affixworld.com/#organization" },
      "potentialAction": {
        "@type": "SearchAction",
        "target": { "@type": "EntryPoint", "urlTemplate": "https://affixworld.com/stays?q={search_term_string}" },
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default function Home() {
  const { user } = useAuth();
  useSeo({
    title: "Premium Stays, Car Hire & Royale Wear Fashion",
    description: "Kenya's premium lifestyle platform — book furnished holiday homes in Nairobi, hire self-drive cars across Kenya, and shop Royale Wear fashion. Secure payments, instant confirmation.",
    keywords: "furnished stays Kenya, holiday homes Nairobi, car hire Kenya, self-drive rental, Royale Wear fashion, book apartment Nairobi, rent car Kenya, Affix",
    path: "/",
    schema: HOME_SCHEMA,
  });
  return (
    <div className="min-h-screen bg-background">
      <CampaignPopup />
      <PremiumHeader />

      {/* Hero Section */}
      <section className="py-20 md:py-32 bg-white">
        <div className="container">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 bg-accent/10 text-accent text-xs font-semibold px-3 py-1.5 rounded-full uppercase tracking-wider mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  Premium Lifestyle Platform
                </div>
                <h1 className="text-5xl md:text-6xl font-bold text-foreground leading-tight" style={{fontFamily:"'Montserrat',sans-serif"}}>
                  Your Premium <span style={{color:"#E8460A"}}>Lifestyle</span> Awaits
                </h1>
                <p className="text-xl text-muted-foreground">
                  Discover luxury furnished stays, premium car rentals, and exclusive Royale Wear—all curated for the discerning traveler.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                <Link href="/stays">
                  <Button size="lg" className="bg-accent text-white hover:bg-accent/90 w-full sm:w-auto shadow-lg shadow-accent/25">
                    Explore Stays <ArrowRight className="ml-2 w-5 h-5" />
                  </Button>
                </Link>
                <Link href="/rides">
                  <Button size="lg" variant="outline" className="border-2 border-accent text-accent hover:bg-accent/5 w-full sm:w-auto">
                    Browse Vehicles
                  </Button>
                </Link>
                <Link href="/apparel">
                  <Button size="lg" variant="outline" className="border-2 border-foreground text-foreground hover:bg-foreground/5 w-full sm:w-auto">
                    Shop Royale Wear
                  </Button>
                </Link>
              </div>

              <div className="flex items-center gap-8 pt-4">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 bg-accent/10 rounded-full flex items-center justify-center">
                    <Check className="w-5 h-5 text-accent" />
                  </div>
                  <span className="text-sm font-medium text-foreground">Verified Properties</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 bg-accent/10 rounded-full flex items-center justify-center">
                    <Zap className="w-5 h-5 text-accent" />
                  </div>
                  <span className="text-sm font-medium text-foreground">Instant Booking</span>
                </div>
              </div>
            </div>

            <div className="relative h-auto min-h-96 flex flex-col gap-4">
              {/* Stat Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm hover-lift">
                  <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center mb-3">
                    <HomeIcon className="w-5 h-5 text-accent" />
                  </div>
                  <p className="text-3xl font-bold text-foreground">500+</p>
                  <p className="text-sm text-muted-foreground mt-1">Luxury Stays</p>
                </div>
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm hover-lift">
                  <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center mb-3">
                    <Car className="w-5 h-5 text-accent" />
                  </div>
                  <p className="text-3xl font-bold text-foreground">200+</p>
                  <p className="text-sm text-muted-foreground mt-1">Premium Vehicles</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm hover-lift">
                  <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center mb-3">
                    <Users className="w-5 h-5 text-accent" />
                  </div>
                  <p className="text-3xl font-bold text-foreground">12k+</p>
                  <p className="text-sm text-muted-foreground mt-1">Happy Guests</p>
                </div>
              </div>
              {/* Trust badge */}
              <div className="bg-gradient-to-r from-accent/10 to-accent/5 border border-accent/20 rounded-2xl p-5 flex items-center gap-4">
                <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center flex-shrink-0">
                  <Shield className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Secure Escrow Payments</p>
                  <p className="text-xs text-muted-foreground">Your payment is held safely until check-in is confirmed</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Circles — Glovo-style */}
      <section className="py-20 md:py-28 bg-muted/20">
        <div className="container">
          <div className="text-center mb-14">
            <h2 className="text-4xl md:text-5xl font-bold mb-3" style={{fontFamily:"'Montserrat',sans-serif"}}>
              What are you <span style={{color:"#E8460A"}}>looking for?</span>
            </h2>
            <p className="text-lg text-muted-foreground">Premium experiences, all in one place</p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-12 md:gap-20">
            {/* Stays Circle */}
            <Link href="/stays">
              <div className="group flex flex-col items-center gap-4 cursor-pointer">
                <div
                  className="w-44 h-44 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:shadow-2xl group-hover:ring-4 group-hover:ring-orange-300/60"
                  style={{
                    background: "linear-gradient(135deg, #E8460A 0%, #FF7043 50%, #FFAB40 100%)",
                    boxShadow: "0 8px 32px rgba(232,70,10,0.35)",
                  }}
                >
                  <HomeIcon className="w-20 h-20 text-white drop-shadow-lg" strokeWidth={1.5} />
                </div>
                <div className="text-center">
                  <p className="text-xl font-bold text-foreground tracking-tight">Stays</p>
                  <p className="text-sm text-muted-foreground mt-0.5">Luxury furnished homes</p>
                </div>
              </div>
            </Link>

            {/* Rides Circle */}
            <Link href="/rides">
              <div className="group flex flex-col items-center gap-4 cursor-pointer">
                <div
                  className="w-44 h-44 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:shadow-2xl group-hover:ring-4 group-hover:ring-slate-400/60"
                  style={{
                    background: "linear-gradient(135deg, #1a1a2e 0%, #2d2d44 50%, #444466 100%)",
                    boxShadow: "0 8px 32px rgba(30,30,60,0.45)",
                  }}
                >
                  <Car className="w-20 h-20 text-white drop-shadow-lg" strokeWidth={1.5} />
                </div>
                <div className="text-center">
                  <p className="text-xl font-bold text-foreground tracking-tight">Rides</p>
                  <p className="text-sm text-muted-foreground mt-0.5">Premium car rentals</p>
                </div>
              </div>
            </Link>

            {/* Royale Wear Circle */}
            <Link href="/apparel">
              <div className="group flex flex-col items-center gap-4 cursor-pointer">
                <div
                  className="w-44 h-44 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-hover:shadow-2xl group-hover:ring-4 group-hover:ring-purple-400/60"
                  style={{
                    background: "linear-gradient(135deg, #4a0072 0%, #7b2fbe 50%, #c89b3c 100%)",
                    boxShadow: "0 8px 32px rgba(100,30,180,0.40)",
                  }}
                >
                  <ShoppingBag className="w-20 h-20 text-white drop-shadow-lg" strokeWidth={1.5} />
                </div>
                <div className="text-center">
                  <p className="text-xl font-bold text-foreground tracking-tight">Royale Wear</p>
                  <p className="text-sm text-muted-foreground mt-0.5">Exclusive fashion collection</p>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 md:py-28 bg-white">
        <div className="container">
          <div className="text-center mb-14">
            <h2 className="text-4xl md:text-5xl font-bold mb-3" style={{fontFamily:"'Montserrat',sans-serif"}}>
              How It <span style={{color:"#E8460A"}}>Works</span>
            </h2>
            <p className="text-lg text-muted-foreground">Three simple steps to your perfect experience</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 relative">
            {/* Connector line (desktop) */}
            <div className="hidden md:block absolute top-10 left-1/4 right-1/4 h-px bg-gradient-to-r from-accent/20 via-accent/60 to-accent/20" style={{top:"2.5rem"}} />

            {[
              {
                icon: Search,
                step: "01",
                title: "Search",
                desc: "Browse our curated collection of luxury stays, premium vehicles, and exclusive apparel.",
                color: "#E8460A",
              },
              {
                icon: BookOpen,
                step: "02",
                title: "Book",
                desc: "Reserve instantly with secure escrow payments — your funds are protected until check-in.",
                color: "#E8460A",
              },
              {
                icon: Sparkles,
                step: "03",
                title: "Experience",
                desc: "Enjoy a seamless premium experience with 24/7 support and verified quality every step of the way.",
                color: "#E8460A",
              },
            ].map((item, idx) => (
              <div key={idx} className="relative flex flex-col items-center text-center group">
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center mb-6 shadow-lg group-hover:scale-105 transition-transform duration-200 z-10"
                  style={{background: `linear-gradient(135deg, ${item.color}22 0%, ${item.color}44 100%)`, border: `2px solid ${item.color}40`}}
                >
                  <item.icon className="w-9 h-9" style={{color: item.color}} />
                </div>
                <span className="text-xs font-black tracking-widest uppercase mb-2" style={{color: item.color}}>{item.step}</span>
                <h3 className="text-2xl font-bold text-foreground mb-3">{item.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed max-w-xs">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 md:py-28 bg-muted/30">
        <div className="container">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold mb-4">Why Choose Affix</h2>
            <p className="text-lg text-muted-foreground">Premium service, curated experiences, and uncompromising quality</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { icon: Check, title: "Verified Properties", desc: "All listings are verified and curated" },
              { icon: Zap, title: "Instant Booking", desc: "Book instantly with secure payment" },
              { icon: Star, title: "Premium Quality", desc: "Only the finest selections" },
              { icon: Calendar, title: "Flexible Dates", desc: "Adjust your plans anytime" },
            ].map((feature, idx) => (
              <Card key={idx} className="card-premium p-8 text-center hover-lift">
                <feature.icon className="w-12 h-12 text-accent mx-auto mb-4" />
                <h4 className="text-lg font-semibold mb-2">{feature.title}</h4>
                <p className="text-sm text-muted-foreground">{feature.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 md:py-28">
        <div className="container">
          <div className="bg-gradient-to-r from-accent/10 to-accent/5 rounded-3xl p-12 md:p-16 border border-accent/20">
            <div className="max-w-2xl mx-auto text-center space-y-8">
              <div>
                <h2 className="text-4xl md:text-5xl font-bold mb-4">Ready to Elevate Your Lifestyle?</h2>
                <p className="text-lg text-muted-foreground">
                  Join thousands of discerning travelers who trust Affix for their premium lifestyle needs.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link href="/stays">
                  <Button size="lg" className="bg-accent text-white hover:bg-accent/90">
                    Start Exploring
                  </Button>
                </Link>
                {!user && (
                  <a href={getLoginUrl()}>
                    <Button size="lg" variant="outline" className="border-2 border-accent text-accent hover:bg-accent/5">
                      Create Account
                    </Button>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border bg-muted/20 py-12">
        <div className="container">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex flex-col items-start mb-4 gap-0.5">
                <AffixLogoMark height={32} />
                <span className="text-[8px] font-bold tracking-[0.25em] uppercase" style={{color:"#E8460A"}}>Stay · Ride · Wear</span>
              </div>
              <p className="text-sm text-muted-foreground mb-4">Premium lifestyle platform for discerning travelers.</p>
              <a href="https://wa.me/+254797648396" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-[#25D366] hover:opacity-80 transition-opacity">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
                +254 797 648396
              </a>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Explore</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="/stays" className="hover:text-foreground transition-colors">Stays</a></li>
                <li><a href="/rides" className="hover:text-foreground transition-colors">Rides</a></li>
                <li><a href="/apparel" className="hover:text-foreground transition-colors">Royale Wear</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Company</h4>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li><a href="#" className="hover:text-foreground transition-colors">About</a></li>
                <li><a href="https://wa.me/+254797648396" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Contact</a></li>
                <li><a href="https://wa.me/+254797648396" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Support</a></li>
                <li><a href="/terms" className="hover:text-foreground transition-colors">Terms & Conditions</a></li>
                <li><a href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</a></li>
                <li><a href="/refund" className="hover:text-foreground transition-colors">Refund Policy</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4">Follow Us</h4>
              <SocialLinksGrid />
            </div>
          </div>

          <div className="border-t border-border pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">© 2026 Affix. All rights reserved.</p>
            <SocialIconRow />
          </div>
        </div>
      </footer>
    </div>
  );
}
