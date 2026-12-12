import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Bell, ShoppingCart, Home, Car, ShoppingBag, LayoutDashboard, Shield, Store,
  CalendarCheck, Settings, LogOut, X, Menu, Sparkles, Wallet, ChevronRight, User,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import AffixLogoMark from "@/components/AffixLogoMark";
import { trpc } from "@/lib/trpc";
import { SocialLinksCompact } from "@/components/SocialLinks";

interface PremiumHeaderProps {
  title?: string;
  subtitle?: string;
  showHero?: boolean;
}

export default function PremiumHeader({ title, subtitle, showHero = false }: PremiumHeaderProps) {
  const { user, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [, setLocation] = useLocation();

  const { data: unreadData, refetch: refetchUnread } = trpc.user.getUnreadCount.useQuery(undefined, {
    enabled: !!user,
    refetchInterval: 30000,
  });
  const unreadCount = unreadData?.count ?? 0;

  const { data: notifications = [], refetch: refetchNotifications } = trpc.user.getNotifications.useQuery(undefined, {
    enabled: !!user && notifOpen,
  });

  const markAllRead = trpc.user.markAllNotificationsRead.useMutation({
    onSuccess: () => { refetchUnread(); refetchNotifications(); },
  });

  const { data: cartItems = [] } = trpc.cart.getItems.useQuery(undefined, { enabled: !!user });
  const cartCount = (cartItems as { quantity: number }[]).reduce((sum, item) => sum + item.quantity, 0);

  const handleLogout = async () => {
    setDrawerOpen(false);
    await logout();
    setLocation("/");
  };

  const close = () => setDrawerOpen(false);

  return (
    <>
      <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-border shadow-sm">
        <div className="container py-3 flex items-center justify-between gap-4">
          {/* Logo */}
          <Link href="/">
            <div className="flex flex-col items-start cursor-pointer hover:opacity-80 transition-opacity gap-0.5 flex-shrink-0">
              <AffixLogoMark height={36} />
              <span className="text-[9px] font-bold tracking-[0.25em] uppercase ml-0.5" style={{ color: "#E8460A" }}>Stay · Ride · Wear</span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-6">
            <a href="/stays" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5">
              <Home className="w-4 h-4" />Stays
            </a>
            <a href="/rides" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5">
              <Car className="w-4 h-4" />Rides
            </a>
            <a href="/match" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-accent" />Affix Match
            </a>
            <a href="/apparel" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4" />Royale Wear
            </a>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2">
            {user ? (
              <>
                {/* Cart */}
                <Link href="/cart">
                  <Button size="sm" variant="outline" className="relative border-accent text-accent hover:bg-accent/10 hidden md:flex">
                    <ShoppingCart className="w-4 h-4" />
                    {cartCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] bg-accent text-white text-[10px] rounded-full flex items-center justify-center font-bold px-1">
                        {cartCount > 99 ? "99+" : cartCount}
                      </span>
                    )}
                  </Button>
                </Link>

                {/* Notification bell */}
                <div className="relative hidden md:block">
                  <Button size="sm" variant="outline" className="relative" onClick={() => setNotifOpen(v => !v)}>
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-accent text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </Button>
                  {notifOpen && (
                    <div className="absolute right-0 top-full mt-2 w-80 bg-card border border-border rounded-xl shadow-xl py-0 z-50 overflow-hidden">
                      <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-muted/30">
                        <div>
                          <p className="text-sm font-semibold">Notifications</p>
                          <p className="text-xs text-muted-foreground">{unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}</p>
                        </div>
                        {unreadCount > 0 && (
                          <button onClick={() => markAllRead.mutate()} className="text-xs font-medium text-accent">Mark all read</button>
                        )}
                      </div>
                      <div className="max-h-64 overflow-y-auto">
                        {(notifications as any[]).length === 0 ? (
                          <div className="px-4 py-6 text-center">
                            <Bell className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
                            <p className="text-sm text-muted-foreground">{unreadCount > 0 ? `${unreadCount} unread` : "No notifications yet"}</p>
                          </div>
                        ) : (
                          (notifications as any[]).slice(0, 10).map((n: any) => (
                            <div key={n.id} className={`px-4 py-3 border-b border-border/50 last:border-0 ${!n.isRead ? "bg-accent/5" : ""}`}>
                              <p className="text-sm font-medium leading-snug">{n.title ?? n.message ?? "Notification"}</p>
                              {n.message && n.title && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>}
                              {n.createdAt && <p className="text-[10px] text-muted-foreground/60 mt-1">{new Date(n.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>}
                            </div>
                          ))
                        )}
                      </div>
                      <div className="px-4 py-3 border-t border-border bg-muted/20">
                        <a href="/dashboard" onClick={() => setNotifOpen(false)} className="flex items-center justify-center gap-1.5 text-xs font-semibold text-accent">
                          <LayoutDashboard className="w-3.5 h-3.5" />View all on Dashboard
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Desktop user avatar */}
                <a href="/dashboard" className="hidden md:flex items-center gap-2 hover:bg-muted px-2 py-1.5 rounded-lg transition-colors">
                  <div className="w-7 h-7 rounded-full bg-accent/10 flex items-center justify-center overflow-hidden">
                    {(user as any).profileImage
                      ? <img src={(user as any).profileImage} alt="" className="w-full h-full object-cover" />
                      : <span className="text-xs font-bold text-accent">{(user.name ?? "U")[0].toUpperCase()}</span>}
                  </div>
                  <span className="text-sm font-medium max-w-[80px] truncate">{user.name}</span>
                </a>
              </>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <a href={getLoginUrl()}><Button size="sm" variant="outline" className="font-semibold">Sign In</Button></a>
                <a href="/register"><Button size="sm" className="bg-accent text-white hover:bg-accent/90 font-semibold">Register</Button></a>
              </div>
            )}

            {/* Hamburger — always visible */}
            <button
              onClick={() => setDrawerOpen(true)}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Slide-in drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[100]">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/50" onClick={close} />

          {/* Drawer panel */}
          <div className="absolute right-0 top-0 h-full w-[300px] bg-background shadow-2xl flex flex-col overflow-y-auto">
            {/* Drawer header */}
            <div className="flex items-center justify-between p-4 border-b sticky top-0 bg-background z-10">
              <div className="flex flex-col gap-0.5">
                <AffixLogoMark height={28} />
                <span className="text-[8px] font-bold tracking-[0.2em] uppercase" style={{ color: "#E8460A" }}>Stay · Ride · Wear</span>
              </div>
              <button onClick={close} className="p-1.5 hover:bg-muted rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {user ? (
              <>
                {/* User profile */}
                <div className="px-4 py-3 border-b bg-muted/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center overflow-hidden flex-shrink-0">
                      {(user as any).profileImage
                        ? <img src={(user as any).profileImage} alt="" className="w-full h-full object-cover" />
                        : <span className="font-bold text-accent">{(user.name ?? "U")[0].toUpperCase()}</span>}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{user.name}</p>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-semibold capitalize ${user.role === "admin" ? "bg-red-100 text-red-700" : user.role === "host" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>{user.role}</span>
                    </div>
                  </div>
                </div>

                {/* Browse */}
                <div className="px-4 pt-4 pb-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Browse</p>
                  <DrawerLink href="/stays" icon={<Home className="w-4 h-4" />} label="Stays" onClick={close} />
                  <DrawerLink href="/rides" icon={<Car className="w-4 h-4" />} label="Rides" onClick={close} />
                  <DrawerLink href="/match" icon={<Sparkles className="w-4 h-4 text-accent" />} label="Affix Match" onClick={close} accent />
                  <DrawerLink href="/apparel" icon={<ShoppingBag className="w-4 h-4" />} label="Royale Wear" onClick={close} />
                  <DrawerLink href="/cart" icon={<ShoppingCart className="w-4 h-4" />} label="My Cart" badge={cartCount > 0 ? String(cartCount) : undefined} onClick={close} />
                </div>

                {/* My Account */}
                <div className="px-4 pt-2 pb-2 border-t">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 mt-2">My Account</p>
                  <DrawerLink href="/dashboard" icon={<LayoutDashboard className="w-4 h-4" />} label="Dashboard" onClick={() => { close(); setLocation("/dashboard"); }} />
                  <DrawerLink href="/dashboard?tab=bookings" icon={<CalendarCheck className="w-4 h-4" />} label="My Bookings" onClick={() => { close(); setLocation("/dashboard?tab=bookings"); }} />
                  <DrawerLink href="/dashboard?tab=stays" icon={<Home className="w-4 h-4" />} label="My Stays" onClick={() => { close(); setLocation("/dashboard?tab=stays"); }} />
                  <DrawerLink href="/dashboard?tab=rides" icon={<Car className="w-4 h-4" />} label="My Rides" onClick={() => { close(); setLocation("/dashboard?tab=rides"); }} />
                  <DrawerLink href="/dashboard?tab=orders" icon={<ShoppingBag className="w-4 h-4" />} label="My Orders" onClick={() => { close(); setLocation("/dashboard?tab=orders"); }} />
                  <DrawerLink href="/dashboard?tab=match" icon={<Sparkles className="w-4 h-4" />} label="Affix Match" onClick={() => { close(); setLocation("/dashboard?tab=match"); }} />
                  <DrawerLink href="/dashboard?tab=wallet" icon={<Wallet className="w-4 h-4" />} label="Payments & Wallet" onClick={() => { close(); setLocation("/dashboard?tab=wallet"); }} />
                </div>

                {/* Host / Admin */}
                {(user.role === "host" || user.role === "admin") && (
                  <div className="px-4 pt-2 pb-2 border-t">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 mt-2">Host</p>
                    <DrawerLink href="/host" icon={<Store className="w-4 h-4 text-purple-600" />} label="Host Dashboard" onClick={close} />
                    {user.role === "admin" && (
                      <DrawerLink href="/admin" icon={<Shield className="w-4 h-4 text-red-600" />} label="Admin Panel" onClick={close} />
                    )}
                  </div>
                )}

                {/* Follow Us */}
                <div className="px-4 pt-2 pb-2 border-t">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 mt-2">Follow Us</p>
                  <SocialLinksCompact />
                </div>

                {/* Settings & Logout */}
                <div className="px-4 pt-2 pb-4 border-t">
                  <DrawerLink href="/settings" icon={<Settings className="w-4 h-4" />} label="Settings" onClick={close} />
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors mt-1"
                  >
                    <LogOut className="w-4 h-4" />Sign Out
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="px-4 pt-4 pb-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Browse</p>
                  <DrawerLink href="/stays" icon={<Home className="w-4 h-4" />} label="Stays" onClick={close} />
                  <DrawerLink href="/rides" icon={<Car className="w-4 h-4" />} label="Rides" onClick={close} />
                  <DrawerLink href="/match" icon={<Sparkles className="w-4 h-4 text-accent" />} label="Affix Match" onClick={close} accent />
                  <DrawerLink href="/apparel" icon={<ShoppingBag className="w-4 h-4" />} label="Royale Wear" onClick={close} />
                </div>
                <div className="px-4 pt-2 pb-2 border-t">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 mt-2">Follow Us</p>
                  <SocialLinksCompact />
                </div>
                <div className="px-4 pt-2 pb-6 border-t space-y-2">
                  <a href={getLoginUrl()} onClick={close}><Button variant="outline" className="w-full">Sign In</Button></a>
                  <a href="/register" onClick={close}><Button className="w-full bg-accent text-white">Register</Button></a>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Click-outside close for notif */}
      {notifOpen && <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />}

      {/* Hero */}
      {showHero && title && (
        <div className="border-b border-border bg-gradient-to-br from-background to-muted/30">
          <div className="container py-12">
            <h1 className="text-5xl md:text-6xl font-bold mb-3 text-foreground">{title}</h1>
            {subtitle && <p className="text-lg text-muted-foreground max-w-2xl">{subtitle}</p>}
          </div>
        </div>
      )}
    </>
  );
}

function DrawerLink({ href, icon, label, badge, onClick, accent }: {
  href: string; icon: React.ReactNode; label: string;
  badge?: string; onClick: () => void; accent?: boolean;
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors mb-0.5 ${accent ? "text-accent hover:bg-accent/10" : "text-foreground hover:bg-muted"}`}
    >
      {icon}
      <span className="flex-1">{label}</span>
      {badge && <span className="bg-accent text-white text-xs font-bold px-1.5 py-0.5 rounded-full">{badge}</span>}
      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50" />
    </a>
  );
}
