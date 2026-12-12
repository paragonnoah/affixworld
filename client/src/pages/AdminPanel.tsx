import { bookingPricing } from "@shared/bookingPricing";
import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Users,
  Home,
  ShoppingBag,
  TrendingUp,
  CheckCircle,
  XCircle,
  Plus,
  Trash2,
  Eye,
  Pencil,
  X,
  ToggleLeft,
  ToggleRight,
  MapPin,
  Truck,
  Store,
  Package,
  Car,
  Unlock,
  DollarSign,
  BarChart2,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Menu,
  Gift,
  Zap,
  Trophy,
  Mail,
  Send,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Phone,
  Video,
  Search,
  ReceiptText,
  ServerCog,
} from "lucide-react";
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  Area,
  AreaChart,
} from "recharts";
import { ImageUploader } from "@/components/ImageUploader";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { WhatsAppCallManager } from "@/components/WhatsAppCall";
import { ksh, imgProxy } from "@/lib/currency";
import AffixLogoMark from "@/components/AffixLogoMark";
import AdminPos from "@/components/AdminPos";
import InfrastructurePanel from "@/components/InfrastructurePanel";

const CATEGORIES = [
  "Hoodies",
  "Tops",
  "Bottoms",
  "Outerwear",
  "Accessories",
  "Dresses",
  "Suits",
  "Shorts",
  "T-Shirts",
  "Sweatshirts",
  "Caps",
];
// Mirrors the vehicle types hosts choose from when listing their own rides (HostDashboard) —
// kept identical here so admin-created listings classify the same way as host-created ones.
const VEHICLE_TYPES = [
  { value: "Small Car", label: "Small Car — Demio, Vitz, Note" },
  { value: "Sedan", label: "Sedan — Premio, Allion, Axela" },
  { value: "Mini Van", label: "Mini Van — Hiace, Noah, Voxy" },
  { value: "Luxury Van", label: "Luxury Van — Alphard, Vellfire" },
  { value: "Mini SUV", label: "Mini SUV — Harrier, CX5, X-Trail, Rav4" },
  { value: "SUV", label: "SUV — Prado" },
  { value: "Luxury SUV", label: "Luxury SUV — V8, Range Rover, GLE, G-Wagon" },
  { value: "4x4", label: "4x4 — Ranger, Hilux, D-Max" },
  { value: "Bus", label: "Bus — Rosa, Coaster" },
  { value: "Mini Bus", label: "Mini Bus — Matatu (14-seater)" },
  { value: "Luxury", label: "Luxury — E-Class, S-Class, 7 Series" },
  {
    value: "Tours and Safari",
    label: "Tours and Safari — Land Cruiser, Defender",
  },
];
const GENDER_OPTIONS = [
  { value: "unisex", label: "Unisex" },
  { value: "male", label: "Men" },
  { value: "female", label: "Women" },
  { value: "kids", label: "Kids" },
] as const;

// Kids' clothing is sized by age range rather than letter sizes — these presets are
// swapped in automatically when Gender is set to Kids (and back when set away from Kids),
// so long as the sizes field still holds a preset rather than something the admin typed.
const ADULT_SIZES_PRESET = "XS,S,M,L,XL,XXL";
const KIDS_SIZES_PRESET = "2-3Y,4-5Y,6-7Y,8-9Y,10-11Y,12-13Y";
const sizesPresetForGender = (gender: string) =>
  gender === "kids" ? KIDS_SIZES_PRESET : ADULT_SIZES_PRESET;

const EXPENSE_CATEGORIES = [
  "Salaries & Wages",
  "Fuel & Transport",
  "Marketing & Ads",
  "Marketing & Referrals",
  "Utilities",
  "Rent & Premises",
  "Equipment & Tech",
  "Maintenance",
  "Packaging",
  "Other",
];

type ApparelProduct = {
  id: number;
  name: string;
  description?: string | null;
  category: string;
  price: string;
  status: string;
  gender: string;
  inventory: number;
  productionCost?: string | null;
  sizes?: unknown;
  colors?: unknown;
  photos?: unknown;
};

const EMPTY_FORM = {
  name: "",
  description: "",
  category: "Tops",
  gender: "unisex" as "male" | "female" | "kids" | "unisex",
  type: "item" as "set" | "item",
  collectionId: "",
  sku: "",
  price: "",
  discountPercent: "",
  inventory: "10",
  productionCost: "",
  sizesInput: "XS,S,M,L,XL,XXL",
  colorsInput: "",
  photos: [] as string[],
  status: "active" as "active" | "draft" | "inactive",
};

const EMPTY_COL_FORM = {
  name: "",
  description: "",
  coverImages: [] as string[],
  status: "active" as "active" | "draft" | "inactive",
};

// ── AnalyticsPanel ─────────────────────────────────────────────────────────
type AnalyticsPeriod = "day" | "week" | "month" | "year" | "5years";

const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  day: "Today",
  week: "Last 7 Days",
  month: "This Month",
  year: "This Year",
  "5years": "5-Year View",
};

function fmtTrendLabel(lbl: string): string {
  if (/^\d{4}$/.test(lbl)) return lbl;
  if (/^\d{4}-\d{2}$/.test(lbl)) {
    const [y, m] = lbl.split("-");
    return new Date(Number(y), Number(m) - 1).toLocaleString("default", {
      month: "short",
      year: "2-digit",
    });
  }
  if (/^\d{4}-\d{2}-W\d$/.test(lbl)) return `Wk ${lbl.split("-W")[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(lbl))
    return new Date(lbl + "T12:00:00Z").toLocaleDateString("default", {
      month: "short",
      day: "numeric",
    });
  return lbl;
}

function TooltipFormatter(value: number, name: string) {
  return [`KSh ${value.toLocaleString()}`, name];
}

function YAxisFormatter(v: number) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
  return String(v);
}

function AnalyticsPanel() {
  const utils = trpc.useUtils();
  const [period, setPeriod] = useState<AnalyticsPeriod>("month");
  const [expForm, setExpForm] = useState({
    category: EXPENSE_CATEGORIES[0],
    description: "",
    amount: "",
    date: new Date().toISOString().split("T")[0],
  });

  const { data: raw, isLoading } = trpc.admin.getAnalytics.useQuery({ period });
  const analytics = raw as any;

  const invalidate = () => utils.admin.getAnalytics.invalidate();

  const createExpense = trpc.admin.createExpense.useMutation({
    onSuccess: () => {
      toast.success("Expense recorded");
      invalidate();
      setExpForm(f => ({ ...f, amount: "", description: "" }));
    },
    onError: e => toast.error(e.message),
  });
  const deleteExpense = trpc.admin.deleteExpense.useMutation({
    onSuccess: () => {
      toast.success("Expense removed");
      invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const kn = (n: number) => `KSh ${Math.abs(Math.round(n)).toLocaleString()}`;

  const NetIcon = ({ v }: { v: number }) =>
    v > 0 ? (
      <ArrowUpRight className="w-4 h-4 text-green-600" />
    ) : v < 0 ? (
      <ArrowDownRight className="w-4 h-4 text-red-600" />
    ) : (
      <Minus className="w-4 h-4 text-muted-foreground" />
    );

  // Build Recharts data
  const trend: any[] = analytics?.trend ?? [];
  const chartData = trend.map((t: any) => ({
    name: fmtTrendLabel(t.label),
    Stays: t.staysCommission,
    Rides: t.ridesCommission,
    Wear: Math.max(t.wearProfit, 0),
    Expenses: t.expenses,
    "Net Profit": t.net,
  }));

  // 5-year summary row for YOY cards
  const yoyCards =
    period === "5years"
      ? trend.map((t: any) => ({
          year: t.label,
          income: t.staysCommission + t.ridesCommission + t.wearProfit,
          expenses: t.expenses,
          net: t.net,
        }))
      : [];

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
        <BarChart2 className="w-10 h-10 animate-pulse" />
        <p className="text-sm">Loading analytics…</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Period selector */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-muted-foreground">
          Period:
        </span>
        {(Object.keys(PERIOD_LABELS) as AnalyticsPeriod[]).map(p => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all border ${period === p ? "bg-accent text-white border-accent shadow-sm" : "border-border hover:bg-muted"}`}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {/* KPI Summary */}
      {analytics && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: "Gross Merchandise Value",
                value: analytics.summary.totalGmv,
                sub: "all transactions processed",
                color: "text-blue-600",
                bg: "bg-blue-50",
                border: "border-l-blue-500",
              },
              {
                label: "Affix Revenue",
                value: analytics.summary.totalIncome,
                sub: `${kn(analytics.summary.totalCommission)} commission + ${kn(analytics.summary.wearGrossProfit)} wear profit`,
                color: "text-purple-600",
                bg: "bg-purple-50",
                border: "border-l-purple-500",
              },
              {
                label: "Total Expenses",
                value: analytics.summary.totalExpenses,
                sub: `${analytics.expensesByCategory?.length ?? 0} categories`,
                color: "text-orange-600",
                bg: "bg-orange-50",
                border: "border-l-orange-500",
              },
              {
                label: "Net Profit",
                value: analytics.summary.netProfit,
                sub:
                  analytics.summary.netProfit >= 0
                    ? "Profitable period"
                    : "Loss — review expenses",
                color:
                  analytics.summary.netProfit >= 0
                    ? "text-green-600"
                    : "text-red-600",
                bg:
                  analytics.summary.netProfit >= 0
                    ? "bg-green-50"
                    : "bg-red-50",
                border:
                  analytics.summary.netProfit >= 0
                    ? "border-l-green-500"
                    : "border-l-red-500",
              },
            ].map(s => (
              <Card
                key={s.label}
                className={`p-5 border-l-4 ${s.bg} ${s.border}`}
              >
                <p
                  className={`text-[11px] font-semibold uppercase tracking-wider mb-2 ${s.color}`}
                >
                  {s.label}
                </p>
                <div className="flex items-center gap-1 mb-1">
                  <NetIcon
                    v={s.label === "Total Expenses" ? -s.value : s.value}
                  />
                  <p className={`text-2xl font-bold ${s.color}`}>
                    {kn(s.value)}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground leading-snug">
                  {s.sub}
                </p>
              </Card>
            ))}
          </div>

          {/* Year-over-year summary for 5-year view */}
          {period === "5years" && yoyCards.length > 0 && (
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-4 text-muted-foreground uppercase tracking-wider">
                Year-over-Year Comparison
              </h3>
              <div className="grid grid-cols-5 gap-3">
                {yoyCards.map((y: any) => (
                  <div
                    key={y.year}
                    className={`rounded-xl p-4 text-center ${y.net >= 0 ? "bg-green-50 border border-green-200" : "bg-red-50 border border-red-200"}`}
                  >
                    <p className="text-xs font-bold text-muted-foreground mb-2">
                      {y.year}
                    </p>
                    <p className="text-sm font-semibold text-foreground">
                      {kn(y.income)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">revenue</p>
                    <div className="my-1.5 border-t border-dashed" />
                    <p className="text-[11px] text-red-500">
                      −{kn(y.expenses)}
                    </p>
                    <p
                      className={`text-sm font-bold mt-1 ${y.net >= 0 ? "text-green-600" : "text-red-600"}`}
                    >
                      {y.net >= 0 ? "+" : ""}
                      {kn(y.net)}
                    </p>
                    <p
                      className={`text-[10px] font-medium ${y.net >= 0 ? "text-green-500" : "text-red-500"}`}
                    >
                      {y.net >= 0 ? "profit" : "loss"}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Vertical breakdown */}
          <div className="grid md:grid-cols-3 gap-4">
            <Card className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center">
                  <Home className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-semibold">Stays</p>
                  <p className="text-xs text-muted-foreground">
                    {analytics.stays.bookingCount} bookings
                  </p>
                </div>
              </div>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total GMV</span>
                  <span className="font-semibold">
                    {kn(analytics.stays.gmv)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Client Fee (5%)</span>
                  <span className="text-green-600 font-medium">
                    +{kn(analytics.stays.clientFees)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Host Fee (10%)</span>
                  <span className="text-green-600 font-medium">
                    +{kn(analytics.stays.hostFees)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Markup</span>
                  <span className="text-green-600 font-medium">
                    +{kn(analytics.stays.markup)}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2.5">
                  <span className="font-medium">Total Commission</span>
                  <span className="font-bold text-blue-600">
                    {kn(analytics.stays.commission)}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 flex items-center justify-center">
                  <Car className="w-5 h-5 text-indigo-600" />
                </div>
                <div>
                  <p className="font-semibold">Rides</p>
                  <p className="text-xs text-muted-foreground">
                    {analytics.rides.bookingCount} bookings
                  </p>
                </div>
              </div>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total GMV</span>
                  <span className="font-semibold">
                    {kn(analytics.rides.gmv)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Client Fee (5%)</span>
                  <span className="text-green-600 font-medium">
                    +{kn(analytics.rides.clientFees)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Host Fee (10%)</span>
                  <span className="text-green-600 font-medium">
                    +{kn(analytics.rides.hostFees)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Markup</span>
                  <span className="text-green-600 font-medium">
                    +{kn(analytics.rides.markup)}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2.5">
                  <span className="font-medium">Total Commission</span>
                  <span className="font-bold text-indigo-600">
                    {kn(analytics.rides.commission)}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-9 h-9 rounded-xl bg-purple-100 flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <p className="font-semibold">Royale Wear</p>
                  <p className="text-xs text-muted-foreground">
                    {analytics.wear.orderCount} orders
                  </p>
                </div>
              </div>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Sales Revenue</span>
                  <span className="font-semibold">
                    {kn(analytics.wear.revenue)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Production Cost (COGS)
                  </span>
                  <span className="text-red-600 font-medium">
                    −{kn(analytics.wear.cogs)}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2.5">
                  <span className="font-medium">Gross Profit</span>
                  <span
                    className={`font-bold ${analytics.wear.grossProfit >= 0 ? "text-purple-600" : "text-red-600"}`}
                  >
                    {kn(analytics.wear.grossProfit)}
                  </span>
                </div>
                {analytics.wear.revenue > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground text-xs">
                      Margin
                    </span>
                    <span className="text-xs font-semibold">
                      {Math.round(
                        (analytics.wear.grossProfit / analytics.wear.revenue) *
                          100
                      )}
                      %
                    </span>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* ── Main ComposedChart ── */}
          {chartData.length > 0 && (
            <Card className="p-6">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h3 className="font-semibold flex items-center gap-2">
                    <BarChart2 className="w-4 h-4 text-accent" />
                    Revenue vs Expenses
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Stacked income (stays · rides · wear) against expenses, with
                    net profit line
                  </p>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart
                  data={chartData}
                  margin={{ top: 4, right: 24, bottom: 0, left: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#f0f0f0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={YAxisFormatter}
                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip
                    formatter={TooltipFormatter}
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid #e5e7eb",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
                      fontSize: 12,
                    }}
                    labelStyle={{ fontWeight: 600, marginBottom: 4 }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                  />
                  <ReferenceLine y={0} stroke="#d1d5db" strokeWidth={1} />
                  <Bar dataKey="Stays" stackId="income" fill="#3b82f6" />
                  <Bar dataKey="Rides" stackId="income" fill="#6366f1" />
                  <Bar
                    dataKey="Wear"
                    stackId="income"
                    fill="#a855f7"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="Expenses"
                    fill="#f87171"
                    radius={[4, 4, 0, 0]}
                    opacity={0.85}
                  />
                  <Line
                    type="monotone"
                    dataKey="Net Profit"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{
                      r: 4,
                      fill: "#10b981",
                      strokeWidth: 2,
                      stroke: "#fff",
                    }}
                    activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </Card>
          )}

          {/* ── Net Profit Area Chart ── */}
          {chartData.length > 1 && (
            <Card className="p-6">
              <div className="mb-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-green-600" />
                  Net Profit Trend
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  How profitability is moving across the period
                </p>
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart
                  data={chartData}
                  margin={{ top: 4, right: 24, bottom: 0, left: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="netGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#10b981"
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor="#10b981"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                    <linearGradient
                      id="netLossGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#ef4444"
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor="#ef4444"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#f0f0f0"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={YAxisFormatter}
                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                    axisLine={false}
                    tickLine={false}
                    width={48}
                  />
                  <Tooltip
                    formatter={TooltipFormatter}
                    contentStyle={{
                      borderRadius: 10,
                      border: "1px solid #e5e7eb",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.08)",
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine
                    y={0}
                    stroke="#d1d5db"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <Area
                    type="monotone"
                    dataKey="Net Profit"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#netGradient)"
                    dot={{
                      r: 4,
                      fill: "#10b981",
                      strokeWidth: 2,
                      stroke: "#fff",
                    }}
                    activeDot={{ r: 6 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Card>
          )}

          {/* Expenses section */}
          <div className="grid lg:grid-cols-5 gap-6">
            {/* Add expense form */}
            <Card className="card-premium p-5 lg:col-span-2">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <Plus className="w-4 h-4 text-accent" />
                Record Expense
              </h3>
              <div className="space-y-3">
                <div>
                  <Label className="text-xs">Category</Label>
                  <select
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={expForm.category}
                    onChange={e =>
                      setExpForm(f => ({ ...f, category: e.target.value }))
                    }
                  >
                    {EXPENSE_CATEGORIES.map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label className="text-xs">Description (optional)</Label>
                  <Input
                    className="mt-1 text-sm"
                    placeholder="e.g. April driver salaries"
                    value={expForm.description}
                    onChange={e =>
                      setExpForm(f => ({ ...f, description: e.target.value }))
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Amount (KSh)</Label>
                    <Input
                      className="mt-1 text-sm"
                      type="number"
                      min="1"
                      placeholder="5000"
                      value={expForm.amount}
                      onChange={e =>
                        setExpForm(f => ({ ...f, amount: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Date</Label>
                    <Input
                      className="mt-1 text-sm"
                      type="date"
                      value={expForm.date}
                      onChange={e =>
                        setExpForm(f => ({ ...f, date: e.target.value }))
                      }
                    />
                  </div>
                </div>
                <Button
                  className="w-full bg-accent text-white hover:bg-accent/90"
                  disabled={!expForm.amount || createExpense.isPending}
                  onClick={() =>
                    createExpense.mutate({
                      category: expForm.category,
                      description: expForm.description || undefined,
                      amount: parseFloat(expForm.amount),
                      date: expForm.date,
                    })
                  }
                >
                  {createExpense.isPending ? "Saving…" : "Save Expense"}
                </Button>
              </div>

              {/* Referral commission auto-note */}
              <div className="mt-4 p-3 bg-purple-50 border border-purple-200 rounded-lg text-xs text-purple-800 flex items-start gap-2">
                <Gift className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Referral commissions</strong> paid out are
                  automatically tracked as a <em>Marketing &amp; Referrals</em>{" "}
                  expense in this period's totals. Use the category above to
                  record any additional referral-related spend.
                </span>
              </div>

              {/* Category breakdown */}
              {analytics.expensesByCategory?.length > 0 && (
                <div className="mt-4 pt-4 border-t">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                    By Category
                  </p>
                  <div className="space-y-2">
                    {analytics.expensesByCategory.map((c: any) => {
                      const pct =
                        analytics.summary.totalExpenses > 0
                          ? Math.round(
                              (c.total / analytics.summary.totalExpenses) * 100
                            )
                          : 0;
                      const isReferral = c.category === "Marketing & Referrals";
                      return (
                        <div key={c.category}>
                          <div className="flex justify-between text-xs mb-0.5">
                            <span
                              className={`${isReferral ? "text-purple-700 font-medium" : "text-muted-foreground"}`}
                            >
                              {isReferral && "🎁 "}
                              {c.category}
                              {isReferral && " (auto)"}
                            </span>
                            <span className="font-semibold">
                              {kn(c.total)}{" "}
                              <span className="text-muted-foreground font-normal">
                                ({pct}%)
                              </span>
                            </span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isReferral ? "bg-purple-400" : "bg-orange-400"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>

            {/* Expense list */}
            <div className="lg:col-span-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold">
                  Expenses in Period{" "}
                  <span className="text-muted-foreground font-normal text-sm">
                    ({analytics.expenses?.length ?? 0})
                  </span>
                </h3>
                <span className="text-sm font-bold text-orange-600">
                  −{kn(analytics.summary.totalExpenses)}
                </span>
              </div>
              {(!analytics.expenses || analytics.expenses.length === 0) && (
                <Card className="card-premium p-8 text-center text-muted-foreground text-sm">
                  No expenses recorded for this period.
                </Card>
              )}
              <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                {(analytics.expenses ?? []).map((e: any) => (
                  <Card
                    key={e.id}
                    className="card-premium p-4 flex items-start justify-between gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-semibold">
                          {e.category}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {e.date}
                        </span>
                      </div>
                      {e.description && (
                        <p className="text-sm text-muted-foreground truncate">
                          {e.description}
                        </p>
                      )}
                      <p className="text-base font-bold mt-0.5">
                        −{kn(e.amount)}
                      </p>
                    </div>
                    <button
                      className="text-muted-foreground hover:text-destructive transition-colors p-1 flex-shrink-0"
                      onClick={() => {
                        if (confirm("Delete this expense?"))
                          deleteExpense.mutate({ id: e.id });
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function parseJsonArr(v: unknown): string[] {
  if (Array.isArray(v)) return v as string[];
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return [];
    }
  }
  return [];
}

function safeKsh(v: unknown): string {
  try {
    return `KSh ${parseFloat(String(v)).toLocaleString("en-KE")}`;
  } catch {
    return "KSh —";
  }
}

function AdminListingCard({
  item,
  type,
  onStatusChange,
  onDelete,
}: {
  item: any;
  type: "stay" | "ride";
  onStatusChange: (status: string) => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState("");
  const isStay = type === "stay";
  const photos = parseJsonArr(item.photos);
  const price = isStay ? item.pricePerNight : item.pricePerDay;
  const priceSuffix = isStay ? "/night" : "/day";
  const [minimumInput, setMinimumInput] = useState(
    String(item.minimumBookingDays ?? 1)
  );
  useEffect(
    () => setMinimumInput(String(item.minimumBookingDays ?? 1)),
    [item.minimumBookingDays]
  );
  const minimumValid =
    Number.isInteger(Number(minimumInput)) &&
    Number(minimumInput) >= 1 &&
    Number(minimumInput) <= 365;
  const [markupInput, setMarkupInput] = useState(
    String(item.platformMarkup ?? "0")
  );
  useEffect(
    () => setMarkupInput(String(item.platformMarkup ?? "0")),
    [item.platformMarkup]
  );
  const utils = trpc.useUtils();
  const savedMarkup = () => {
    toast.success("Listing price updated");
    utils.admin.getAllStays.invalidate();
    utils.admin.getAllRides.invalidate();
    utils.stays.invalidate();
    utils.rides.invalidate();
  };
  const saveStayMarkup = trpc.admin.updateStay.useMutation({
    onSuccess: savedMarkup,
    onError: e => toast.error(e.message),
  });
  const saveRideMarkup = trpc.admin.updateRide.useMutation({
    onSuccess: savedMarkup,
    onError: e => toast.error(e.message),
  });
  const markupValid =
    markupInput.trim() !== "" &&
    Number.isFinite(Number(markupInput)) &&
    Number(markupInput) >= 0 &&
    Number(markupInput) <= 9999999;
  const preview = bookingPricing(price || 0, markupValid ? markupInput : 0);

  const notifyMutation = trpc.admin.notifyHost.useMutation({
    onSuccess: () => {
      toast.success("Message sent to host");
      setNotifyOpen(false);
      setNotifyMsg("");
    },
    onError: e => toast.error(e.message),
  });

  return (
    <Card className="card-premium p-5">
      <div className="flex items-start gap-4">
        {/* Thumbnail */}
        <div className="w-20 h-16 rounded-lg bg-muted overflow-hidden flex-shrink-0">
          {photos[0] ? (
            <img
              src={imgProxy(photos[0])}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              {isStay ? (
                <Home className="w-7 h-7 text-muted-foreground" />
              ) : (
                <Car className="w-7 h-7 text-muted-foreground" />
              )}
            </div>
          )}
        </div>

        {/* Main info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold truncate">{item.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isStay
                  ? `${item.location ?? "—"} · ${item.bedrooms === 0 ? "Studio" : `${item.bedrooms ?? "?"} bed`} · ${item.bathrooms ?? "?"} bath`
                  : `${item.make ?? ""} ${item.model ?? ""} · ${item.year ?? "—"}`}
              </p>
              <p className="text-sm font-semibold text-accent mt-1">
                {safeKsh(price)}
                {priceSuffix}
              </p>
            </div>
            <span
              className={`text-xs px-2.5 py-1 rounded-full font-semibold flex-shrink-0 ${
                item.status === "active"
                  ? "bg-green-100 text-green-700"
                  : item.status === "inactive"
                    ? "bg-red-100 text-red-700"
                    : "bg-yellow-100 text-yellow-700"
              }`}
            >
              {item.status}
            </span>
          </div>

          {/* Host info — stacked to prevent overflow */}
          <div className="mt-2 bg-muted/60 rounded px-2.5 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <Users className="w-3 h-3 flex-shrink-0" />
              <span>{item.hostName ?? `Host #${item.hostId}`}</span>
            </div>
            {item.hostEmail && (
              <p className="text-muted-foreground mt-0.5 break-all">
                {item.hostEmail}
              </p>
            )}
            {item.hostPhone && (
              <p className="text-muted-foreground font-mono mt-0.5">
                {item.hostPhone}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <button
              onClick={() => setExpanded(v => !v)}
              className="text-xs text-accent hover:underline flex items-center gap-1"
            >
              <Eye className="w-3.5 h-3.5" />
              {expanded ? "Hide details" : "View details"}
            </button>
            <button
              onClick={() => setNotifyOpen(true)}
              className="text-xs text-blue-600 hover:underline flex items-center gap-1"
            >
              <Mail className="w-3.5 h-3.5" />
              Notify host
            </button>
            <select
              className="text-xs border rounded px-2 py-1 bg-background ml-auto"
              value={item.status}
              onChange={e => onStatusChange(e.target.value)}
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive h-7 px-2"
              onClick={onDelete}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div
        className="mt-4 border-t pt-3 space-y-2"
        data-testid="admin-listing-pricing"
      >
        <p className="text-xs text-muted-foreground">
          Host rate: {safeKsh(price)}
          {priceSuffix}
        </p>
        <Label htmlFor={`minimum-${type}-${item.id}`}>
          Minimum booking {isStay ? "nights" : "days"} *
        </Label>
        <Input
          id={`minimum-${type}-${item.id}`}
          required
          type="number"
          min="1"
          max="365"
          step="1"
          value={minimumInput}
          onChange={e => setMinimumInput(e.target.value)}
        />
        <Label htmlFor={`markup-${type}-${item.id}`}>
          Admin markup (KSh{priceSuffix})
        </Label>
        <div className="flex gap-2">
          <Input
            id={`markup-${type}-${item.id}`}
            type="number"
            min="0"
            max="9999999"
            step="0.01"
            value={markupInput}
            onChange={e => setMarkupInput(e.target.value)}
          />
          <Button
            disabled={
              !markupValid ||
              !minimumValid ||
              saveStayMarkup.isPending ||
              saveRideMarkup.isPending
            }
            onClick={() =>
              (isStay ? saveStayMarkup : saveRideMarkup).mutate({
                id: item.id,
                platformMarkup: Number(markupInput),
                minimumBookingDays: Number(minimumInput),
              })
            }
          >
            Save pricing
          </Button>
        </div>
        <p className="text-sm font-semibold">
          Client price: {safeKsh(preview.totalPrice)}
          {priceSuffix}
        </p>
        <p className="text-xs text-muted-foreground">
          Host payout: {safeKsh(preview.hostPayout)} · Platform earnings:{" "}
          {safeKsh(preview.platformEarnings)}
          {priceSuffix}
        </p>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="mt-4 pt-4 border-t space-y-3">
          {item.description && (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {item.description}
            </p>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
            {isStay && item.maxGuests && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">
                  Max Guests
                </p>
                <p className="font-semibold">{item.maxGuests}</p>
              </div>
            )}
            {isStay && item.bedrooms != null && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">Bedrooms</p>
                <p className="font-semibold">
                  {item.bedrooms === 0 ? "Studio" : item.bedrooms}
                </p>
              </div>
            )}
            {isStay && item.bathrooms != null && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">
                  Bathrooms
                </p>
                <p className="font-semibold">{item.bathrooms}</p>
              </div>
            )}
            {!isStay && item.seats && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">Seats</p>
                <p className="font-semibold">{item.seats}</p>
              </div>
            )}
            {item.compareAtPrice && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">Was</p>
                <p className="font-semibold line-through text-muted-foreground">
                  {safeKsh(item.compareAtPrice)}
                </p>
              </div>
            )}
            {item.weeklyDiscountPercent && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">
                  Weekly Discount
                </p>
                <p className="font-semibold">{item.weeklyDiscountPercent}%</p>
              </div>
            )}
            {item.monthlyDiscountPercent && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-0.5">
                  Monthly Discount
                </p>
                <p className="font-semibold">{item.monthlyDiscountPercent}%</p>
              </div>
            )}
          </div>
          {photos.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              {photos.slice(0, 6).map((src, i) => (
                <img
                  key={i}
                  src={imgProxy(src)}
                  alt=""
                  className="w-24 h-16 rounded-lg object-cover border border-border"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Notify host modal */}
      {notifyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-background rounded-2xl shadow-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Mail className="w-5 h-5 text-accent" />
                Message Host
              </h3>
              <button
                onClick={() => setNotifyOpen(false)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-1">
              To: <strong>{item.hostName ?? `Host #${item.hostId}`}</strong>
              {item.hostEmail && (
                <span className="ml-1">({item.hostEmail})</span>
              )}
            </p>
            <p className="text-sm text-muted-foreground mb-3">
              Listing: <strong>{item.title}</strong>
            </p>
            <Textarea
              placeholder="e.g. Please update your photos before we can activate this listing. High-quality, well-lit images are required."
              value={notifyMsg}
              onChange={e => setNotifyMsg(e.target.value)}
              className="min-h-[120px] text-sm mb-4"
            />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setNotifyOpen(false)}>
                Cancel
              </Button>
              <Button
                className="bg-accent text-white hover:bg-accent/90 flex items-center gap-2"
                disabled={!notifyMsg.trim() || notifyMutation.isPending}
                onClick={() =>
                  notifyMutation.mutate({
                    hostId: item.hostId,
                    listingTitle: item.title,
                    message: notifyMsg.trim(),
                  })
                }
              >
                <Send className="w-4 h-4" />
                {notifyMutation.isPending ? "Sending…" : "Send Email"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function inboxAvatarColor(s: string): string {
  const h = [...(s || "?")].reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const colors = [
    "bg-[#25d366]",
    "bg-blue-500",
    "bg-purple-500",
    "bg-orange-500",
    "bg-rose-500",
    "bg-teal-500",
    "bg-indigo-500",
    "bg-amber-600",
  ];
  return colors[h % colors.length];
}

function InboxImage({
  mediaId,
  onClick,
}: {
  mediaId: string;
  onClick?: () => void;
}) {
  const [err, setErr] = useState(false);
  if (err)
    return (
      <div className="px-3 pt-2 text-xs text-gray-400">
        🖼️ Photo (unavailable)
      </div>
    );
  return (
    <img
      src={`/api/inbox/media/${mediaId}`}
      alt="Photo"
      onClick={onClick}
      onError={() => setErr(true)}
      className="w-full max-h-64 object-cover rounded-t-2xl cursor-pointer hover:opacity-90 transition-opacity"
    />
  );
}

function ImageLightbox({
  images,
  index,
  onClose,
  onChange,
}: {
  images: string[];
  index: number;
  onClose: () => void;
  onChange: (i: number) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index > 0) onChange(index - 1);
      if (e.key === "ArrowRight" && index < images.length - 1)
        onChange(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onChange, index, images.length]);

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/95 flex items-center justify-center"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 text-white/80 hover:text-white text-3xl w-10 h-10 flex items-center justify-center cursor-pointer z-10"
      >
        ✕
      </button>
      {images.length > 1 && index > 0 && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onChange(index - 1);
          }}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-white bg-black/50 hover:bg-black/70 rounded-full w-10 h-10 flex items-center justify-center text-2xl cursor-pointer z-10"
        >
          ‹
        </button>
      )}
      {images.length > 1 && index < images.length - 1 && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onChange(index + 1);
          }}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-white bg-black/50 hover:bg-black/70 rounded-full w-10 h-10 flex items-center justify-center text-2xl cursor-pointer z-10"
        >
          ›
        </button>
      )}
      <img
        src={`/api/inbox/media/${images[index]}`}
        alt={`Photo ${index + 1}`}
        className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl"
        onClick={e => e.stopPropagation()}
      />
      {images.length > 1 && (
        <div className="absolute bottom-6 flex gap-2">
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={e => {
                e.stopPropagation();
                onChange(i);
              }}
              className={`w-2 h-2 rounded-full transition-all cursor-pointer ${i === index ? "bg-white scale-125" : "bg-white/40"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ForwardModal({
  text,
  contacts,
  sending,
  onClose,
  onSend,
}: {
  text: string;
  contacts: any[];
  sending: boolean;
  onClose: () => void;
  onSend: (phones: string[]) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const toggle = (phone: string) =>
    setSelected(prev => {
      const n = new Set(prev);
      n.has(phone) ? n.delete(phone) : n.add(phone);
      return n;
    });

  const filtered = contacts.filter(
    (c: any) =>
      !search ||
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      (!!search.replace(/\D/g, "") &&
        c.phone?.includes(search.replace(/\D/g, "")))
  );

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="bg-[#075e54] text-white px-4 py-3 flex items-center justify-between">
          <div className="min-w-0">
            <h3 className="font-bold text-base">Forward message</h3>
            <p className="text-xs text-white/70 truncate">
              {text.slice(0, 60)}
              {text.length > 60 ? "…" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/70 hover:text-white cursor-pointer text-xl w-8 h-8 flex items-center justify-center shrink-0"
          >
            ✕
          </button>
        </div>
        <div className="px-3 py-2 border-b">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search contacts…"
            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-[#25d366]"
          />
        </div>
        <div className="max-h-72 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="text-center py-8 text-gray-400 text-sm">
              No contacts found
            </p>
          ) : (
            filtered.map((c: any) => (
              <button
                key={c.id}
                type="button"
                onClick={() => toggle(c.phone)}
                className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left ${selected.has(c.phone) ? "bg-[#25d366]/5" : ""}`}
              >
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center text-white font-bold text-lg shrink-0 ${inboxAvatarColor(c.name || c.phone || "")}`}
                >
                  {(c.name || c.phone || "?")?.[0]?.toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {c.name || c.phone}
                  </p>
                  <p className="text-xs text-gray-400">+{c.phone}</p>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${selected.has(c.phone) ? "bg-[#25d366] border-[#25d366]" : "border-gray-300"}`}
                >
                  {selected.has(c.phone) && (
                    <span className="text-white text-[10px] font-bold">✓</span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
        <div className="px-4 py-3 border-t flex items-center justify-between bg-gray-50">
          <span className="text-sm text-gray-500">
            {selected.size} contact{selected.size !== 1 ? "s" : ""} selected
          </span>
          <button
            type="button"
            disabled={selected.size === 0 || sending}
            onClick={() => onSend(Array.from(selected))}
            className="px-5 py-2 bg-[#25d366] text-white rounded-full text-sm font-semibold disabled:opacity-40 hover:bg-[#1ea855] transition-colors cursor-pointer"
          >
            {sending
              ? "Sending…"
              : `Forward${selected.size > 0 ? ` (${selected.size})` : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPanel() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTabRaw] = useState(() => {
    try {
      return localStorage.getItem("affix_admin_tab") || "overview";
    } catch {
      return "overview";
    }
  });
  const setActiveTab = (tab: string) => {
    setActiveTabRaw(tab);
    try {
      localStorage.setItem("affix_admin_tab", tab);
    } catch {}
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedOrder, setExpandedOrder] = useState<number | null>(null);
  const [trackingInputs, setTrackingInputs] = useState<Record<number, string>>(
    {}
  );
  const [editProduct, setEditProduct] = useState<ApparelProduct | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [editForm, setEditForm] = useState({ ...EMPTY_FORM });
  const [royaleSubTab, setRoyaleSubTab] = useState<"products" | "collections">(
    "products"
  );
  const [colForm, setColForm] = useState({ ...EMPTY_COL_FORM });
  const [editCollection, setEditCollection] = useState<any>(null);
  const [colEditForm, setColEditForm] = useState({ ...EMPTY_COL_FORM });
  const [formComponents, setFormComponents] = useState<
    Array<{
      productId: number | null;
      quantity: number;
      name: string;
      description?: string;
      category?: string;
      gender?: string;
      price?: string;
      compareAtPrice?: string;
      discountPercent?: string;
      productionCost?: string;
      sizesInput?: string;
      colorsInput?: string;
    }>
  >([]);
  const [editComponents, setEditComponents] = useState<
    Array<{
      productId: number | null;
      quantity: number;
      name: string;
      description?: string;
      category?: string;
      gender?: string;
      price?: string;
      compareAtPrice?: string;
      discountPercent?: string;
      productionCost?: string;
      sizesInput?: string;
      colorsInput?: string;
    }>
  >([]);

  const utils = trpc.useUtils();
  const [offlinePayments, setOfflinePayments] = useState<
    Record<
      number,
      {
        paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
        amountPaid: string;
      }
    >
  >({});
  const updateOfflinePayment =
    trpc.admin.updateOfflineBookingPayment.useMutation({
      onSuccess: () => {
        toast.success("Payment updated");
        utils.admin.getBookings.invalidate();
      },
      onError: e => toast.error(e.message),
    });
  const [offlineOrderPayments, setOfflineOrderPayments] = useState<
    Record<
      number,
      {
        paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
        amountPaid: string;
      }
    >
  >({});
  const updateOfflineOrderPayment =
    trpc.admin.updateOfflineOrderPayment.useMutation({
      onSuccess: () => {
        toast.success("Payment updated");
        utils.admin.getOrders.invalidate();
      },
      onError: e => toast.error(e.message),
    });

  const { data: stats } = trpc.admin.getStats.useQuery(undefined, {
    enabled: activeTab === "overview",
  });
  const { data: usersRaw = [] } = trpc.admin.getUsers.useQuery(undefined, {
    enabled: ["overview", "users", "stays", "rides", "pos"].includes(activeTab),
  });
  const { data: bookingsRaw = [] } = trpc.admin.getBookings.useQuery(
    undefined,
    { enabled: ["overview", "bookings"].includes(activeTab) }
  );
  const { data: ordersRaw = [] } = trpc.admin.getOrders.useQuery(undefined, {
    enabled: ["overview", "orders"].includes(activeTab),
  });
  const { data: apparelRaw = [] } = trpc.admin.getAllApparelProducts.useQuery(
    undefined,
    { enabled: ["overview", "royale"].includes(activeTab) }
  );
  const { data: allStaysRaw = [] } = trpc.admin.getAllStays.useQuery(
    undefined,
    { enabled: ["stays", "pos"].includes(activeTab) }
  );
  const { data: allRidesRaw = [] } = trpc.admin.getAllRides.useQuery(
    undefined,
    { enabled: ["rides", "pos"].includes(activeTab) }
  );
  const { data: collectionsRaw = [], refetch: refetchCollections } =
    trpc.admin.getAllCollections.useQuery(undefined, {
      enabled: activeTab === "royale",
    });
  const collections = collectionsRaw as any[];
  const { data: escrowRaw = [] } = trpc.admin.getAllEscrow.useQuery(undefined, {
    enabled: activeTab === "escrow",
  });
  const { data: withdrawalsRaw = [] } = trpc.admin.getAllWithdrawals.useQuery(
    undefined,
    { enabled: activeTab === "withdrawals" }
  );
  const { data: matchRequestsRaw = [], refetch: refetchMatchRequests } =
    trpc.affixMatch.adminGetAllRequests.useQuery(undefined, {
      enabled: activeTab === "match-requests",
    });
  const [expandedMatchRequest, setExpandedMatchRequest] = useState<
    number | null
  >(null);
  const { data: matchRequestOffers = [] } =
    trpc.affixMatch.adminGetRequestOffers.useQuery(
      { requestId: expandedMatchRequest! },
      { enabled: expandedMatchRequest !== null }
    );
  const adminCloseRequest = trpc.affixMatch.adminCloseRequest.useMutation({
    onSuccess: () => {
      toast.success("Request closed");
      refetchMatchRequests();
    },
    onError: e => toast.error(e.message),
  });
  const adminRemoveOffer = trpc.affixMatch.adminRemoveOffer.useMutation({
    onSuccess: () => {
      toast.success("Offer removed");
      refetchMatchRequests();
    },
    onError: e => toast.error(e.message),
  });
  const allStays = allStaysRaw as any[];
  const allRides = allRidesRaw as any[];
  const allEscrow = escrowRaw as any[];
  const allWithdrawals = withdrawalsRaw as any[];

  const users = usersRaw as Array<{
    id: number;
    name: string;
    email: string;
    role: string;
    createdAt: Date | string;
  }>;
  const bookings = bookingsRaw as Array<{
    id: number;
    type: string;
    clientId: number;
    totalPrice?: number;
    status: string;
  }>;
  const orders = ordersRaw as Array<{
    id: number;
    clientId: number;
    total?: number;
    subtotal?: number;
    shippingCost?: number;
    status: string;
    createdAt: Date | string;
    orderNumber?: string;
    shippingMethod?: string;
    shippingAddress?: string;
    trackingNumber?: string;
  }>;
  const apparelProducts = apparelRaw as ApparelProduct[];

  const { data: orderDetail } = trpc.admin.getOrderWithItems.useQuery(
    { orderId: expandedOrder! },
    { enabled: expandedOrder !== null }
  );

  const invalidateApparel = () =>
    utils.admin.getAllApparelProducts.invalidate();

  const approveBooking = trpc.admin.approveListing.useMutation({
    onSuccess: () => {
      toast.success("Approved");
      utils.admin.getBookings.invalidate();
    },
  });
  const rejectBooking = trpc.admin.rejectListing.useMutation({
    onSuccess: () => {
      toast.success("Rejected");
      utils.admin.getBookings.invalidate();
    },
  });

  const [withdrawalNotes, setWithdrawalNotes] = useState<
    Record<number, string>
  >({});

  const updateWithdrawal = trpc.admin.updateWithdrawalStatus.useMutation({
    onSuccess: (_, vars) => {
      toast.success(`Withdrawal marked as ${vars.status}`);
      utils.admin.getAllWithdrawals.invalidate();
      setWithdrawalNotes(n => {
        const x = { ...n };
        delete x[vars.id];
        return x;
      });
    },
    onError: e => toast.error(e.message),
  });

  const setUserRole = trpc.admin.setUserRole.useMutation({
    onSuccess: () => {
      toast.success("Role updated");
      utils.admin.getUsers.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const deleteStay = trpc.admin.deleteStay.useMutation({
    onSuccess: () => {
      toast.success("Stay deleted");
      utils.admin.getAllStays.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const updateStayStatus = trpc.admin.updateStay.useMutation({
    onSuccess: () => {
      toast.success("Updated");
      utils.admin.getAllStays.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const deleteRide = trpc.admin.deleteRide.useMutation({
    onSuccess: () => {
      toast.success("Ride deleted");
      utils.admin.getAllRides.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const updateRideStatus = trpc.admin.updateRide.useMutation({
    onSuccess: () => {
      toast.success("Updated");
      utils.admin.getAllRides.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const [showCreateStay, setShowCreateStay] = useState(false);
  const [showCreateRide, setShowCreateRide] = useState(false);
  const [createListingHostId, setCreateListingHostId] = useState("");
  const [hostSearch, setHostSearch] = useState("");
  const hostSearchQuery = hostSearch.trim().toLowerCase();
  const hostOptions = (usersRaw as any[]).filter(
    (u: any) =>
      (u.role === "host" || u.role === "admin") &&
      (!hostSearchQuery ||
        (u.name || "").toLowerCase().includes(hostSearchQuery) ||
        (u.email || "").toLowerCase().includes(hostSearchQuery))
  );
  const [newStayForm, setNewStayForm] = useState({
    title: "",
    location: "",
    pricePerNight: "",
    minimumBookingDays: "",
    maxGuests: "2",
    bedrooms: "1",
    description: "",
  });
  const [newStayPhotos, setNewStayPhotos] = useState<string[]>([]);
  const [newRideForm, setNewRideForm] = useState({
    title: "",
    make: "",
    model: "",
    year: "",
    pricePerDay: "",
    minimumBookingDays: "",
    seats: "5",
    vehicleType: "Small Car",
    location: "",
    description: "",
  });
  const [newRidePhotos, setNewRidePhotos] = useState<string[]>([]);
  const createStayForHost = trpc.admin.createStayForHost.useMutation({
    onSuccess: () => {
      toast.success("Stay listing created!");
      setShowCreateStay(false);
      setNewStayForm({
        title: "",
        location: "",
        pricePerNight: "",
        minimumBookingDays: "",
        maxGuests: "2",
        bedrooms: "1",
        description: "",
      });
      setNewStayPhotos([]);
      utils.admin.getAllStays.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const createRideForHost = trpc.admin.createRideForHost.useMutation({
    onSuccess: () => {
      toast.success("Ride listing created!");
      setShowCreateRide(false);
      setNewRideForm({
        title: "",
        make: "",
        model: "",
        year: "",
        pricePerDay: "",
        minimumBookingDays: "",
        seats: "5",
        vehicleType: "Small Car",
        location: "",
        description: "",
      });
      setNewRidePhotos([]);
      utils.admin.getAllRides.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const releaseEscrow = trpc.admin.releaseEscrow.useMutation({
    onSuccess: () => {
      toast.success("Escrow released to host");
      utils.admin.getAllEscrow.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const updateOrderStatus = trpc.admin.updateOrderStatus.useMutation({
    onSuccess: () => {
      toast.success("Status updated");
      utils.admin.getOrders.invalidate();
      utils.admin.getOrderWithItems.invalidate();
    },
  });

  const updateTracking = trpc.admin.updateOrderTracking.useMutation({
    onSuccess: (_, vars) => {
      toast.success("Tracking number saved");
      utils.admin.getOrders.invalidate();
      utils.admin.getOrderWithItems.invalidate();
      setTrackingInputs(t => {
        const n = { ...t };
        delete n[vars.orderId];
        return n;
      });
    },
    onError: e => toast.error(e.message),
  });

  const createApparel = trpc.admin.createApparelProduct.useMutation({
    onSuccess: () => {
      toast.success("Product published!");
      invalidateApparel();
      setForm({ ...EMPTY_FORM });
    },
    onError: e => toast.error(e.message),
  });

  const updateApparel = trpc.admin.updateApparelProduct.useMutation({
    onSuccess: () => {
      toast.success("Product updated");
      invalidateApparel();
      setEditProduct(null);
    },
    onError: e => toast.error(e.message),
  });

  const deleteApparel = trpc.admin.deleteApparelProduct.useMutation({
    onSuccess: () => {
      toast.success("Product deleted");
      invalidateApparel();
    },
  });

  const toggleApparel = trpc.admin.toggleApparelStatus.useMutation({
    onSuccess: () => invalidateApparel(),
  });

  const createCollection = trpc.admin.createCollection.useMutation({
    onSuccess: () => {
      toast.success("Collection created!");
      refetchCollections();
      setColForm({ ...EMPTY_COL_FORM });
    },
    onError: e => toast.error(e.message),
  });

  const updateCollection = trpc.admin.updateCollection.useMutation({
    onSuccess: () => {
      toast.success("Collection updated");
      refetchCollections();
      setEditCollection(null);
    },
    onError: e => toast.error(e.message),
  });

  const deleteCollection = trpc.admin.deleteCollection.useMutation({
    onSuccess: () => {
      toast.success("Collection deleted");
      refetchCollections();
    },
    onError: e => toast.error(e.message),
  });

  const sendWelcomeEmails = trpc.admin.sendWelcomeEmails.useMutation({
    onSuccess: r =>
      toast.success(
        `Welcome emails sent: ${r.sent} sent, ${r.failed} failed out of ${r.total} users`
      ),
    onError: e => toast.error(e.message),
  });

  const deleteAllOrders = trpc.admin.deleteAllOrders.useMutation({
    onSuccess: () => toast.success("All orders deleted successfully"),
    onError: e => toast.error(e.message),
  });

  // Broadcast
  const { data: channelStatus, refetch: refetchChannelStatus } =
    trpc.broadcast.getChannelStatus.useQuery(undefined, {
      enabled: activeTab === "broadcast",
    });
  const { data: broadcastSettings, refetch: refetchBroadcastSettings } =
    trpc.broadcast.getSettings.useQuery(undefined, {
      enabled: activeTab === "broadcast",
    });
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [editingSections, setEditingSections] = useState<
    Record<string, boolean>
  >({});
  const [settingsTab, setSettingsTab] = useState<
    "compose" | "settings" | "templates" | "campaigns" | "contacts"
  >("compose");
  const { data: waTemplates } = trpc.broadcast.getTemplates.useQuery(
    undefined,
    { enabled: activeTab === "broadcast" && settingsTab === "templates" }
  );
  const [templateHeaderImg, setTemplateHeaderImg] = useState<
    Record<string, string>
  >({});
  // templateBodyVars reserved for future multi-variable template support
  const [composeTemplate, setComposeTemplate] = useState<any>(null); // template selected in Compose tab

  function proxyImg(url?: string) {
    if (!url) return "";
    if (
      url.startsWith("/") ||
      url.includes("affixworld.com") ||
      url.includes("affix-stay-ride.com")
    )
      return url;
    return `/api/proxy-image?url=${encodeURIComponent(url)}`;
  }
  const { data: waCampaigns = [], refetch: refetchCampaigns } =
    trpc.broadcast.getCampaigns.useQuery(undefined, {
      enabled: activeTab === "broadcast",
      refetchOnMount: true,
    });
  const { data: waContacts = [], refetch: refetchContacts } =
    trpc.broadcast.getContacts.useQuery(undefined, {
      enabled: activeTab === "broadcast" || activeTab === "inbox",
    });
  const [contactSearch, setContactSearch] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("");
  const [newContactName, setNewContactName] = useState("");
  const [expandedCampaign, setExpandedCampaign] = useState<number | null>(null);
  const { data: campaignMessages = [] } =
    trpc.broadcast.getCampaignMessages.useQuery(
      { campaignId: expandedCampaign! },
      { enabled: !!expandedCampaign }
    );
  const stopCampaign = trpc.broadcast.stopCampaign.useMutation({
    onSuccess: r => {
      toast.success(r.message);
      refetchCampaigns();
    },
    onError: e => toast.error(e.message),
  });
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [pendingSendPayload, setPendingSendPayload] = useState<any>(null);
  const addContact = trpc.broadcast.addContact.useMutation({
    onSuccess: () => {
      toast.success("Contact added");
      refetchContacts();
      refetchLists(); // also refresh list counts
      refetchListMembers(); // refresh if we're in a list view
      setNewContactPhone("");
      setNewContactName("");
    },
    onError: e => toast.error(e.message),
  });
  const deleteContact = trpc.broadcast.deleteContact.useMutation({
    onSuccess: () => refetchContacts(),
    onError: e => toast.error(e.message),
  });
  const toggleOptIn = trpc.broadcast.toggleContactOptIn.useMutation({
    onSuccess: () => refetchContacts(),
  });
  const importContacts = trpc.broadcast.importContacts.useMutation({
    onSuccess: r => {
      toast.success(`Imported ${r.added} contacts`);
      refetchContacts();
    },
    onError: e => toast.error(e.message),
  });
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaType, setMediaType] = useState<
    "image" | "document" | "video" | "audio"
  >("image");
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const [templateBodyVar, setTemplateBodyVar] = useState("");
  const sendTemplate = trpc.broadcast.sendTemplate.useMutation({
    onSuccess: r =>
      toast.success(`Template sent: ${r.sent} delivered, ${r.failed} failed`),
    onError: e => toast.error(e.message),
  });

  const saveBroadcastSettings = trpc.broadcast.saveSettings.useMutation({
    onSuccess: (_data, vars) => {
      toast.success("Settings saved!");
      // Close edit mode for saved section
      const savedKeys = Object.keys(vars);
      setEditingSections(prev => {
        const next = { ...prev };
        ["whatsapp", "sms", "facebook"].forEach(s => {
          next[s] = false;
        });
        return next;
      });
      setSettingsForm(prev => {
        const next = { ...prev };
        savedKeys.forEach(k => delete next[k]);
        return next;
      });
      refetchChannelStatus();
      refetchBroadcastSettings();
    },
    onError: e => toast.error(e.message),
  });

  // Broadcast extras
  const [composeButtons, setComposeButtons] = useState<
    Array<{
      type: string;
      text: string;
      url?: string;
      phone?: string;
      code?: string;
    }>
  >([]);
  const [selectedListIds, setSelectedListIds] = useState<number[]>([]);
  const [mediaFile, setMediaFile] = useState<{
    url: string;
    type: string;
    name: string;
  } | null>(null);
  const uploadFile = trpc.upload.file.useMutation({
    onSuccess: r =>
      setMediaFile(prev => (prev ? { ...prev, url: r.url } : null)),
    onError: e => toast.error(e.message),
  });
  const { data: waLists = [], refetch: refetchLists } =
    trpc.broadcast.getLists.useQuery(undefined, {
      enabled: activeTab === "broadcast",
    });
  const createList = trpc.broadcast.createList.useMutation({
    onSuccess: () => refetchLists(),
    onError: e => toast.error(e.message),
  });
  const deleteList = trpc.broadcast.deleteList.useMutation({
    onSuccess: () => refetchLists(),
    onError: e => toast.error(e.message),
  });
  const renameListMut = trpc.broadcast.renameList.useMutation({
    onSuccess: () => refetchLists(),
    onError: e => toast.error(e.message),
  });
  const importToList = trpc.broadcast.importToList.useMutation({
    onSuccess: r => {
      toast.success(`✓ Imported ${r.imported} contacts into list`);
      refetchLists();
      refetchContacts();
      setCsvDialog(null);
      setCsvTargetListId(null);
    },
    onError: e => toast.error(`Import failed: ${e.message}`),
  });
  const [csvDialog, setCsvDialog] = useState<{
    rows: string[][];
    headers: string[];
    allRows: string[][];
  } | null>(null);
  const [csvTargetListId, setCsvTargetListId] = useState<number | null>(null); // existing list to add to
  const [csvListName, setCsvListName] = useState("");
  const [csvNameCol, setCsvNameCol] = useState(0);
  const [csvPhoneCol, setCsvPhoneCol] = useState(1);
  const [listSubTab, setListSubTab] = useState<"contacts" | "lists">(
    "contacts"
  );
  const [selectedListView, setSelectedListView] = useState<any>(null);
  const { data: listMembers = [], refetch: refetchListMembers } =
    trpc.broadcast.getListMembers.useQuery(
      { listId: selectedListView?.id ?? 0 },
      { enabled: !!selectedListView }
    );
  const addToListMut = trpc.broadcast.addToList.useMutation({
    onSuccess: () => refetchListMembers(),
    onError: e => toast.error(e.message),
  });
  const removeFromListMut = trpc.broadcast.removeFromList.useMutation({
    onSuccess: () => refetchListMembers(),
    onError: e => toast.error(e.message),
  });
  const [listMemberSearch, setListMemberSearch] = useState("");
  const [markedContacts, setMarkedContacts] = useState<Set<number>>(new Set());

  // Inbox
  const { data: inboxMessages = [], refetch: refetchInbox } =
    trpc.inbox.getMessages.useQuery(undefined, {
      enabled: activeTab === "inbox",
      refetchInterval: activeTab === "inbox" ? 5000 : false,
    });
  const { data: webhookStatus } = trpc.inbox.getWebhookStatus.useQuery(
    undefined,
    { enabled: activeTab === "broadcast" }
  );
  const [selectedConversation, setSelectedConversation] = useState<
    string | null
  >(null);
  const [replyingTo, setReplyingTo] = useState<any>(null);
  const [replyText, setReplyText] = useState("");
  const [replyMediaUrl, setReplyMediaUrl] = useState("");
  const [replyMediaType, setReplyMediaType] = useState<
    "image" | "document" | "video" | "audio"
  >("image");
  const [inboxFilter, setInboxFilter] = useState<
    "all" | "unread" | "whatsapp" | "facebook" | "sms"
  >("all");
  const [inboxSearch, setInboxSearch] = useState("");
  const [showRecallInfo, setShowRecallInfo] = useState(false);
  const [waCallTarget, setWaCallTarget] = useState<{
    id: string;
    phone: string;
    name: string;
    kind: "audio" | "video";
  } | null>(null);
  const deleteForMe = trpc.inbox.deleteForMe.useMutation({
    onSuccess: () => {
      toast.success("Messages deleted for you");
      setSelectedMsgs(new Set());
      setSelectionMode(false);
      setOpenMsgMenu(null);
      refetchInbox();
    },
    onError: e => toast.error(e.message),
  });
  const markRead = trpc.inbox.markRead.useMutation({
    onSuccess: () => refetchInbox(),
  });
  const markAllRead = trpc.inbox.markAllRead.useMutation({
    onSuccess: () => refetchInbox(),
  });
  const replyInbox = trpc.inbox.reply.useMutation({
    onSuccess: () => {
      toast.success("Reply sent!");
      setReplyingTo(null);
      setReplyText("");
      refetchInbox();
    },
    onError: e => toast.error(e.message),
  });
  const forwardMsgs = trpc.inbox.forward.useMutation({
    onSuccess: r => {
      if (r.sent === r.total) toast.success(`Forwarded ${r.sent} message(s)`);
      else
        toast.error(
          `Forwarded ${r.sent}/${r.total}. ${r.failures[0] || "Some messages failed."}`
        );
      if (r.sent > 0) {
        setShowForwardModal(false);
        setSelectedMsgs(new Set());
        setSelectionMode(false);
      }
      refetchInbox();
    },
    onError: e => toast.error(e.message),
  });

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMsgs, setSelectedMsgs] = useState<Set<number>>(new Set());
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const [firstUnreadId, setFirstUnreadId] = useState<number | null>(null);
  const [openMsgMenu, setOpenMsgMenu] = useState<number | null>(null);
  const [msgMenuPos, setMsgMenuPos] = useState<{ x: number; y: number } | null>(
    null
  );
  const msgMenuRef = useRef<HTMLDivElement>(null);
  const touchMenu = useRef<{
    timer: ReturnType<typeof setTimeout>;
    x: number;
    y: number;
  } | null>(null);
  const suppressTouchClick = useRef<number | null>(null);
  function cancelTouchMenu() {
    if (touchMenu.current) clearTimeout(touchMenu.current.timer);
    touchMenu.current = null;
  }
  useEffect(() => () => cancelTouchMenu(), []);
  useEffect(() => {
    setSelectedMsgs(new Set());
    setSelectionMode(false);
    setOpenMsgMenu(null);
    setShowForwardModal(false);
  }, [selectedConversation]);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const scrolledConvRef = useRef<string | null>(null);

  // Pre-compute inbox conversations so useEffect can reference them
  const inboxConvMap = new Map<string, any[]>();
  for (const m of inboxMessages as any[]) {
    if (!inboxConvMap.has(m.senderId)) inboxConvMap.set(m.senderId, []);
    inboxConvMap.get(m.senderId)!.push(m);
  }
  const inboxConversations = Array.from(inboxConvMap.entries())
    .map(([senderId, msgs]) => {
      const sorted = [...msgs].sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const last = sorted[sorted.length - 1];
      const unread = sorted.filter(
        m => m.direction === "in" && m.status === "unread"
      ).length;
      const waName = msgs.find(
        (m: any) => m.senderName && m.direction === "in"
      )?.senderName;
      const cleanPhone = senderId.replace(/^\+/, "");
      const savedContact = (waContacts as any[]).find(
        (c: any) =>
          c.phone === cleanPhone ||
          c.phone === senderId ||
          c.phone === "+" + cleanPhone
      );
      const name = waName || savedContact?.name || senderId;
      return {
        senderId,
        name,
        channel: last.channel,
        last,
        unread,
        msgs: sorted,
      };
    })
    .sort(
      (a, b) =>
        new Date(b.last.createdAt).getTime() -
        new Date(a.last.createdAt).getTime()
    );
  const forwardContacts = Array.from(
    new Map(
      [
        ...(waContacts as any[]),
        ...inboxConversations
          .filter(c => c.channel === "whatsapp")
          .map(c => ({
            id: `inbox-${c.senderId}`,
            phone: c.senderId.replace(/^\+/, ""),
            name: c.name,
          })),
      ].map(contact => [String(contact.phone).replace(/^\+/, ""), contact])
    ).values()
  );
  const inboxActiveConv = selectedConversation
    ? inboxConversations.find(c => c.senderId === selectedConversation)
    : null;

  // Keep clicks inside the menu alive; close only on outside input or Escape.
  useEffect(() => {
    if (openMsgMenu === null) return;
    const close = (event: PointerEvent) => {
      if (!msgMenuRef.current?.contains(event.target as Node))
        setOpenMsgMenu(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMsgMenu(null);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", key);
    msgMenuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", key);
    };
  }, [openMsgMenu]);

  // Scroll to first unread (or bottom) when a conversation is opened / messages load
  useEffect(() => {
    if (!chatScrollRef.current || !selectedConversation || !inboxActiveConv)
      return;
    if (scrolledConvRef.current === selectedConversation) return;
    const msgs = inboxActiveConv.msgs as any[];
    if (!msgs.length) return;
    if (firstUnreadId != null) {
      const el = chatScrollRef.current.querySelector(
        `[data-msgid="${firstUnreadId}"]`
      );
      if (el) {
        (el as HTMLElement).scrollIntoView({ block: "start" });
        scrolledConvRef.current = selectedConversation;
        return;
      }
    }
    chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    scrolledConvRef.current = selectedConversation;
  }, [inboxActiveConv?.msgs?.length, selectedConversation, firstUnreadId]);

  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastChannels, setBroadcastChannels] = useState<string[]>([
    "email",
  ]);
  const [broadcastAudience, setBroadcastAudience] = useState<
    "all" | "hosts" | "users_only" | "imported"
  >("all");
  const [broadcastResult, setBroadcastResult] = useState<any>(null);
  const [msgRef, setMsgRef] = useState<HTMLTextAreaElement | null>(null);
  const [importedPhones, setImportedPhones] = useState<string[]>([]);
  const [importError, setImportError] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const [googleImporting, setGoogleImporting] = useState(false);
  const [manualCountry, setManualCountry] = useState("254");
  const sendBroadcast = trpc.broadcast.send.useMutation({
    onSuccess: r => {
      setBroadcastResult(r);
      if ((r as any).isBackground) {
        toast.success(
          `✓ Broadcast started — ${r.totalRecipients} recipients. Sending in background, check Campaigns tab for progress.`
        );
      } else {
        const sent = r.results?.whatsapp?.sent ?? 0;
        const failed = r.results?.whatsapp?.failed ?? 0;
        toast.success(
          sent > 0
            ? `✓ ${sent} messages sent successfully`
            : `Broadcast attempted — ${failed} failed`
        );
      }
      refetchCampaigns();
      refetchInbox();
    },
    onError: e => toast.error(e.message),
  });

  function insertVariable(variable: string) {
    if (!msgRef) return;
    const start = msgRef.selectionStart ?? broadcastMessage.length;
    const end = msgRef.selectionEnd ?? broadcastMessage.length;
    const next =
      broadcastMessage.slice(0, start) + variable + broadcastMessage.slice(end);
    setBroadcastMessage(next);
    setTimeout(() => {
      msgRef.focus();
      msgRef.setSelectionRange(
        start + variable.length,
        start + variable.length
      );
    }, 0);
  }

  function previewPersonalise(text: string) {
    return text
      .replace(/\{name\}/g, "Jane Mwangi")
      .replace(/\{first_name\}/g, "Jane")
      .replace(/\{email\}/g, "jane@example.com")
      .replace(/\{phone\}/g, "+254712345678");
  }

  async function handleMediaFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const type = file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("audio/")
          ? "audio"
          : "document";
    setMediaFile({ url: "", type, name: file.name });
    const reader = new FileReader();
    reader.onload = ev => {
      const b64 = String(ev.target?.result ?? "");
      uploadFile.mutate({
        base64: b64,
        filename: file.name,
        mimeType: file.type,
      });
    };
    reader.readAsDataURL(file);
  }

  function parseCsvForDialog(text: string) {
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return;
    const separator = lines[0].includes("\t")
      ? "\t"
      : lines[0].includes(";")
        ? ";"
        : ",";
    const headers = lines[0]
      .split(separator)
      .map(h => h.replace(/^["']|["']$/g, "").trim());
    const allRows = lines
      .slice(1)
      .filter(l => l.trim())
      .map(l =>
        l.split(separator).map(c => c.replace(/^["']|["']$/g, "").trim())
      );
    const previewRows = allRows.slice(0, 7);
    setCsvListName("");
    setCsvNameCol(
      headers.findIndex(h => /name/i.test(h)) >= 0
        ? headers.findIndex(h => /name/i.test(h))
        : 0
    );
    setCsvPhoneCol(
      headers.findIndex(h => /phone|mobile|number|tel/i.test(h)) >= 0
        ? headers.findIndex(h => /phone|mobile|number|tel/i.test(h))
        : 1
    );
    setCsvDialog({ rows: previewRows, headers, allRows });
  }

  function normalisePhone(raw: string, countryCode?: string): string | null {
    const trimmed = raw.trim();
    const hasExplicitPrefix =
      trimmed.startsWith("+") || trimmed.startsWith("00");
    const digits = trimmed.replace(/\D/g, "").replace(/^00/, "");
    if (!/^\d{6,15}$/.test(digits)) return null;
    if (hasExplicitPrefix && !digits.startsWith("0")) return `+${digits}`;
    // A separately selected country code also counts as an explicit country code.
    if (countryCode) {
      const prefix = countryCode.replace(/\D/g, "");
      const localDigits = digits.startsWith("0") ? digits.slice(1) : digits;
      return prefix && localDigits ? `+${prefix}${localDigits}` : null;
    }
    return null;
  }

  function addManualPhone() {
    const n = normalisePhone(manualPhone.trim(), manualCountry);
    if (!n) {
      toast.error("Invalid phone number");
      return;
    }
    if (importedPhones.includes(n)) {
      toast.error("Number already in list");
      return;
    }
    setImportedPhones(prev => [...prev, n]);
    setManualPhone("");
    setBroadcastAudience("imported"); // auto-switch so registered users aren't also included
  }

  function parsePhoneFile(text: string) {
    setImportError("");
    const raw = text
      .split(/[\n,;\t]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const seen = new Set<string>(importedPhones);
    const added: string[] = [];
    let invalid = 0;
    for (const token of raw) {
      const cleaned = token.replace(/^["']|["']$/g, "").trim();
      if (!cleaned || /^(phone|phonenumber|number|mobile|tel)$/i.test(cleaned))
        continue;
      const n = normalisePhone(cleaned, manualCountry);
      if (n && !seen.has(n)) {
        seen.add(n);
        added.push(n);
      } else if (!n) invalid++;
    }
    if (added.length === 0 && invalid === 0) {
      setImportError("No phone numbers found.");
      return;
    }
    setImportedPhones(prev => [...prev, ...added]);
    if (invalid > 0)
      setImportError(
        `Added ${added.length} numbers. ${invalid} skipped (unrecognised format).`
      );
    else setImportError(`✓ Added ${added.length} numbers.`);
  }

  function handlePhoneFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => parsePhoneFile(String(ev.target?.result ?? ""));
    reader.readAsText(file);
    e.target.value = "";
  }

  async function importFromGoogleContacts() {
    const clientId = (broadcastSettings as any)?.GOOGLE_OAUTH_CLIENT_ID;
    if (!clientId) {
      toast.error(
        "Set your Google OAuth Client ID in Broadcast → Settings → Google Contacts first"
      );
      return;
    }
    setGoogleImporting(true);
    setImportError("");
    try {
      // Load Google Identity Services if not already loaded
      await new Promise<void>((resolve, reject) => {
        if ((window as any).google?.accounts?.oauth2) {
          resolve();
          return;
        }
        // Check if script tag already exists (avoid duplicate)
        if (
          document.querySelector(
            'script[src*="accounts.google.com/gsi/client"]'
          )
        ) {
          // Wait up to 5 seconds for it to load
          let attempts = 0;
          const check = setInterval(() => {
            attempts++;
            if ((window as any).google?.accounts?.oauth2) {
              clearInterval(check);
              resolve();
            } else if (attempts > 50) {
              clearInterval(check);
              reject(new Error("Google Identity Services timed out"));
            }
          }, 100);
          return;
        }
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () =>
          reject(
            new Error(
              "Google script blocked. Try: disable ad-blocker, allow pop-ups for this site, or use a different browser."
            )
          );
        document.head.appendChild(script);
      });

      // Request access token for contacts.readonly scope
      const token = await new Promise<string>((resolve, reject) => {
        const client = (window as any).google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: "https://www.googleapis.com/auth/contacts.readonly",
          callback: (resp: any) => {
            if (resp.error) reject(new Error(resp.error));
            else resolve(resp.access_token);
          },
          error_callback: (err: any) =>
            reject(new Error(err.message ?? "Google auth failed")),
        });
        client.requestAccessToken({ prompt: "consent" });
      });

      // Fetch all connections (contacts) with names and phone numbers
      let allContacts: any[] = [];
      let pageToken = "";
      do {
        const url = new URL(
          "https://people.googleapis.com/v1/people/me/connections"
        );
        url.searchParams.set("personFields", "names,phoneNumbers");
        url.searchParams.set("pageSize", "1000");
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const res = await fetch(url.toString(), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json()) as any;
        if (!res.ok)
          throw new Error(data?.error?.message ?? `API error ${res.status}`);
        allContacts = allContacts.concat(data.connections ?? []);
        pageToken = data.nextPageToken ?? "";
      } while (pageToken);

      // Parse contacts into phone + name
      const seen = new Set<string>(importedPhones);
      const added: string[] = [];
      const gcContacts: { name: string; phone: string }[] = [];
      for (const c of allContacts) {
        const name = c.names?.[0]?.displayName ?? "";
        for (const p of c.phoneNumbers ?? []) {
          const phone = normalisePhone(
            (p.value ?? "").replace(/\s/g, ""),
            manualCountry
          );
          if (phone && phone.length >= 9 && !seen.has(phone)) {
            seen.add(phone);
            added.push(phone);
            gcContacts.push({ name, phone });
          }
        }
      }

      if (added.length === 0) {
        setImportError("No new phone numbers found in your Google Contacts.");
      } else {
        setImportedPhones(prev => [...prev, ...added]);
        setBroadcastAudience("imported");
        // Show in CSV dialog for list naming
        const fakeRows = gcContacts.slice(0, 7).map(c => [c.name, c.phone]);
        const allRows = gcContacts.map(c => [c.name, c.phone]);
        setCsvNameCol(0);
        setCsvPhoneCol(1);
        setCsvListName("Google Contacts Import");
        setCsvDialog({ rows: fakeRows, headers: ["Name", "Phone"], allRows });
        setImportError(
          `✓ Found ${added.length} contacts from Google. Import them into a list below.`
        );
      }
    } catch (e: any) {
      const msg = e?.message ?? "Google import failed";
      if (!msg.includes("popup_closed")) setImportError(msg);
    } finally {
      setGoogleImporting(false);
    }
  }

  const openEdit = async (p: ApparelProduct) => {
    setEditProduct(p);
    const existingDiscount = (p as any).discountPercent
      ? parseFloat(String((p as any).discountPercent))
      : 0;
    setEditForm({
      name: p.name,
      description: p.description ?? "",
      category: p.category,
      gender: p.gender as any,
      type: ((p as any).type ?? "item") as "set" | "item",
      collectionId: (p as any).collectionId
        ? String((p as any).collectionId)
        : "",
      sku: (p as any).sku ?? "",
      price: p.price,
      discountPercent: existingDiscount > 0 ? String(existingDiscount) : "",
      inventory: String(p.inventory),
      productionCost: p.productionCost
        ? String(parseFloat(p.productionCost))
        : "",
      sizesInput: parseJsonArr(p.sizes).join(","),
      colorsInput: parseJsonArr(p.colors).join(","),
      photos: parseJsonArr(p.photos),
      status: p.status as any,
    });
    if ((p as any).type === "set") {
      try {
        const comps = await utils.apparel.getProductComponents.fetch({
          productId: p.id,
        });
        setEditComponents(
          (comps as any[]).map((c: any) => ({
            productId: c.childProductId ?? null,
            quantity: c.quantity ?? 1,
            name: c.name ?? c.customName ?? "",
            description: c.description ?? "",
            category: c.category ?? "",
            gender: c.gender ?? "",
            price: c.price != null ? String(c.price) : "",
            compareAtPrice:
              c.compareAtPrice != null ? String(c.compareAtPrice) : "",
            discountPercent:
              c.discountPercent != null ? String(c.discountPercent) : "",
            productionCost:
              c.productionCost != null ? String(c.productionCost) : "",
            sizesInput: Array.isArray(c.sizes) ? c.sizes.join(",") : "",
            colorsInput: Array.isArray(c.colors) ? c.colors.join(",") : "",
          }))
        );
      } catch {
        setEditComponents([]);
      }
    } else {
      setEditComponents([]);
    }
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.price) {
      toast.error("Name and price are required");
      return;
    }
    const discount = form.discountPercent
      ? parseFloat(form.discountPercent)
      : 0;
    createApparel.mutate({
      name: form.name,
      description: form.description || undefined,
      category: form.category,
      gender: form.gender,
      type: form.type,
      collectionId: form.collectionId ? parseInt(form.collectionId) : undefined,
      sku: form.sku || undefined,
      price: parseFloat(form.price),
      discountPercent: discount > 0 ? discount : undefined,
      inventory: parseInt(form.inventory) || 0,
      productionCost: form.productionCost
        ? parseFloat(form.productionCost)
        : undefined,
      sizes: form.sizesInput
        ? form.sizesInput
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
        : [],
      colors: form.colorsInput
        ? form.colorsInput
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
        : [],
      photos: form.photos,
      componentIds:
        formComponents.length > 0
          ? formComponents
              .filter(c => c.name.trim())
              .map(c => ({
                productId: null,
                customName: c.name,
                quantity: Math.max(1, c.quantity),
                description: c.description || undefined,
                category: c.category || undefined,
                gender: (c.gender as any) || undefined,
                price: c.price ? parseFloat(c.price) : undefined,
                compareAtPrice: c.compareAtPrice
                  ? parseFloat(c.compareAtPrice)
                  : undefined,
                discountPercent: c.discountPercent
                  ? parseFloat(c.discountPercent)
                  : undefined,
                productionCost: c.productionCost
                  ? parseFloat(c.productionCost)
                  : undefined,
                sizes: c.sizesInput
                  ? c.sizesInput
                      .split(",")
                      .map(s => s.trim())
                      .filter(Boolean)
                  : undefined,
                colors: c.colorsInput
                  ? c.colorsInput
                      .split(",")
                      .map(s => s.trim())
                      .filter(Boolean)
                  : undefined,
              }))
          : undefined,
    });
    setFormComponents([]);
  };

  const submitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct) return;
    const discount = editForm.discountPercent
      ? parseFloat(editForm.discountPercent)
      : 0;
    updateApparel.mutate({
      id: editProduct.id,
      name: editForm.name,
      description: editForm.description || undefined,
      category: editForm.category,
      gender: editForm.gender,
      type: editForm.type,
      collectionId: editForm.collectionId
        ? parseInt(editForm.collectionId)
        : null,
      sku: editForm.sku || null,
      price: parseFloat(editForm.price),
      discountPercent: discount > 0 ? discount : null,
      inventory: parseInt(editForm.inventory) || 0,
      productionCost: editForm.productionCost
        ? parseFloat(editForm.productionCost)
        : null,
      sizes: editForm.sizesInput
        ? editForm.sizesInput
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
        : [],
      colors: editForm.colorsInput
        ? editForm.colorsInput
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
        : [],
      photos: editForm.photos,
      status: editForm.status,
      componentIds:
        editComponents.length > 0
          ? editComponents
              .filter(c => c.name.trim())
              .map(c => ({
                productId: null,
                customName: c.name,
                quantity: Math.max(1, c.quantity),
                description: c.description || undefined,
                category: c.category || undefined,
                gender: (c.gender as any) || undefined,
                price: c.price ? parseFloat(c.price) : undefined,
                compareAtPrice: c.compareAtPrice
                  ? parseFloat(c.compareAtPrice)
                  : undefined,
                discountPercent: c.discountPercent
                  ? parseFloat(c.discountPercent)
                  : undefined,
                productionCost: c.productionCost
                  ? parseFloat(c.productionCost)
                  : undefined,
                sizes: c.sizesInput
                  ? c.sizesInput
                      .split(",")
                      .map(s => s.trim())
                      .filter(Boolean)
                  : undefined,
                colors: c.colorsInput
                  ? c.colorsInput
                      .split(",")
                      .map(s => s.trim())
                      .filter(Boolean)
                  : undefined,
              }))
          : undefined,
    });
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">
            You don't have access to the admin panel
          </p>
          <a href="/">
            <Button>Back to Home</Button>
          </a>
        </div>
      </div>
    );
  }

  const navSections = [
    {
      title: "Overview",
      items: [
        {
          tab: "overview",
          icon: <Home className="w-4 h-4" />,
          label: "Overview",
        },
        {
          tab: "analytics",
          icon: <BarChart2 className="w-4 h-4" />,
          label: "Analytics",
        },
      ],
    },
    {
      title: "Listings",
      items: [
        { tab: "stays", icon: <Home className="w-4 h-4" />, label: "Stays" },
        { tab: "rides", icon: <Car className="w-4 h-4" />, label: "Rides" },
        {
          tab: "royale",
          icon: <ShoppingBag className="w-4 h-4" />,
          label: "Royale Wear",
        },
      ],
    },
    {
      title: "Commerce",
      items: [
        {
          tab: "pos",
          icon: <ReceiptText className="w-4 h-4" />,
          label: "Offline Sales POS",
        },
        {
          tab: "orders",
          icon: <ShoppingBag className="w-4 h-4" />,
          label: "Orders",
        },
        {
          tab: "bookings",
          icon: <CheckCircle className="w-4 h-4" />,
          label: "Bookings",
        },
        {
          tab: "escrow",
          icon: <DollarSign className="w-4 h-4" />,
          label: "Escrow",
        },
        {
          tab: "withdrawals",
          icon: <Unlock className="w-4 h-4" />,
          label: "Withdrawals",
        },
      ],
    },
    {
      title: "People",
      items: [
        { tab: "users", icon: <Users className="w-4 h-4" />, label: "Users" },
        {
          tab: "referrals",
          icon: <Gift className="w-4 h-4" />,
          label: "Referrals",
        },
      ],
    },
    {
      title: "Affix Match",
      items: [
        {
          tab: "match-requests",
          icon: <Sparkles className="w-4 h-4" />,
          label: "Match Requests",
        },
      ],
    },
    {
      title: "Marketing",
      items: [
        {
          tab: "broadcast",
          icon: <Send className="w-4 h-4" />,
          label: "Bulk Broadcast",
        },
        { tab: "inbox", icon: <Mail className="w-4 h-4" />, label: "Inbox" },
      ],
    },
    {
      title: "System",
      items: [
        {
          tab: "infrastructure",
          icon: <ServerCog className="w-4 h-4" />,
          label: "Infrastructure",
        },
      ],
    },
  ];

  const tabLabels: Record<string, string> = {
    overview: "Overview",
    analytics: "Analytics",
    stays: "Stays",
    rides: "Rides",
    royale: "Royale Wear",
    orders: "Orders",
    pos: "Offline Sales POS",
    bookings: "Bookings",
    escrow: "Escrow",
    withdrawals: "Withdrawals",
    users: "Users",
    referrals: "Referrals",
    "match-requests": "Affix Match",
    broadcast: "Bulk Broadcast",
    inbox: "Inbox",
    infrastructure: "Infrastructure",
  };

  return (
    <div className="min-h-screen bg-[#0f1117] flex">
      <WhatsAppCallManager
        outbound={waCallTarget}
        onClose={() => setWaCallTarget(null)}
      />
      {/* Edit Product Modal */}
      {editProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold">Edit Product</h3>
              <button
                onClick={() => setEditProduct(null)}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitEdit} className="space-y-4">
              <div>
                <Label>Product Name *</Label>
                <Input
                  className="mt-1"
                  value={editForm.name}
                  onChange={e =>
                    setEditForm(f => ({ ...f, name: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label>Description</Label>
                <textarea
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                  value={editForm.description}
                  onChange={e =>
                    setEditForm(f => ({ ...f, description: e.target.value }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Type</Label>
                  <select
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={editForm.type}
                    onChange={e =>
                      setEditForm(f => ({ ...f, type: e.target.value as any }))
                    }
                  >
                    <option value="item">Individual Item</option>
                    <option value="set">Full Set / Outfit</option>
                  </select>
                </div>
                <div>
                  <Label>Collection</Label>
                  <select
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={editForm.collectionId}
                    onChange={e =>
                      setEditForm(f => ({ ...f, collectionId: e.target.value }))
                    }
                  >
                    <option value="">None</option>
                    {collections.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Category</Label>
                  <select
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={editForm.category}
                    onChange={e =>
                      setEditForm(f => ({ ...f, category: e.target.value }))
                    }
                  >
                    {CATEGORIES.map(c => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Gender</Label>
                  <select
                    className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={editForm.gender}
                    onChange={e => {
                      const nextGender = e.target.value;
                      setEditForm(f => ({
                        ...f,
                        gender: nextGender as any,
                        sizesInput:
                          f.sizesInput === sizesPresetForGender(f.gender)
                            ? sizesPresetForGender(nextGender)
                            : f.sizesInput,
                      }));
                    }}
                  >
                    {GENDER_OPTIONS.map(g => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <Label>SKU</Label>
                <Input
                  className="mt-1"
                  placeholder="e.g. AFX-HD-001"
                  value={editForm.sku}
                  onChange={e =>
                    setEditForm(f => ({ ...f, sku: e.target.value }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Full Price (KSh) *</Label>
                  <Input
                    className="mt-1"
                    type="number"
                    value={editForm.price}
                    onChange={e =>
                      setEditForm(f => ({ ...f, price: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <Label>Discount (%)</Label>
                  <Input
                    className="mt-1"
                    type="number"
                    min="0"
                    max="90"
                    placeholder="blank = no discount"
                    value={editForm.discountPercent}
                    onChange={e =>
                      setEditForm(f => ({
                        ...f,
                        discountPercent: e.target.value,
                      }))
                    }
                  />
                  {editForm.discountPercent && editForm.price && (
                    <p className="text-xs text-accent mt-1 font-medium">
                      Selling: KSh{" "}
                      {(
                        parseFloat(editForm.price) *
                        (1 - parseFloat(editForm.discountPercent) / 100)
                      ).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Inventory</Label>
                  <Input
                    className="mt-1"
                    type="number"
                    value={editForm.inventory}
                    onChange={e =>
                      setEditForm(f => ({ ...f, inventory: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <Label>
                    Production Cost (KSh){" "}
                    <span className="text-[10px] text-orange-600 font-normal">
                      Admin only
                    </span>
                  </Label>
                  <Input
                    className="mt-1"
                    type="number"
                    min="0"
                    placeholder="Unit cost"
                    value={editForm.productionCost}
                    onChange={e =>
                      setEditForm(f => ({
                        ...f,
                        productionCost: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
              <div>
                <Label>Sizes (comma-separated)</Label>
                <Input
                  className="mt-1"
                  placeholder={sizesPresetForGender(editForm.gender)}
                  value={editForm.sizesInput}
                  onChange={e =>
                    setEditForm(f => ({ ...f, sizesInput: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label>Colors (comma-separated)</Label>
                <Input
                  className="mt-1"
                  value={editForm.colorsInput}
                  onChange={e =>
                    setEditForm(f => ({ ...f, colorsInput: e.target.value }))
                  }
                />
              </div>
              <ImageUploader
                value={editForm.photos}
                onChange={photos => setEditForm(f => ({ ...f, photos }))}
                maxImages={5}
                label="Product Photos"
              />

              {/* Set components in edit modal */}
              {editForm.type === "set" && (
                <div className="border border-dashed border-accent/40 rounded-xl p-4 space-y-3">
                  <p className="text-xs font-bold text-accent uppercase tracking-wide flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Set Components
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Each component is sold individually or as part of the set.
                    Photos are inherited from the set product.
                  </p>
                  {editComponents.map((comp, idx) => (
                    <div
                      key={idx}
                      className="bg-muted/50 rounded-lg p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-muted-foreground">
                          Component {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditComponents(cs =>
                              cs.filter((_, i) => i !== idx)
                            )
                          }
                          className="p-1 text-destructive hover:bg-destructive/10 rounded"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="col-span-2">
                          <label className="text-xs text-muted-foreground">
                            Name *
                          </label>
                          <input
                            type="text"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            placeholder="e.g. Hoodie"
                            value={comp.name}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx ? { ...c, name: e.target.value } : c
                                )
                              )
                            }
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="text-xs text-muted-foreground">
                            Description
                          </label>
                          <textarea
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5 resize-none"
                            rows={2}
                            placeholder="Brief description…"
                            value={comp.description ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, description: e.target.value }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Category
                          </label>
                          <select
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            value={comp.category ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, category: e.target.value }
                                    : c
                                )
                              )
                            }
                          >
                            <option value="">— Select —</option>
                            {CATEGORIES.map(c => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Gender
                          </label>
                          <select
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            value={comp.gender ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, gender: e.target.value }
                                    : c
                                )
                              )
                            }
                          >
                            <option value="">—</option>
                            <option value="male">Male</option>
                            <option value="female">Female</option>
                            <option value="kids">Kids</option>
                            <option value="unisex">Unisex</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Price (KSh)
                          </label>
                          <input
                            type="number"
                            min="0"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            placeholder="0"
                            value={comp.price ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, price: e.target.value }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Discount %
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="90"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            placeholder="0"
                            value={comp.discountPercent ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, discountPercent: e.target.value }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Prod. Cost{" "}
                            <span className="text-orange-500">(admin)</span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            placeholder="0"
                            value={comp.productionCost ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, productionCost: e.target.value }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Qty in Set
                          </label>
                          <input
                            type="number"
                            min="1"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            value={comp.quantity}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? {
                                        ...c,
                                        quantity: parseInt(e.target.value) || 1,
                                      }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Sizes (comma-sep)
                          </label>
                          <input
                            type="text"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            placeholder="S,M,L,XL"
                            value={comp.sizesInput ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, sizesInput: e.target.value }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div className="col-span-2">
                          <label className="text-xs text-muted-foreground">
                            Colors (comma-sep)
                          </label>
                          <input
                            type="text"
                            className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                            placeholder="Black,White,Navy"
                            value={comp.colorsInput ?? ""}
                            onChange={e =>
                              setEditComponents(cs =>
                                cs.map((c, i) =>
                                  i === idx
                                    ? { ...c, colorsInput: e.target.value }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                      </div>
                      {comp.price && (
                        <p className="text-xs text-accent font-medium">
                          Selling: KSh{" "}
                          {comp.discountPercent
                            ? (
                                parseFloat(comp.price) *
                                (1 - parseFloat(comp.discountPercent) / 100)
                              ).toLocaleString()
                            : parseFloat(comp.price).toLocaleString()}
                        </p>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() =>
                      setEditComponents(cs => [
                        ...cs,
                        { productId: null, quantity: 1, name: "" },
                      ])
                    }
                  >
                    <Plus className="w-4 h-4 mr-1" /> Add Component
                  </Button>
                </div>
              )}

              <div>
                <Label>Status</Label>
                <select
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={editForm.status}
                  onChange={e =>
                    setEditForm(f => ({ ...f, status: e.target.value as any }))
                  }
                >
                  <option value="active">Active (visible)</option>
                  <option value="draft">Draft (hidden)</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <Button
                  type="submit"
                  className="flex-1 bg-accent text-white hover:bg-accent/90"
                  disabled={updateApparel.isPending}
                >
                  {updateApparel.isPending ? "Saving…" : "Save Changes"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditProduct(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Edit Collection Modal */}
      {editCollection && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold">Edit Collection</h3>
              <button
                onClick={() => setEditCollection(null)}
                className="p-1 hover:bg-muted rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                if (!colEditForm.name) return;
                updateCollection.mutate({
                  id: editCollection.id,
                  ...colEditForm,
                });
              }}
              className="space-y-4"
            >
              <div>
                <Label>Collection Name *</Label>
                <Input
                  className="mt-1"
                  value={colEditForm.name}
                  onChange={e =>
                    setColEditForm(f => ({ ...f, name: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label>Description</Label>
                <textarea
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                  value={colEditForm.description}
                  onChange={e =>
                    setColEditForm(f => ({ ...f, description: e.target.value }))
                  }
                />
              </div>
              <div>
                <Label>Status</Label>
                <select
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={colEditForm.status}
                  onChange={e =>
                    setColEditForm(f => ({
                      ...f,
                      status: e.target.value as any,
                    }))
                  }
                >
                  <option value="active">Active (visible)</option>
                  <option value="draft">Draft (hidden)</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <ImageUploader
                value={colEditForm.coverImages}
                onChange={coverImages =>
                  setColEditForm(f => ({ ...f, coverImages }))
                }
                maxImages={4}
                label="Cover Photos"
              />
              <div className="flex gap-3 pt-2">
                <Button
                  type="submit"
                  className="flex-1 bg-accent text-white hover:bg-accent/90"
                  disabled={updateCollection.isPending}
                >
                  {updateCollection.isPending ? "Saving…" : "Save Changes"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditCollection(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 bg-[#0f1117] border-r border-white/10 sticky top-0 h-screen">
        {/* Logo */}
        <div className="p-5 border-b border-white/10">
          <a href="/" className="flex items-center gap-2.5">
            <AffixLogoMark height={36} tone="dark" />
          </a>
          <div className="mt-3 flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-red-500/20 flex items-center justify-center">
              <span className="text-xs font-bold text-red-400">
                {(user.name ?? "A")[0].toUpperCase()}
              </span>
            </div>
            <div>
              <p className="text-xs font-semibold text-white leading-tight">
                {user.name}
              </p>
              <span className="text-[10px] text-red-400 font-semibold uppercase tracking-wide">
                Administrator
              </span>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-5">
          {navSections.map(section => (
            <div key={section.title}>
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest px-2 mb-1.5">
                {section.title}
              </p>
              {section.items.map(item => (
                <button
                  key={item.tab}
                  onClick={() => setActiveTab(item.tab)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors mb-0.5 ${
                    activeTab === item.tab
                      ? "bg-accent text-white"
                      : "text-white/50 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </nav>

        {/* Bottom */}
        <div className="p-3 border-t border-white/10 space-y-1">
          <a
            href="/"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-white/50 hover:bg-white/10 hover:text-white transition-colors"
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Back to Site</span>
          </a>
          <button
            onClick={() => {
              logout();
              setLocation("/");
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-white/50 hover:bg-white/10 hover:text-red-400 transition-colors"
          >
            <XCircle className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0 bg-background">
        {/* Mobile top bar */}
        <div className="lg:hidden border-b bg-[#0f1117] px-4 py-3 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <AffixLogoMark height={24} tone="dark" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-white/70 text-sm font-medium">
              {tabLabels[activeTab]}
            </span>
            <a
              href="/"
              className="text-white/50 hover:text-white text-xs px-2 py-1 rounded bg-white/10"
            >
              ← Site
            </a>
          </div>
        </div>

        {/* Mobile full-screen menu overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 bg-[#0f1117] flex flex-col overflow-y-auto lg:hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AffixLogoMark height={28} tone="dark" />
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center">
                  <span className="text-sm font-bold text-red-400">
                    {(user.name ?? "A")[0].toUpperCase()}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white leading-tight">
                    {user.name}
                  </p>
                  <span className="text-[10px] text-red-400 font-semibold uppercase tracking-wide">
                    Administrator
                  </span>
                </div>
              </div>
            </div>
            <nav className="flex-1 p-3 space-y-5">
              {navSections.map(section => (
                <div key={section.title}>
                  <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest px-2 mb-1.5">
                    {section.title}
                  </p>
                  {section.items.map(item => (
                    <button
                      key={item.tab}
                      onClick={() => {
                        setActiveTab(item.tab);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors mb-0.5 ${
                        activeTab === item.tab
                          ? "bg-accent text-white"
                          : "text-white/60 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ))}
              <div className="pt-3 border-t border-white/10 space-y-0.5">
                <a
                  href="/"
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm text-white/50 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>Back to Site</span>
                </a>
                <button
                  onClick={() => {
                    logout();
                    setLocation("/");
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm text-white/50 hover:bg-white/10 hover:text-red-400 transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </nav>
          </div>
        )}

        {/* Page header */}
        <div className="border-b bg-muted/20 px-4 lg:px-8 py-4 lg:py-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide mb-0.5">
                Admin Panel
              </p>
              <h1 className="text-2xl font-bold">{tabLabels[activeTab]}</h1>
            </div>
            {stats && activeTab === "overview" && (
              <div className="hidden md:flex items-center gap-3">
                {[
                  { label: "Users", value: stats.totalUsers },
                  { label: "Listings", value: stats.totalListings },
                  { label: "Orders", value: orders.length },
                ].map(s => (
                  <div
                    key={s.label}
                    className="text-center px-4 py-2 bg-card rounded-xl border border-border"
                  >
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="text-lg font-bold">{s.value}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 lg:p-8 overflow-x-hidden">
          {/* Stats row (mobile) — overview only */}
          {stats && activeTab === "overview" && (
            <div className="grid grid-cols-2 md:hidden gap-3 mb-6">
              {[
                { label: "Users", value: stats.totalUsers },
                { label: "Listings", value: stats.totalListings },
                { label: "Orders", value: orders.length },
                { label: "Royale Wear", value: apparelProducts.length },
              ].map(s => (
                <Card key={s.label} className="p-4">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="text-2xl font-bold mt-1">{s.value}</p>
                </Card>
              ))}
            </div>
          )}

          {/* Content */}
          <div>
            {/* Overview */}
            {activeTab === "overview" && (
              <div className="grid md:grid-cols-2 gap-6">
                <Card className="card-premium p-6">
                  <h3 className="text-lg font-semibold mb-4">
                    Platform Health
                  </h3>
                  {[
                    ["API Status", "Operational"],
                    ["Database", "Healthy"],
                    ["Auth", "Active"],
                    ["Storage", "Available"],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between py-2 border-b last:border-0"
                    >
                      <span className="text-muted-foreground text-sm">{k}</span>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-green-500" />
                        <span className="text-sm font-semibold">{v}</span>
                      </div>
                    </div>
                  ))}
                </Card>
                <Card className="card-premium p-6">
                  <h3 className="text-lg font-semibold mb-4">Quick Actions</h3>
                  <div className="space-y-2">
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("analytics")}
                    >
                      <BarChart2 className="w-4 h-4 mr-2" />
                      View Analytics & Financials
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("stays")}
                    >
                      <Home className="w-4 h-4 mr-2" />
                      Manage Stay Listings
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("rides")}
                    >
                      <Car className="w-4 h-4 mr-2" />
                      Manage Ride Listings
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("royale")}
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Royale Wear Product
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("orders")}
                    >
                      <Eye className="w-4 h-4 mr-2" />
                      View Orders & Customer Notes
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("escrow")}
                    >
                      <DollarSign className="w-4 h-4 mr-2" />
                      Manage Escrow & Payouts
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("withdrawals")}
                    >
                      <Unlock className="w-4 h-4 mr-2" />
                      Process Withdrawal Requests
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("bookings")}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Approve / Reject Bookings
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      onClick={() => setActiveTab("users")}
                    >
                      <Users className="w-4 h-4 mr-2" />
                      View All Users
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start text-accent border-accent/40 hover:bg-accent/5"
                      disabled={sendWelcomeEmails.isPending}
                      onClick={() => {
                        if (
                          confirm(
                            "Send a welcome email to ALL registered users? This cannot be undone."
                          )
                        ) {
                          sendWelcomeEmails.mutate();
                        }
                      }}
                    >
                      <Mail className="w-4 h-4 mr-2" />
                      {sendWelcomeEmails.isPending
                        ? "Sending…"
                        : "Send Welcome Email to All Users"}
                    </Button>
                    <Button
                      variant="outline"
                      className="w-full justify-start text-destructive border-destructive/40 hover:bg-destructive/5"
                      disabled={deleteAllOrders.isPending}
                      onClick={() => {
                        if (
                          confirm(
                            "DELETE ALL ORDERS permanently? This cannot be undone."
                          )
                        ) {
                          deleteAllOrders.mutate();
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      {deleteAllOrders.isPending
                        ? "Deleting…"
                        : "Delete All Orders (Test Data)"}
                    </Button>
                  </div>
                </Card>
              </div>
            )}

            {/* ── Analytics ── */}
            {activeTab === "analytics" && <AnalyticsPanel />}
            {activeTab === "infrastructure" && <InfrastructurePanel />}

            {activeTab === "pos" && (
              <AdminPos
                users={users}
                stays={allStays}
                rides={allRides}
                onCreated={() => {
                  void utils.admin.getBookings.invalidate();
                  void utils.admin.getUsers.invalidate();
                  void utils.admin.getAllStays.invalidate();
                  void utils.admin.getAllRides.invalidate();
                  void utils.admin.getOrders.invalidate();
                  void utils.admin.getAllApparelProducts.invalidate();
                }}
              />
            )}

            {/* ── Royale Wear CRUD ── */}
            {activeTab === "royale" && (
              <div>
                {/* Sub-tab switcher */}
                <div className="flex gap-1 mb-6 bg-muted/40 p-1 rounded-xl w-fit">
                  {(["products", "collections"] as const).map(st => (
                    <button
                      key={st}
                      onClick={() => setRoyaleSubTab(st)}
                      className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors capitalize ${royaleSubTab === st ? "bg-accent text-white shadow" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {st === "products"
                        ? `Products (${apparelProducts.length})`
                        : `Collections (${collections.length})`}
                    </button>
                  ))}
                </div>

                {/* ── PRODUCTS sub-tab ── */}
                {royaleSubTab === "products" && (
                  <div className="grid lg:grid-cols-5 gap-6">
                    {/* Create form */}
                    <div className="lg:col-span-2">
                      <Card className="card-premium p-4 sm:p-6">
                        <h3 className="text-lg font-semibold mb-5 flex items-center gap-2">
                          <Plus className="w-5 h-5 text-accent" />
                          Add New Product
                        </h3>
                        <form onSubmit={submitCreate} className="space-y-4">
                          <div>
                            <Label>Name *</Label>
                            <Input
                              className="mt-1"
                              placeholder="e.g. Premium Hoodie"
                              value={form.name}
                              onChange={e =>
                                setForm(f => ({ ...f, name: e.target.value }))
                              }
                            />
                          </div>
                          <div>
                            <Label>Description</Label>
                            <textarea
                              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px]"
                              placeholder="Product description…"
                              value={form.description}
                              onChange={e =>
                                setForm(f => ({
                                  ...f,
                                  description: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Type</Label>
                              <select
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={form.type}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    type: e.target.value as any,
                                  }))
                                }
                              >
                                <option value="item">Individual Item</option>
                                <option value="set">Full Set / Outfit</option>
                              </select>
                            </div>
                            <div>
                              <Label>Collection</Label>
                              <select
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={form.collectionId}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    collectionId: e.target.value,
                                  }))
                                }
                              >
                                <option value="">None</option>
                                {collections.map(c => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Category *</Label>
                              <select
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={form.category}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    category: e.target.value,
                                  }))
                                }
                              >
                                {CATEGORIES.map(c => (
                                  <option key={c}>{c}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <Label>Gender</Label>
                              <select
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                value={form.gender}
                                onChange={e => {
                                  const nextGender = e.target.value;
                                  setForm(f => ({
                                    ...f,
                                    gender: nextGender as any,
                                    sizesInput:
                                      f.sizesInput ===
                                      sizesPresetForGender(f.gender)
                                        ? sizesPresetForGender(nextGender)
                                        : f.sizesInput,
                                  }));
                                }}
                              >
                                {GENDER_OPTIONS.map(g => (
                                  <option key={g.value} value={g.value}>
                                    {g.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div>
                            <Label>
                              SKU{" "}
                              <span className="text-[10px] text-muted-foreground font-normal">
                                optional
                              </span>
                            </Label>
                            <Input
                              className="mt-1"
                              placeholder="e.g. AFX-HD-001"
                              value={form.sku}
                              onChange={e =>
                                setForm(f => ({ ...f, sku: e.target.value }))
                              }
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Full Price (KSh) *</Label>
                              <Input
                                className="mt-1"
                                type="number"
                                placeholder="2500"
                                value={form.price}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    price: e.target.value,
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <Label>Discount (%)</Label>
                              <Input
                                className="mt-1"
                                type="number"
                                min="0"
                                max="90"
                                placeholder="e.g. 20"
                                value={form.discountPercent}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    discountPercent: e.target.value,
                                  }))
                                }
                              />
                              {form.discountPercent && form.price && (
                                <p className="text-xs text-accent mt-1 font-medium">
                                  Selling: KSh{" "}
                                  {(
                                    parseFloat(form.price) *
                                    (1 - parseFloat(form.discountPercent) / 100)
                                  ).toLocaleString()}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <Label>Inventory</Label>
                              <Input
                                className="mt-1"
                                type="number"
                                placeholder="10"
                                value={form.inventory}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    inventory: e.target.value,
                                  }))
                                }
                              />
                            </div>
                            <div>
                              <Label>
                                Production Cost (KSh){" "}
                                <span className="text-[10px] text-orange-600 font-normal">
                                  Admin only
                                </span>
                              </Label>
                              <Input
                                className="mt-1"
                                type="number"
                                min="0"
                                placeholder="Unit cost"
                                value={form.productionCost}
                                onChange={e =>
                                  setForm(f => ({
                                    ...f,
                                    productionCost: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          </div>
                          <div>
                            <Label>Sizes (comma-separated)</Label>
                            <Input
                              className="mt-1"
                              placeholder={sizesPresetForGender(form.gender)}
                              value={form.sizesInput}
                              onChange={e =>
                                setForm(f => ({
                                  ...f,
                                  sizesInput: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div>
                            <Label>Colors (comma-separated)</Label>
                            <Input
                              className="mt-1"
                              placeholder="Black,White,Navy Blue"
                              value={form.colorsInput}
                              onChange={e =>
                                setForm(f => ({
                                  ...f,
                                  colorsInput: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <ImageUploader
                            value={form.photos}
                            onChange={photos =>
                              setForm(f => ({ ...f, photos }))
                            }
                            maxImages={5}
                            label="Product Photos"
                          />

                          {/* Set components */}
                          {form.type === "set" && (
                            <div className="border border-dashed border-accent/40 rounded-xl p-4 space-y-3">
                              <p className="text-xs font-bold text-accent uppercase tracking-wide flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5" /> Set
                                Components
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Photos are inherited from the set product — no
                                upload needed per component.
                              </p>
                              {formComponents.map((comp, idx) => (
                                <div
                                  key={idx}
                                  className="bg-muted/50 rounded-lg p-3 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-muted-foreground">
                                      Component {idx + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setFormComponents(cs =>
                                          cs.filter((_, i) => i !== idx)
                                        )
                                      }
                                      className="p-1 text-destructive hover:bg-destructive/10 rounded"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="col-span-2">
                                      <label className="text-xs text-muted-foreground">
                                        Name *
                                      </label>
                                      <input
                                        type="text"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        placeholder="e.g. Hoodie"
                                        value={comp.name}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? { ...c, name: e.target.value }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="col-span-2">
                                      <label className="text-xs text-muted-foreground">
                                        Description
                                      </label>
                                      <textarea
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5 resize-none"
                                        rows={2}
                                        placeholder="Brief description…"
                                        value={comp.description ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    description: e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Category
                                      </label>
                                      <select
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        value={comp.category ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    category: e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      >
                                        <option value="">— Select —</option>
                                        {CATEGORIES.map(c => (
                                          <option key={c} value={c}>
                                            {c}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Gender
                                      </label>
                                      <select
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        value={comp.gender ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    gender: e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      >
                                        <option value="">—</option>
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                        <option value="kids">Kids</option>
                                        <option value="unisex">Unisex</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Price (KSh)
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        placeholder="0"
                                        value={comp.price ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    price: e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Discount %
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        max="90"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        placeholder="0"
                                        value={comp.discountPercent ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    discountPercent:
                                                      e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Prod. Cost{" "}
                                        <span className="text-orange-500">
                                          (admin)
                                        </span>
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        placeholder="0"
                                        value={comp.productionCost ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    productionCost:
                                                      e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Qty in Set
                                      </label>
                                      <input
                                        type="number"
                                        min="1"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        value={comp.quantity}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    quantity:
                                                      parseInt(
                                                        e.target.value
                                                      ) || 1,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div>
                                      <label className="text-xs text-muted-foreground">
                                        Sizes (comma-sep)
                                      </label>
                                      <input
                                        type="text"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        placeholder="S,M,L,XL"
                                        value={comp.sizesInput ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    sizesInput: e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="col-span-2">
                                      <label className="text-xs text-muted-foreground">
                                        Colors (comma-sep)
                                      </label>
                                      <input
                                        type="text"
                                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm mt-0.5"
                                        placeholder="Black,White,Navy"
                                        value={comp.colorsInput ?? ""}
                                        onChange={e =>
                                          setFormComponents(cs =>
                                            cs.map((c, i) =>
                                              i === idx
                                                ? {
                                                    ...c,
                                                    colorsInput: e.target.value,
                                                  }
                                                : c
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                  </div>
                                  {comp.price && (
                                    <p className="text-xs text-accent font-medium">
                                      Selling: KSh{" "}
                                      {comp.discountPercent
                                        ? (
                                            parseFloat(comp.price) *
                                            (1 -
                                              parseFloat(comp.discountPercent) /
                                                100)
                                          ).toLocaleString()
                                        : parseFloat(
                                            comp.price
                                          ).toLocaleString()}
                                    </p>
                                  )}
                                </div>
                              ))}
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="w-full"
                                onClick={() =>
                                  setFormComponents(cs => [
                                    ...cs,
                                    { productId: null, quantity: 1, name: "" },
                                  ])
                                }
                              >
                                <Plus className="w-4 h-4 mr-1" /> Add Component
                              </Button>
                            </div>
                          )}

                          <Button
                            type="submit"
                            className="w-full bg-accent text-white hover:bg-accent/90"
                            disabled={createApparel.isPending}
                          >
                            {createApparel.isPending
                              ? "Publishing…"
                              : "Publish Product"}
                          </Button>
                        </form>
                      </Card>
                    </div>

                    {/* Products list */}
                    <div className="lg:col-span-3">
                      <h3 className="text-lg font-semibold mb-4">
                        All Products ({apparelProducts.length})
                      </h3>
                      {apparelProducts.length === 0 ? (
                        <Card className="card-premium p-12 text-center">
                          <ShoppingBag className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
                          <p className="text-muted-foreground">
                            No products yet. Add your first one using the form.
                          </p>
                        </Card>
                      ) : (
                        <div className="space-y-3">
                          {apparelProducts.map(p => (
                            <Card key={p.id} className="card-premium p-4">
                              <div className="flex items-start gap-4">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    <h4 className="font-semibold truncate">
                                      {p.name}
                                    </h4>
                                    {(p as any).type === "set" && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent/10 text-accent flex-shrink-0">
                                        SET
                                      </span>
                                    )}
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${p.status === "active" ? "bg-green-100 text-green-700" : p.status === "draft" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}
                                    >
                                      {p.status}
                                    </span>
                                  </div>
                                  <p className="text-sm text-muted-foreground">
                                    {p.category} · {p.gender} · {ksh(p.price)} ·{" "}
                                    {p.inventory} in stock
                                    {(p as any).discountPercent &&
                                      parseFloat(
                                        String((p as any).discountPercent)
                                      ) > 0 && (
                                        <span className="text-red-500">
                                          {" "}
                                          -
                                          {Math.round(
                                            parseFloat(
                                              String((p as any).discountPercent)
                                            )
                                          )}
                                          %
                                        </span>
                                      )}
                                    {p.productionCost && (
                                      <span className="text-orange-600">
                                        {" "}
                                        · Cost: {ksh(p.productionCost)}
                                      </span>
                                    )}
                                  </p>
                                  {(p as any).collectionId && (
                                    <p className="text-xs text-accent mt-0.5">
                                      {collections.find(
                                        c => c.id === (p as any).collectionId
                                      )?.name ??
                                        `Collection #${(p as any).collectionId}`}
                                    </p>
                                  )}
                                  <div className="flex flex-wrap gap-1 mt-1.5">
                                    {parseJsonArr(p.sizes)
                                      .slice(0, 6)
                                      .map(s => (
                                        <span
                                          key={s}
                                          className="text-xs bg-muted px-1.5 py-0.5 rounded"
                                        >
                                          {s}
                                        </span>
                                      ))}
                                  </div>
                                </div>
                              </div>
                              <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-border">
                                <button
                                  onClick={() => openEdit(p)}
                                  className="flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-semibold bg-muted hover:bg-accent hover:text-white transition-colors"
                                >
                                  <Pencil className="w-4 h-4" /> Edit
                                </button>
                                <button
                                  onClick={() =>
                                    toggleApparel.mutate({
                                      id: p.id,
                                      status:
                                        p.status === "active"
                                          ? "inactive"
                                          : "active",
                                    })
                                  }
                                  className={`flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-semibold transition-colors ${p.status === "active" ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-yellow-50 text-yellow-700 hover:bg-yellow-100"}`}
                                >
                                  {p.status === "active" ? (
                                    <ToggleRight className="w-4 h-4" />
                                  ) : (
                                    <ToggleLeft className="w-4 h-4" />
                                  )}
                                  {p.status === "active" ? "Disable" : "Enable"}
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm(`Delete "${p.name}"?`))
                                      deleteApparel.mutate({ id: p.id });
                                  }}
                                  className="flex items-center justify-center gap-1.5 px-2 py-2.5 rounded-lg text-xs font-semibold bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" /> Delete
                                </button>
                              </div>
                            </Card>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ── COLLECTIONS sub-tab ── */}
                {royaleSubTab === "collections" && (
                  <div className="grid lg:grid-cols-5 gap-8">
                    {/* Create collection form */}
                    <div className="lg:col-span-2">
                      <Card className="card-premium p-6">
                        <h3 className="text-lg font-semibold mb-5 flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-accent" />
                          New Collection
                        </h3>
                        <form
                          onSubmit={e => {
                            e.preventDefault();
                            if (!colForm.name) {
                              toast.error("Name required");
                              return;
                            }
                            createCollection.mutate(colForm);
                          }}
                          className="space-y-4"
                        >
                          <div>
                            <Label>Collection Name *</Label>
                            <Input
                              className="mt-1"
                              placeholder="e.g. Summer Royale 2025"
                              value={colForm.name}
                              onChange={e =>
                                setColForm(f => ({
                                  ...f,
                                  name: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div>
                            <Label>Description</Label>
                            <textarea
                              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px]"
                              placeholder="Describe this collection…"
                              value={colForm.description}
                              onChange={e =>
                                setColForm(f => ({
                                  ...f,
                                  description: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div>
                            <Label>Status</Label>
                            <select
                              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                              value={colForm.status}
                              onChange={e =>
                                setColForm(f => ({
                                  ...f,
                                  status: e.target.value as any,
                                }))
                              }
                            >
                              <option value="active">Active (visible)</option>
                              <option value="draft">Draft (hidden)</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          </div>
                          <ImageUploader
                            value={colForm.coverImages}
                            onChange={coverImages =>
                              setColForm(f => ({ ...f, coverImages }))
                            }
                            maxImages={4}
                            label="Cover Photos (up to 4)"
                          />
                          <Button
                            type="submit"
                            className="w-full bg-accent text-white hover:bg-accent/90"
                            disabled={createCollection.isPending}
                          >
                            {createCollection.isPending
                              ? "Creating…"
                              : "Create Collection"}
                          </Button>
                        </form>
                      </Card>
                    </div>

                    {/* Collections list */}
                    <div className="lg:col-span-3">
                      <h3 className="text-lg font-semibold mb-4">
                        All Collections ({collections.length})
                      </h3>
                      {collections.length === 0 ? (
                        <Card className="card-premium p-12 text-center">
                          <Sparkles className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
                          <p className="text-muted-foreground">
                            No collections yet.
                          </p>
                        </Card>
                      ) : (
                        <div className="space-y-3">
                          {collections.map((col: any) => (
                            <Card key={col.id} className="card-premium p-4">
                              <div className="flex items-start gap-4">
                                {/* Cover thumbnail */}
                                {((col.coverImages as string[] | null) ?? [])
                                  .length > 0 ? (
                                  <img
                                    src={(col.coverImages as string[])[0]}
                                    alt=""
                                    className="w-16 h-16 rounded-lg object-cover flex-shrink-0 border border-border"
                                  />
                                ) : (
                                  <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 border border-border">
                                    <Sparkles className="w-6 h-6 text-muted-foreground/40" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                                    <h4 className="font-semibold">
                                      {col.name}
                                    </h4>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${col.status === "active" ? "bg-green-100 text-green-700" : col.status === "draft" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}
                                    >
                                      {col.status}
                                    </span>
                                  </div>
                                  {col.description && (
                                    <p className="text-sm text-muted-foreground line-clamp-2">
                                      {col.description}
                                    </p>
                                  )}
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {
                                      apparelProducts.filter(
                                        p => (p as any).collectionId === col.id
                                      ).length
                                    }{" "}
                                    product(s) ·{" "}
                                    <a
                                      href={`/collections/${col.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-accent hover:underline"
                                    >
                                      View page
                                    </a>
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                  <button
                                    onClick={() => {
                                      setEditCollection(col);
                                      setColEditForm({
                                        name: col.name,
                                        description: col.description ?? "",
                                        coverImages:
                                          (col.coverImages as string[]) ?? [],
                                        status: col.status,
                                      });
                                    }}
                                    className="p-1.5 hover:bg-muted rounded text-muted-foreground hover:text-accent transition-colors"
                                    title="Edit"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (
                                        confirm(
                                          `Delete collection "${col.name}"?`
                                        )
                                      )
                                        deleteCollection.mutate({ id: col.id });
                                    }}
                                    className="p-1.5 hover:bg-muted rounded text-muted-foreground hover:text-destructive transition-colors"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </Card>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Orders */}
            {activeTab === "orders" && (
              <div className="space-y-4">
                {orders.length === 0 && (
                  <Card className="card-premium p-12 text-center text-muted-foreground">
                    No orders yet.
                  </Card>
                )}
                {orders.map(order => {
                  const isPickup =
                    order.shippingMethod === "In Store Pick Up" ||
                    order.shippingAddress === "In Store Pick Up";
                  const isExpanded = expandedOrder === order.id;
                  const detail = isExpanded ? orderDetail : undefined;
                  const trackingVal =
                    trackingInputs[order.id] ?? order.trackingNumber ?? "";
                  return (
                    <Card key={order.id} className="card-premium p-6">
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <h3 className="font-semibold">
                              {order.orderNumber ?? `Order #${order.id}`}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${
                                order.status === "delivered"
                                  ? "bg-green-100 text-green-700"
                                  : order.status === "ready_for_delivery"
                                    ? "bg-teal-100 text-teal-700"
                                    : order.status === "processing"
                                      ? "bg-blue-100 text-blue-700"
                                      : order.status === "shipped"
                                        ? "bg-purple-100 text-purple-700"
                                        : order.status === "cancelled"
                                          ? "bg-red-100 text-red-700"
                                          : "bg-yellow-100 text-yellow-700"
                              }`}
                            >
                              {order.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Client #{order.clientId} ·{" "}
                            {new Date(order.createdAt).toLocaleString("en-KE", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </p>
                        </div>
                        <p className="font-bold text-lg flex-shrink-0">
                          {order.total ? ksh(order.total) : "—"}
                        </p>
                      </div>

                      {/* Shipping summary — always visible */}
                      <div className="flex items-start gap-2 mb-3 p-3 bg-muted/40 rounded-lg">
                        {isPickup ? (
                          <Store className="w-4 h-4 text-accent flex-shrink-0 mt-0.5" />
                        ) : (
                          <Truck className="w-4 h-4 text-accent flex-shrink-0 mt-0.5" />
                        )}
                        <div className="text-sm min-w-0">
                          <span className="font-medium">
                            {isPickup
                              ? "In Store Pick Up"
                              : (order.shippingMethod ?? "Delivery")}
                          </span>
                          {!isPickup && order.shippingAddress && (
                            <p className="text-muted-foreground truncate">
                              {order.shippingAddress}
                            </p>
                          )}
                          {order.trackingNumber && (
                            <p className="text-muted-foreground flex items-center gap-1 mt-0.5">
                              <Package className="w-3 h-3" /> Tracking:{" "}
                              <strong className="text-foreground font-mono">
                                {order.trackingNumber}
                              </strong>
                            </p>
                          )}
                        </div>
                        {parseFloat(String(order.shippingCost ?? 0)) > 0 && (
                          <span className="ml-auto text-sm font-semibold flex-shrink-0">
                            {ksh(order.shippingCost!)}
                          </span>
                        )}
                      </div>

                      {(order as any).source === "offline_pos" &&
                        (() => {
                          const draft = offlineOrderPayments[order.id] ?? {
                            paymentStatus: ((order as any).paymentStatus ??
                              "awaiting_payment") as
                              | "awaiting_payment"
                              | "partial_payment"
                              | "paid",
                            amountPaid: String((order as any).amountPaid ?? 0),
                          };
                          return (
                            <div className="w-full sm:w-56 space-y-2 rounded-lg border p-3 mb-3">
                              <p className="text-xs font-bold">
                                Update offline payment
                              </p>
                              <select
                                className="w-full h-9 rounded border bg-background px-2 text-sm"
                                value={draft.paymentStatus}
                                onChange={e => {
                                  const paymentStatus = e.target
                                    .value as typeof draft.paymentStatus;
                                  setOfflineOrderPayments({
                                    ...offlineOrderPayments,
                                    [order.id]: {
                                      paymentStatus,
                                      amountPaid:
                                        paymentStatus === "paid"
                                          ? String(order.total)
                                          : paymentStatus === "awaiting_payment"
                                            ? "0"
                                            : draft.amountPaid,
                                    },
                                  });
                                }}
                              >
                                <option value="awaiting_payment">
                                  Awaiting payment
                                </option>
                                <option value="partial_payment">
                                  Partial payment
                                </option>
                                <option value="paid">Paid</option>
                              </select>
                              <Input
                                type="number"
                                min="0"
                                max={order.total}
                                value={draft.amountPaid}
                                onChange={e =>
                                  setOfflineOrderPayments({
                                    ...offlineOrderPayments,
                                    [order.id]: {
                                      ...draft,
                                      amountPaid: e.target.value,
                                    },
                                  })
                                }
                              />
                              <Button
                                type="button"
                                size="sm"
                                className="w-full"
                                disabled={updateOfflineOrderPayment.isPending}
                                onClick={() =>
                                  updateOfflineOrderPayment.mutate({
                                    orderId: order.id,
                                    paymentStatus: draft.paymentStatus,
                                    amountPaid: Number(draft.amountPaid),
                                  })
                                }
                              >
                                Save payment
                              </Button>
                            </div>
                          );
                        })()}

                      {/* Controls row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setExpandedOrder(isExpanded ? null : order.id)
                          }
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          {isExpanded ? "Hide Details" : "View Items & Notes"}
                        </Button>
                        <select
                          className="text-sm border rounded px-2 py-1.5 bg-background"
                          value={order.status}
                          onChange={e =>
                            updateOrderStatus.mutate({
                              orderId: order.id,
                              status: e.target.value as any,
                            })
                          }
                        >
                          {[
                            "awaiting_payment",
                            "pending",
                            "processing",
                            "ready_for_delivery",
                            "shipped",
                            "delivered",
                            "cancelled",
                          ].map(s => (
                            <option key={s} value={s}>
                              {s.replace(/_/g, " ")}
                            </option>
                          ))}
                        </select>
                        {/* Tracking number — useful when shipping */}
                        <div className="flex items-center gap-1 ml-auto">
                          <Input
                            className="h-8 text-xs w-40 font-mono"
                            placeholder="Tracking number…"
                            value={trackingVal}
                            onChange={e =>
                              setTrackingInputs(t => ({
                                ...t,
                                [order.id]: e.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!trackingVal || updateTracking.isPending}
                            onClick={() =>
                              updateTracking.mutate({
                                orderId: order.id,
                                trackingNumber: trackingVal,
                              })
                            }
                          >
                            Save
                          </Button>
                        </div>
                      </div>

                      {/* Expanded items + client info */}
                      {isExpanded && detail && (
                        <div className="border-t mt-4 pt-4 space-y-4">
                          {/* Client */}
                          {(detail as any).client && (
                            <div className="flex items-center gap-3 p-3 bg-muted/30 rounded-lg">
                              <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center font-bold text-sm text-accent flex-shrink-0">
                                {((detail as any).client.name ??
                                  "?")[0].toUpperCase()}
                              </div>
                              <div className="text-sm min-w-0">
                                <p className="font-semibold">
                                  {(detail as any).client.name}
                                </p>
                                <p className="text-muted-foreground truncate">
                                  {(detail as any).client.email}
                                </p>
                                {(detail as any).client.phone && (
                                  <p className="text-foreground font-mono text-xs mt-0.5">
                                    📞 {(detail as any).client.phone}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Order totals */}
                          <div className="text-sm space-y-1 pb-3 border-b">
                            <div className="flex justify-between text-muted-foreground">
                              <span>Subtotal</span>
                              <span>{ksh(order.subtotal ?? 0)}</span>
                            </div>
                            {parseFloat(String(order.shippingCost ?? 0)) >
                              0 && (
                              <div className="flex justify-between text-muted-foreground">
                                <span>Shipping</span>
                                <span>{ksh(order.shippingCost!)}</span>
                              </div>
                            )}
                            <div className="flex justify-between font-bold">
                              <span>Total</span>
                              <span>{ksh(order.total ?? 0)}</span>
                            </div>
                          </div>

                          {/* Items */}
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Items
                          </p>
                          {(detail.items as any[]).length === 0 && (
                            <p className="text-sm text-muted-foreground">
                              No items found.
                            </p>
                          )}
                          {(detail.items as any[]).map(
                            (item: any, idx: number) => (
                              <div
                                key={idx}
                                className="bg-muted/40 rounded-lg p-4"
                              >
                                <div className="flex items-start gap-3">
                                  {/* Product photo */}
                                  {item.productPhoto ? (
                                    <img
                                      src={item.productPhoto}
                                      alt={item.productName}
                                      className="w-16 h-16 rounded-lg object-cover flex-shrink-0 border border-border"
                                    />
                                  ) : (
                                    <div className="w-16 h-16 rounded-lg bg-muted flex items-center justify-center flex-shrink-0 border border-border">
                                      <ShoppingBag className="w-6 h-6 text-muted-foreground/50" />
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0 space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="font-semibold text-sm leading-tight">
                                        {item.productName ??
                                          `Product #${item.productId}`}
                                      </p>
                                      <p className="text-sm font-bold flex-shrink-0">
                                        {ksh(
                                          parseFloat(
                                            String(item.pricePerUnit)
                                          ) * item.quantity
                                        )}
                                      </p>
                                    </div>
                                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                                      <span>
                                        Qty:{" "}
                                        <strong className="text-foreground">
                                          {item.quantity}
                                        </strong>
                                      </span>
                                      {item.size && (
                                        <span>
                                          Size:{" "}
                                          <strong className="text-foreground">
                                            {item.size}
                                          </strong>
                                        </span>
                                      )}
                                      {item.color && (
                                        <span className="flex items-center gap-1.5">
                                          <span
                                            className="w-4 h-4 rounded-full border border-border flex-shrink-0 inline-block"
                                            style={{
                                              backgroundColor:
                                                item.color.startsWith("#")
                                                  ? item.color
                                                  : item.color.toLowerCase(),
                                            }}
                                            title={item.color}
                                          />
                                          <strong className="text-foreground">
                                            {item.color}
                                          </strong>
                                        </span>
                                      )}
                                      <span className="text-muted-foreground">
                                        {ksh(item.pricePerUnit)} each
                                      </span>
                                    </div>
                                    {item.customMeasurements && (
                                      <p className="text-xs">
                                        <span className="text-muted-foreground">
                                          Measurements:{" "}
                                        </span>
                                        <strong className="text-foreground">
                                          {item.customMeasurements}
                                        </strong>
                                      </p>
                                    )}
                                  </div>
                                </div>
                                {item.notes && (
                                  <div className="bg-accent/10 border border-accent/20 rounded px-3 py-2 mt-3">
                                    <p className="text-xs font-semibold text-accent mb-0.5">
                                      Customer Note
                                    </p>
                                    <p className="text-sm text-foreground">
                                      {item.notes}
                                    </p>
                                  </div>
                                )}
                              </div>
                            )
                          )}

                          {/* Delivery details */}
                          <div className="space-y-2 text-sm">
                            {(order as any).contactPhone && (
                              <div className="flex items-center gap-2">
                                <span className="text-muted-foreground">
                                  📞 Phone:
                                </span>
                                <span className="font-medium font-mono">
                                  {(order as any).contactPhone}
                                </span>
                              </div>
                            )}
                            {(order as any).contactEmail && (
                              <div className="flex items-center gap-2">
                                <span className="text-muted-foreground">
                                  ✉️ Email:
                                </span>
                                <span className="font-medium">
                                  {(order as any).contactEmail}
                                </span>
                              </div>
                            )}
                            {!isPickup && order.shippingAddress && (
                              <div className="flex items-start gap-2">
                                <MapPin className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                                <div>
                                  <p className="font-medium">
                                    Delivery Address
                                  </p>
                                  <p className="text-muted-foreground">
                                    {order.shippingAddress}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}

            {/* ── Stays CRUD ── */}
            {activeTab === "stays" && (
              <div className="space-y-4">
                {/* Add stay for host */}
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {allStays.length} stays
                  </p>
                  <Button
                    size="sm"
                    className="bg-accent text-white"
                    onClick={() => setShowCreateStay(!showCreateStay)}
                  >
                    {showCreateStay ? "✕ Cancel" : "+ Add Stay for Host"}
                  </Button>
                </div>
                {showCreateStay && (
                  <Card className="p-5 border-accent/30 bg-accent/5 space-y-4">
                    <p className="font-semibold text-sm">
                      Create Stay Listing for a Host
                    </p>
                    <div>
                      <Label className="text-xs font-semibold mb-1 block">
                        Host Account *
                      </Label>
                      <div className="relative mb-1.5">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <Input
                          placeholder="Search hosts by name or email…"
                          value={hostSearch}
                          onChange={e => setHostSearch(e.target.value)}
                          className="h-8 text-sm pl-8"
                        />
                      </div>
                      <select
                        value={createListingHostId}
                        onChange={e => setCreateListingHostId(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="">— Select host —</option>
                        {hostOptions.map((u: any) => (
                          <option key={u.id} value={u.id}>
                            {u.name || u.email} ({u.email})
                          </option>
                        ))}
                      </select>
                      {hostSearchQuery && (
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {hostOptions.length} match
                          {hostOptions.length === 1 ? "" : "es"}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        <Label className="text-xs font-semibold mb-1 block">
                          Title *
                        </Label>
                        <Input
                          placeholder="e.g. Cozy Studio in Westlands"
                          value={newStayForm.title}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              title: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs font-semibold mb-1 block">
                          Location *
                        </Label>
                        <Input
                          placeholder="e.g. Westlands, Nairobi"
                          value={newStayForm.location}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              location: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Host Payout per Night (KSh) *
                        </Label>
                        <Input
                          type="number"
                          placeholder="3500"
                          value={newStayForm.pricePerNight}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              pricePerNight: e.target.value,
                            }))
                          }
                        />
                        <p className="mt-1 text-xs text-muted-foreground">
                          This is the payout amount. A 10% commission will be added to the client price.
                        </p>
                      </div>
                      <div>
                        <Label>Minimum booking nights *</Label>
                        <Input
                          required
                          aria-label="Minimum booking days"
                          type="number"
                          min="1"
                          max="365"
                          step="1"
                          value={newStayForm.minimumBookingDays}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              minimumBookingDays: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Max Guests
                        </Label>
                        <Input
                          type="number"
                          value={newStayForm.maxGuests}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              maxGuests: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Bedrooms
                        </Label>
                        <Input
                          type="number"
                          value={newStayForm.bedrooms}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              bedrooms: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs font-semibold mb-1 block">
                          Description
                        </Label>
                        <Textarea
                          rows={3}
                          value={newStayForm.description}
                          onChange={e =>
                            setNewStayForm(f => ({
                              ...f,
                              description: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs font-semibold mb-1 block">
                        Photos
                      </Label>
                      <ImageUploader
                        value={newStayPhotos}
                        onChange={setNewStayPhotos}
                        maxImages={50}
                        label="Add Photos"
                      />
                    </div>
                    <Button
                      className="w-full bg-accent text-white"
                      disabled={
                        createStayForHost.isPending ||
                        !createListingHostId ||
                        !newStayForm.title ||
                        !newStayForm.location ||
                        !newStayForm.pricePerNight ||
                        !Number.isInteger(
                          Number(newStayForm.minimumBookingDays)
                        ) ||
                        Number(newStayForm.minimumBookingDays) < 1
                      }
                      onClick={() =>
                        createStayForHost.mutate({
                          hostId: Number(createListingHostId),
                          title: newStayForm.title,
                          location: newStayForm.location,
                          pricePerNight: Number(newStayForm.pricePerNight),
                          minimumBookingDays: Number(
                            newStayForm.minimumBookingDays
                          ),
                          maxGuests: Number(newStayForm.maxGuests) || 2,
                          bedrooms: Number(newStayForm.bedrooms) || 1,
                          description: newStayForm.description || undefined,
                          photos:
                            newStayPhotos.length > 0
                              ? newStayPhotos
                              : undefined,
                          status: "active",
                        })
                      }
                    >
                      {createStayForHost.isPending
                        ? "Creating…"
                        : `Create Stay Listing${newStayPhotos.length > 0 ? ` (${newStayPhotos.length} photos)` : ""}`}
                    </Button>
                  </Card>
                )}
                {allStays.length === 0 && !showCreateStay && (
                  <Card className="card-premium p-12 text-center text-muted-foreground">
                    No stays yet.
                  </Card>
                )}
                {allStays.map((s: any) => (
                  <AdminListingCard
                    key={s.id}
                    item={s}
                    type="stay"
                    onStatusChange={status =>
                      updateStayStatus.mutate({
                        id: s.id,
                        status: status as any,
                      })
                    }
                    onDelete={() => {
                      if (confirm(`Delete "${s.title}"?`))
                        deleteStay.mutate({ id: s.id });
                    }}
                  />
                ))}
              </div>
            )}

            {/* ── Rides CRUD ── */}
            {activeTab === "rides" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {allRides.length} rides
                  </p>
                  <Button
                    size="sm"
                    className="bg-accent text-white"
                    onClick={() => setShowCreateRide(!showCreateRide)}
                  >
                    {showCreateRide ? "✕ Cancel" : "+ Add Ride for Host"}
                  </Button>
                </div>
                {showCreateRide && (
                  <Card className="p-5 border-accent/30 bg-accent/5 space-y-4">
                    <p className="font-semibold text-sm">
                      Create Ride Listing for a Host
                    </p>
                    <div>
                      <Label className="text-xs font-semibold mb-1 block">
                        Host Account *
                      </Label>
                      <div className="relative mb-1.5">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <Input
                          placeholder="Search hosts by name or email…"
                          value={hostSearch}
                          onChange={e => setHostSearch(e.target.value)}
                          className="h-8 text-sm pl-8"
                        />
                      </div>
                      <select
                        value={createListingHostId}
                        onChange={e => setCreateListingHostId(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      >
                        <option value="">— Select host —</option>
                        {hostOptions.map((u: any) => (
                          <option key={u.id} value={u.id}>
                            {u.name || u.email} ({u.email})
                          </option>
                        ))}
                      </select>
                      {hostSearchQuery && (
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {hostOptions.length} match
                          {hostOptions.length === 1 ? "" : "es"}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2">
                        <Label className="text-xs font-semibold mb-1 block">
                          Listing Title / Name *
                        </Label>
                        <Input
                          placeholder="e.g. Toyota Axio 2018 — Self Drive"
                          value={newRideForm.title}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              title: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Make *
                        </Label>
                        <Input
                          placeholder="e.g. Toyota"
                          value={newRideForm.make}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              make: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Model *
                        </Label>
                        <Input
                          placeholder="e.g. Axio"
                          value={newRideForm.model}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              model: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Year
                        </Label>
                        <Input
                          type="number"
                          placeholder="2022"
                          value={newRideForm.year}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              year: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Host Payout per Day (KSh) *
                        </Label>
                        <Input
                          type="number"
                          placeholder="4000"
                          value={newRideForm.pricePerDay}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              pricePerDay: e.target.value,
                            }))
                          }
                        />
                        <p className="mt-1 text-xs text-muted-foreground">
                          This is the payout amount. A 10% commission will be added to the client price.
                        </p>
                      </div>
                      <div>
                        <Label>Minimum booking days *</Label>
                        <Input
                          required
                          aria-label="Minimum booking days"
                          type="number"
                          min="1"
                          max="365"
                          step="1"
                          value={newRideForm.minimumBookingDays}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              minimumBookingDays: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Seats
                        </Label>
                        <Input
                          type="number"
                          value={newRideForm.seats}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              seats: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold mb-1 block">
                          Vehicle Type
                        </Label>
                        <select
                          value={newRideForm.vehicleType}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              vehicleType: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                          {VEHICLE_TYPES.map(t => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs font-semibold mb-1 block">
                          Location
                        </Label>
                        <Input
                          placeholder="e.g. Nairobi CBD"
                          value={newRideForm.location}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              location: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs font-semibold mb-1 block">
                          Description
                        </Label>
                        <Textarea
                          rows={3}
                          value={newRideForm.description}
                          onChange={e =>
                            setNewRideForm(f => ({
                              ...f,
                              description: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs font-semibold mb-1 block">
                        Photos
                      </Label>
                      <ImageUploader
                        value={newRidePhotos}
                        onChange={setNewRidePhotos}
                        maxImages={50}
                        label="Add Photos"
                      />
                    </div>
                    <Button
                      className="w-full bg-accent text-white"
                      disabled={
                        createRideForHost.isPending ||
                        !createListingHostId ||
                        !newRideForm.title ||
                        !newRideForm.make ||
                        !newRideForm.model ||
                        !newRideForm.pricePerDay ||
                        !Number.isInteger(
                          Number(newRideForm.minimumBookingDays)
                        ) ||
                        Number(newRideForm.minimumBookingDays) < 1
                      }
                      onClick={() =>
                        createRideForHost.mutate({
                          hostId: Number(createListingHostId),
                          title: newRideForm.title,
                          make: newRideForm.make,
                          model: newRideForm.model,
                          year: newRideForm.year
                            ? Number(newRideForm.year)
                            : undefined,
                          pricePerDay: Number(newRideForm.pricePerDay),
                          minimumBookingDays: Number(
                            newRideForm.minimumBookingDays
                          ),
                          seats: Number(newRideForm.seats) || 5,
                          vehicleType: newRideForm.vehicleType,
                          location: newRideForm.location || undefined,
                          description: newRideForm.description || undefined,
                          photos:
                            newRidePhotos.length > 0
                              ? newRidePhotos
                              : undefined,
                          status: "active",
                        })
                      }
                    >
                      {createRideForHost.isPending
                        ? "Creating…"
                        : `Create Ride Listing${newRidePhotos.length > 0 ? ` (${newRidePhotos.length} photos)` : ""}`}
                    </Button>
                  </Card>
                )}
                {allRides.length === 0 && !showCreateRide && (
                  <Card className="card-premium p-12 text-center text-muted-foreground">
                    No rides yet.
                  </Card>
                )}
                {allRides.map((r: any) => (
                  <AdminListingCard
                    key={r.id}
                    item={r}
                    type="ride"
                    onStatusChange={status =>
                      updateRideStatus.mutate({
                        id: r.id,
                        status: status as any,
                      })
                    }
                    onDelete={() => {
                      if (confirm(`Delete "${r.title}"?`))
                        deleteRide.mutate({ id: r.id });
                    }}
                  />
                ))}
              </div>
            )}

            {/* ── Escrow Monitor ── */}
            {activeTab === "escrow" && (
              <div className="space-y-3">
                {allEscrow.length === 0 && (
                  <Card className="card-premium p-12 text-center text-muted-foreground">
                    No escrow transactions.
                  </Card>
                )}
                {allEscrow.map((e: any) => (
                  <Card key={e.id} className="card-premium p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                              e.status === "released_to_host"
                                ? "bg-green-100 text-green-700"
                                : e.status === "held"
                                  ? "bg-yellow-100 text-yellow-700"
                                  : e.status === "disputed"
                                    ? "bg-red-100 text-red-700"
                                    : e.status === "refunded"
                                      ? "bg-gray-100 text-gray-600"
                                      : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {e.status.replace(/_/g, " ")}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {e.type} #{e.bookingId ?? e.orderId}
                          </span>
                        </div>
                        <p className="text-2xl font-bold">
                          KSh {parseFloat(e.amount).toLocaleString()}
                        </p>
                        <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                          <p>
                            Client ID: {e.clientId} · Host ID: {e.hostId ?? "—"}
                          </p>
                          <p>
                            Created: {new Date(e.createdAt).toLocaleString()}
                          </p>
                          {e.confirmationTime && (
                            <p>
                              Check-in confirmed:{" "}
                              {new Date(e.confirmationTime).toLocaleString()}
                            </p>
                          )}
                          {e.releaseTime && (
                            <p className="text-green-600">
                              Released:{" "}
                              {new Date(e.releaseTime).toLocaleString()}
                            </p>
                          )}
                          {e.disputeReason && (
                            <p className="text-red-600">
                              Dispute: {e.disputeReason}
                            </p>
                          )}
                        </div>
                      </div>
                      {e.status === "held" && (
                        <Button
                          size="sm"
                          className="bg-green-600 text-white hover:bg-green-700 flex-shrink-0"
                          onClick={() =>
                            releaseEscrow.mutate({ escrowId: e.id })
                          }
                          disabled={releaseEscrow.isPending}
                        >
                          <Unlock className="w-4 h-4 mr-1" />
                          Release
                        </Button>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}

            {/* ── Withdrawals ── */}
            {activeTab === "withdrawals" && (
              <div className="space-y-4">
                {allWithdrawals.length === 0 && (
                  <Card className="card-premium p-12 text-center text-muted-foreground">
                    No withdrawal requests yet.
                  </Card>
                )}
                {allWithdrawals.map((w: any) => {
                  let details: Record<string, string> = {};
                  try {
                    details =
                      typeof w.accountDetails === "string"
                        ? JSON.parse(w.accountDetails)
                        : (w.accountDetails ?? {});
                  } catch {}
                  const isMpesa = w.method === "mpesa";
                  const noteVal = withdrawalNotes[w.id] ?? w.notes ?? "";
                  return (
                    <Card key={w.id} className="card-premium p-5">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        {/* Left: host + amount */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-2">
                            <span
                              className={`text-xs px-2.5 py-1 rounded-full font-semibold ${
                                w.status === "completed"
                                  ? "bg-green-100 text-green-700"
                                  : w.status === "processing"
                                    ? "bg-blue-100 text-blue-700"
                                    : w.status === "rejected"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-yellow-100 text-yellow-700"
                              }`}
                            >
                              {w.status}
                            </span>
                            <span className="text-xs bg-muted px-2 py-0.5 rounded font-medium">
                              {isMpesa ? "M-Pesa" : "Bank Transfer"}
                            </span>
                            <span className="text-xs text-muted-foreground ml-auto">
                              {new Date(w.createdAt).toLocaleString("en-KE", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          </div>

                          {/* Host info */}
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center font-bold text-sm text-accent flex-shrink-0">
                              {(w.hostName ?? "H")[0].toUpperCase()}
                            </div>
                            <div className="text-sm min-w-0">
                              <p className="font-semibold">
                                {w.hostName ?? `Host #${w.hostId}`}
                              </p>
                              <p className="text-muted-foreground text-xs truncate">
                                {w.hostEmail}
                              </p>
                              {w.hostPhone && (
                                <p className="text-muted-foreground text-xs">
                                  {w.hostPhone}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Amount */}
                          <p className="text-2xl font-bold mb-3">
                            KSh {parseFloat(w.amount).toLocaleString()}
                          </p>

                          {/* Account details */}
                          <div className="bg-muted/40 rounded-lg p-3 text-sm space-y-1 mb-3">
                            {isMpesa ? (
                              <p>
                                <span className="text-muted-foreground">
                                  Phone:{" "}
                                </span>
                                <strong className="font-mono">
                                  {details.phone ?? "—"}
                                </strong>
                              </p>
                            ) : (
                              <>
                                <p>
                                  <span className="text-muted-foreground">
                                    Bank:{" "}
                                  </span>
                                  <strong>{details.bankName ?? "—"}</strong>
                                </p>
                                <p>
                                  <span className="text-muted-foreground">
                                    Account Name:{" "}
                                  </span>
                                  <strong>{details.accountName ?? "—"}</strong>
                                </p>
                                <p>
                                  <span className="text-muted-foreground">
                                    Account No:{" "}
                                  </span>
                                  <strong className="font-mono">
                                    {details.accountNumber ?? "—"}
                                  </strong>
                                </p>
                              </>
                            )}
                          </div>

                          {/* Notes */}
                          {w.notes && w.status !== "pending" && (
                            <p className="text-xs text-muted-foreground mb-2">
                              Note: {w.notes}
                            </p>
                          )}
                          <div className="flex items-center gap-2">
                            <Input
                              className="h-8 text-xs flex-1"
                              placeholder="Add a note (optional)…"
                              value={noteVal}
                              onChange={e =>
                                setWithdrawalNotes(n => ({
                                  ...n,
                                  [w.id]: e.target.value,
                                }))
                              }
                            />
                          </div>
                        </div>

                        {/* Right: actions */}
                        <div className="flex flex-col gap-2 flex-shrink-0">
                          {w.status === "pending" && (
                            <Button
                              size="sm"
                              className="bg-blue-600 text-white hover:bg-blue-700"
                              disabled={updateWithdrawal.isPending}
                              onClick={() =>
                                updateWithdrawal.mutate({
                                  id: w.id,
                                  status: "processing",
                                  notes: noteVal || undefined,
                                })
                              }
                            >
                              Mark Processing
                            </Button>
                          )}
                          {w.status === "processing" && (
                            <Button
                              size="sm"
                              className="bg-green-600 text-white hover:bg-green-700"
                              disabled={updateWithdrawal.isPending}
                              onClick={() =>
                                updateWithdrawal.mutate({
                                  id: w.id,
                                  status: "completed",
                                  notes: noteVal || undefined,
                                })
                              }
                            >
                              <CheckCircle className="w-4 h-4 mr-1" />
                              Mark Completed
                            </Button>
                          )}
                          {(w.status === "pending" ||
                            w.status === "processing") && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:text-destructive border-destructive/30"
                              disabled={updateWithdrawal.isPending}
                              onClick={() => {
                                if (
                                  confirm(
                                    `Reject withdrawal of KSh ${parseFloat(w.amount).toLocaleString()} for ${w.hostName ?? "host"}? This will restore their balance.`
                                  )
                                ) {
                                  updateWithdrawal.mutate({
                                    id: w.id,
                                    status: "rejected",
                                    notes: noteVal || undefined,
                                  });
                                }
                              }}
                            >
                              <XCircle className="w-4 h-4 mr-1" />
                              Reject
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Bookings */}
            {activeTab === "bookings" && (
              <div className="space-y-4">
                {bookings.length === 0 && (
                  <Card className="card-premium p-12 text-center text-muted-foreground">
                    No bookings yet.
                  </Card>
                )}
                {(bookings as any[]).map((booking: any) => {
                  const safeDate = (d: any): string => {
                    try {
                      if (!d) return "—";
                      const dt = d instanceof Date ? d : new Date(String(d));
                      if (isNaN(dt.getTime())) return "—";
                      return dt.toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      });
                    } catch {
                      return "—";
                    }
                  };
                  const safeKsh = (v: any): string => {
                    try {
                      const n = parseFloat(String(v));
                      return isNaN(n)
                        ? "—"
                        : `KSh ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                    } catch {
                      return "—";
                    }
                  };
                  const nights = (() => {
                    try {
                      if (!booking.startDate || !booking.endDate) return null;
                      const s = new Date(String(booking.startDate)).getTime();
                      const e = new Date(String(booking.endDate)).getTime();
                      if (isNaN(s) || isNaN(e)) return null;
                      return Math.round((e - s) / 86400000);
                    } catch {
                      return null;
                    }
                  })();
                  const statusStr = String(booking.status ?? "").replace(
                    /_/g,
                    " "
                  );
                  const btype = String(booking.type ?? "stay");
                  return (
                    <Card key={booking.id} className="card-premium p-5">
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <h3 className="font-semibold">
                              Booking #{booking.id}
                            </h3>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-muted font-medium uppercase">
                              {btype}
                            </span>
                            <span
                              className={`text-xs px-2.5 py-1 rounded-full font-semibold capitalize ${
                                booking.status === "confirmed" ||
                                booking.status === "completed"
                                  ? "bg-green-100 text-green-700"
                                  : booking.status === "cancelled"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-yellow-100 text-yellow-700"
                              }`}
                            >
                              {statusStr}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                            <p className="text-muted-foreground">
                              Client ID:{" "}
                              <span className="font-medium text-foreground">
                                {booking.clientId}
                              </span>
                            </p>
                            <p className="text-muted-foreground">
                              Host ID:{" "}
                              <span className="font-medium text-foreground">
                                {booking.hostId ?? "—"}
                              </span>
                            </p>
                            <p className="text-muted-foreground">
                              Check-in:{" "}
                              <span className="font-medium text-foreground">
                                {safeDate(booking.startDate)}
                              </span>
                            </p>
                            <p className="text-muted-foreground">
                              Check-out:{" "}
                              <span className="font-medium text-foreground">
                                {safeDate(booking.endDate)}
                              </span>
                            </p>
                            {nights !== null && nights > 0 && (
                              <p className="text-muted-foreground">
                                Duration:{" "}
                                <span className="font-medium text-foreground">
                                  {nights} night{nights !== 1 ? "s" : ""}
                                </span>
                              </p>
                            )}
                            {!!booking.numberOfGuests && (
                              <p className="text-muted-foreground">
                                Guests:{" "}
                                <span className="font-medium text-foreground">
                                  {booking.numberOfGuests}
                                </span>
                              </p>
                            )}
                            {!!booking.totalPrice && (
                              <p className="text-muted-foreground">
                                Total:{" "}
                                <span className="font-semibold text-foreground">
                                  {safeKsh(booking.totalPrice)}
                                </span>
                              </p>
                            )}
                            {booking.source === "offline_pos" && (
                              <p className="text-muted-foreground col-span-2">
                                Payment:{" "}
                                <span className="font-semibold text-foreground capitalize">
                                  {String(
                                    booking.paymentStatus ?? "awaiting_payment"
                                  ).replace(/_/g, " ")}
                                </span>{" "}
                                · Paid {safeKsh(booking.amountPaid ?? 0)}
                              </p>
                            )}
                            <p className="text-muted-foreground col-span-2">
                              Booked:{" "}
                              <span className="font-medium text-foreground">
                                {safeDate(booking.createdAt)}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2 flex-shrink-0">
                          {booking.source === "offline_pos" &&
                            (() => {
                              const draft = offlinePayments[booking.id] ?? {
                                paymentStatus: (booking.paymentStatus ??
                                  "awaiting_payment") as
                                  | "awaiting_payment"
                                  | "partial_payment"
                                  | "paid",
                                amountPaid: String(booking.amountPaid ?? 0),
                              };
                              return (
                                <div className="w-56 space-y-2 rounded-lg border p-3">
                                  <p className="text-xs font-bold">
                                    Update offline payment
                                  </p>
                                  <select
                                    className="w-full h-9 rounded border bg-background px-2 text-sm"
                                    value={draft.paymentStatus}
                                    onChange={e => {
                                      const paymentStatus = e.target
                                        .value as typeof draft.paymentStatus;
                                      setOfflinePayments({
                                        ...offlinePayments,
                                        [booking.id]: {
                                          paymentStatus,
                                          amountPaid:
                                            paymentStatus === "paid"
                                              ? String(booking.totalPrice)
                                              : paymentStatus ===
                                                  "awaiting_payment"
                                                ? "0"
                                                : draft.amountPaid,
                                        },
                                      });
                                    }}
                                  >
                                    <option value="awaiting_payment">
                                      Awaiting payment
                                    </option>
                                    <option value="partial_payment">
                                      Partial payment
                                    </option>
                                    <option value="paid">Paid</option>
                                  </select>
                                  <Input
                                    type="number"
                                    min="0"
                                    max={booking.totalPrice}
                                    value={draft.amountPaid}
                                    onChange={e =>
                                      setOfflinePayments({
                                        ...offlinePayments,
                                        [booking.id]: {
                                          ...draft,
                                          amountPaid: e.target.value,
                                        },
                                      })
                                    }
                                  />
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="w-full"
                                    disabled={updateOfflinePayment.isPending}
                                    onClick={() =>
                                      updateOfflinePayment.mutate({
                                        bookingId: booking.id,
                                        paymentStatus: draft.paymentStatus,
                                        amountPaid: Number(draft.amountPaid),
                                      })
                                    }
                                  >
                                    Save payment
                                  </Button>
                                </div>
                              );
                            })()}
                          {(booking.status === "pending_host_approval" ||
                            booking.status === "pending") && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  approveBooking.mutate({
                                    type: btype === "ride" ? "ride" : "stay",
                                    id: booking.id,
                                  })
                                }
                              >
                                <CheckCircle className="w-4 h-4 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:text-destructive"
                                onClick={() =>
                                  rejectBooking.mutate({
                                    type: btype === "ride" ? "ride" : "stay",
                                    id: booking.id,
                                  })
                                }
                              >
                                <XCircle className="w-4 h-4 mr-1" />
                                Reject
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Users */}
            {activeTab === "users" && (
              <Card className="card-premium overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b bg-muted/30">
                        <th className="px-6 py-4 text-left font-semibold text-sm">
                          Name
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-sm">
                          Email
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-sm">
                          Role
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-sm">
                          Joined
                        </th>
                        <th className="px-6 py-4 text-left font-semibold text-sm">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map(u => (
                        <tr
                          key={u.id}
                          className="border-b hover:bg-muted/30 transition-colors"
                        >
                          <td className="px-6 py-4 font-medium">{u.name}</td>
                          <td className="px-6 py-4 text-muted-foreground text-sm">
                            {u.email}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                u.role === "admin"
                                  ? "bg-red-100 text-red-700"
                                  : u.role === "host"
                                    ? "bg-purple-100 text-purple-700"
                                    : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm text-muted-foreground">
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              {u.role !== "admin" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs border-red-300 text-red-600 hover:bg-red-50"
                                  disabled={setUserRole.isPending}
                                  onClick={() =>
                                    setUserRole.mutate({
                                      userId: u.id,
                                      role: "admin",
                                    })
                                  }
                                >
                                  Promote to Admin
                                </Button>
                              )}
                              {u.role === "admin" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs border-gray-300 text-gray-600 hover:bg-gray-50"
                                  disabled={setUserRole.isPending}
                                  onClick={() =>
                                    setUserRole.mutate({
                                      userId: u.id,
                                      role: "user",
                                    })
                                  }
                                >
                                  Demote to User
                                </Button>
                              )}
                              {u.role === "user" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs border-purple-300 text-purple-600 hover:bg-purple-50"
                                  disabled={setUserRole.isPending}
                                  onClick={() =>
                                    setUserRole.mutate({
                                      userId: u.id,
                                      role: "host",
                                    })
                                  }
                                >
                                  Make Host
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* Referrals admin */}
            {activeTab === "referrals" && <AdminReferrals />}

            {activeTab === "match-requests" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-accent" />
                    <h2 className="text-xl font-bold">Affix Match Requests</h2>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {(matchRequestsRaw as any[]).length} total
                  </span>
                </div>

                {(matchRequestsRaw as any[]).length === 0 ? (
                  <Card className="p-10 text-center text-muted-foreground">
                    <Sparkles className="w-8 h-8 mx-auto mb-3 opacity-30" />
                    <p>No match requests yet.</p>
                  </Card>
                ) : (
                  <div className="space-y-3">
                    {(matchRequestsRaw as any[]).map((req: any) => (
                      <Card key={req.id} className="overflow-hidden">
                        <div
                          className="p-4 cursor-pointer hover:bg-muted/20"
                          onClick={() =>
                            setExpandedMatchRequest(
                              expandedMatchRequest === req.id ? null : req.id
                            )
                          }
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {req.type === "stay" ? (
                                <Home className="w-4 h-4 text-accent flex-shrink-0" />
                              ) : (
                                <Car className="w-4 h-4 text-accent flex-shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-sm">
                                    {req.clientName ??
                                      `Client #${req.clientId}`}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${req.status === "open" ? "bg-green-100 text-green-700" : req.status === "receiving_offers" ? "bg-blue-100 text-blue-700" : req.status === "offer_accepted" ? "bg-purple-100 text-purple-700" : "bg-gray-100 text-gray-500"}`}
                                  >
                                    {req.status?.replace(/_/g, " ")}
                                  </span>
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                  {req.location || "No location"} ·{" "}
                                  {req.offerCount ?? 0} offer
                                  {(req.offerCount ?? 0) !== 1
                                    ? "s"
                                    : ""} ·{" "}
                                  {new Date(req.createdAt).toLocaleDateString(
                                    "en-KE"
                                  )}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {![
                                "closed",
                                "expired",
                                "offer_accepted",
                              ].includes(req.status) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-xs h-7"
                                  onClick={e => {
                                    e.stopPropagation();
                                    adminCloseRequest.mutate({
                                      requestId: req.id,
                                    });
                                  }}
                                >
                                  Close
                                </Button>
                              )}
                              {expandedMatchRequest === req.id ? (
                                <ChevronUp className="w-4 h-4 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-muted-foreground" />
                              )}
                            </div>
                          </div>
                        </div>

                        {expandedMatchRequest === req.id && (
                          <div className="border-t px-4 py-3 space-y-4 bg-muted/10">
                            {/* Guest contact details */}
                            <div className="bg-background rounded-lg border p-3 space-y-1">
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                                Guest Contact
                              </p>
                              <p className="text-sm font-medium">
                                {req.clientName ?? `Client #${req.clientId}`}
                              </p>
                              {req.clientEmail && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Mail className="w-3 h-3" />
                                  {req.clientEmail}
                                </p>
                              )}
                              {req.clientPhone && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Phone className="w-3 h-3" />
                                  {req.clientPhone}
                                </p>
                              )}
                            </div>

                            {/* Request details */}
                            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                              {req.checkIn && (
                                <span>
                                  Check-in:{" "}
                                  {new Date(req.checkIn).toLocaleDateString(
                                    "en-KE"
                                  )}
                                </span>
                              )}
                              {req.checkOut && (
                                <span>
                                  Check-out:{" "}
                                  {new Date(req.checkOut).toLocaleDateString(
                                    "en-KE"
                                  )}
                                </span>
                              )}
                              {req.numberOfGuests && (
                                <span>Guests: {req.numberOfGuests}</span>
                              )}
                              {req.numberOfBedrooms && (
                                <span>Bedrooms: {req.numberOfBedrooms}</span>
                              )}
                              {req.numberOfDays && (
                                <span>Days: {req.numberOfDays}</span>
                              )}
                              {req.budgetMin && (
                                <span>
                                  Budget min: KSh{" "}
                                  {parseFloat(
                                    String(req.budgetMin)
                                  ).toLocaleString()}
                                </span>
                              )}
                              {req.budgetMax && (
                                <span>
                                  Budget max: KSh{" "}
                                  {parseFloat(
                                    String(req.budgetMax)
                                  ).toLocaleString()}
                                </span>
                              )}
                              {req.vehicleType && (
                                <span>Vehicle: {req.vehicleType}</span>
                              )}
                            </div>
                            {req.notes && (
                              <div>
                                <p className="text-xs font-semibold text-muted-foreground mb-1">
                                  Request Notes
                                </p>
                                <p className="text-xs bg-muted/40 rounded p-2">
                                  {req.notes}
                                </p>
                              </div>
                            )}

                            {/* Offers */}
                            {(matchRequestOffers as any[]).length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                                  {(matchRequestOffers as any[]).length} Offer
                                  {(matchRequestOffers as any[]).length !== 1
                                    ? "s"
                                    : ""}{" "}
                                  Submitted
                                </p>
                                <div className="space-y-2">
                                  {(matchRequestOffers as any[]).map(
                                    (offer: any) => (
                                      <div
                                        key={offer.id}
                                        className={`rounded-lg border p-3 space-y-2 text-xs ${offer.status === "accepted" ? "border-green-400 bg-green-50/40" : offer.status === "rejected" ? "border-gray-200 opacity-60" : "bg-background"}`}
                                      >
                                        {/* Offer header */}
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-semibold">
                                              {offer.hostName ??
                                                `Host #${offer.hostId}`}
                                            </span>
                                            <span className="font-bold text-accent">
                                              KSh{" "}
                                              {parseFloat(
                                                String(offer.offeredPrice)
                                              ).toLocaleString()}
                                            </span>
                                            <span
                                              className={`px-1.5 py-0.5 rounded-full font-semibold ${offer.status === "accepted" ? "bg-green-100 text-green-700" : offer.status === "rejected" ? "bg-red-100 text-red-600" : offer.status === "withdrawn" ? "bg-gray-100 text-gray-500" : "bg-blue-100 text-blue-700"}`}
                                            >
                                              {offer.status}
                                            </span>
                                            {offer.status === "accepted" &&
                                              offer.bookingStatus && (
                                                <span
                                                  className={`px-1.5 py-0.5 rounded-full font-semibold ${offer.bookingStatus === "awaiting_payment" ? "bg-yellow-100 text-yellow-700" : offer.bookingStatus === "confirmed" ? "bg-green-100 text-green-700" : offer.bookingStatus === "completed" ? "bg-gray-100 text-gray-600" : "bg-blue-100 text-blue-700"}`}
                                                >
                                                  Booking:{" "}
                                                  {offer.bookingStatus?.replace(
                                                    /_/g,
                                                    " "
                                                  )}
                                                </span>
                                              )}
                                            {offer.bookingId && (
                                              <span className="text-muted-foreground">
                                                #{offer.bookingId}
                                              </span>
                                            )}
                                          </div>
                                          {offer.status === "pending" && (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              className="h-6 text-xs px-2 text-red-600 border-red-200"
                                              onClick={() =>
                                                adminRemoveOffer.mutate({
                                                  offerId: offer.id,
                                                })
                                              }
                                            >
                                              Remove
                                            </Button>
                                          )}
                                        </div>
                                        {/* Offer message / extras / timing */}
                                        {offer.estimatedResponseTime && (
                                          <p className="text-muted-foreground">
                                            ⚡ {offer.estimatedResponseTime}
                                          </p>
                                        )}
                                        {offer.message && (
                                          <div className="bg-muted/40 rounded p-2">
                                            <span className="font-medium text-foreground">
                                              Message:{" "}
                                            </span>
                                            {offer.message}
                                          </div>
                                        )}
                                        {offer.extras && (
                                          <p>
                                            <span className="font-medium text-foreground">
                                              Extras:{" "}
                                            </span>
                                            {offer.extras}
                                          </p>
                                        )}
                                        {offer.offerExpiresAt &&
                                          offer.status === "pending" && (
                                            <p className="text-orange-600">
                                              ⏰ Offer expires:{" "}
                                              {new Date(
                                                offer.offerExpiresAt
                                              ).toLocaleString("en-KE", {
                                                day: "numeric",
                                                month: "short",
                                                hour: "2-digit",
                                                minute: "2-digit",
                                              })}
                                            </p>
                                          )}
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            )}
                            {(matchRequestOffers as any[]).length === 0 && (
                              <p className="text-xs text-muted-foreground">
                                No offers submitted yet.
                              </p>
                            )}
                          </div>
                        )}
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
            {activeTab === "broadcast" && (
              <div className="space-y-0 -m-4 lg:-m-8">
                {/* ── Hero Header ── */}
                <div className="bg-gradient-to-br from-[#0f1117] via-[#1a1f2e] to-[#0f1117] px-6 py-8 lg:px-10">
                  <div className="flex items-start justify-between gap-4 mb-8">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
                          <Send className="w-4 h-4 text-accent" />
                        </div>
                        <h2 className="text-2xl font-bold text-white">
                          Broadcast
                        </h2>
                      </div>
                      <p className="text-white/40 text-sm">
                        Email · WhatsApp · SMS · Facebook
                      </p>
                    </div>
                    {/* Quick stats */}
                    <div className="hidden md:flex gap-6">
                      {[
                        {
                          label: "Contacts",
                          value: (waContacts as any[]).length,
                          color: "text-blue-400",
                        },
                        {
                          label: "Campaigns",
                          value: (waCampaigns as any[]).length,
                          color: "text-green-400",
                        },
                        {
                          label: "Delivered",
                          value: (waCampaigns as any[]).reduce(
                            (s: number, c: any) => s + (c.delivered || 0),
                            0
                          ),
                          color: "text-purple-400",
                        },
                      ].map(s => (
                        <div key={s.label} className="text-center">
                          <p className={`text-2xl font-bold ${s.color}`}>
                            {s.value.toLocaleString()}
                          </p>
                          <p className="text-white/40 text-xs">{s.label}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Nav tabs */}
                  <div className="flex gap-1 overflow-x-auto pb-1">
                    {(
                      [
                        { key: "compose", icon: "✉", label: "Compose" },
                        { key: "templates", icon: "📋", label: "Templates" },
                        { key: "campaigns", icon: "📊", label: "Campaigns" },
                        { key: "contacts", icon: "👥", label: "Contacts" },
                        { key: "settings", icon: "⚙", label: "Settings" },
                      ] as const
                    ).map(t => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setSettingsTab(t.key)}
                        className={`shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                          settingsTab === t.key
                            ? "bg-white text-[#0f1117] shadow-lg"
                            : "text-white/50 hover:text-white hover:bg-white/10"
                        }`}
                      >
                        <span>{t.icon}</span>
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* ── Tab content ── */}
                <div className="p-4 lg:p-8 space-y-6">
                  {/* ── SETTINGS TAB ── */}
                  {settingsTab === "settings" && (
                    <div className="space-y-4 max-w-2xl">
                      {(
                        [
                          {
                            sectionKey: "whatsapp",
                            title: "WhatsApp Business API",
                            icon: "💬",
                            configured: broadcastSettings?.configured?.whatsapp,
                            getLink:
                              "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started",
                            getLinkLabel:
                              "Get credentials on Meta for Developers →",
                            steps: [
                              "Go to developers.facebook.com → Create App → Business",
                              "Add WhatsApp product → Setup",
                              "Copy Phone Number ID and generate Permanent System User Token",
                            ],
                            fields: [
                              {
                                key: "WHATSAPP_PHONE_NUMBER_ID",
                                label: "Phone Number ID",
                                placeholder: "123456789012345",
                                current:
                                  broadcastSettings?.WHATSAPP_PHONE_NUMBER_ID ??
                                  "",
                              },
                              {
                                key: "WHATSAPP_ACCESS_TOKEN",
                                label: "Access Token (Permanent)",
                                placeholder: "EAAxxxxxxx…",
                                current:
                                  broadcastSettings?.WHATSAPP_ACCESS_TOKEN ??
                                  "",
                                secret: true,
                              },
                            ],
                          },
                          {
                            sectionKey: "sms",
                            title: "SMS — Africa's Talking",
                            icon: "📱",
                            configured: broadcastSettings?.configured?.sms,
                            getLink:
                              "https://account.africastalking.com/auth/register",
                            getLinkLabel:
                              "Create free Africa's Talking account →",
                            steps: [
                              "Sign up at africastalking.com → go to Settings → API Key",
                              "Copy your username (shown on dashboard) and API Key",
                              "Optional: register a Sender ID (shortcode/alphanumeric) for branded SMS",
                            ],
                            fields: [
                              {
                                key: "AT_USERNAME",
                                label: "Username",
                                placeholder: "your_username",
                                current: broadcastSettings?.AT_USERNAME ?? "",
                              },
                              {
                                key: "AT_API_KEY",
                                label: "API Key",
                                placeholder: "atsk_xxxxxxx…",
                                current: broadcastSettings?.AT_API_KEY ?? "",
                                secret: true,
                              },
                              {
                                key: "AT_SENDER_ID",
                                label: "Sender ID (optional)",
                                placeholder: "AFFIX",
                                current: broadcastSettings?.AT_SENDER_ID ?? "",
                              },
                            ],
                          },
                          {
                            sectionKey: "facebook",
                            title: "Facebook Messenger & WhatsApp Webhook",
                            icon: "📘",
                            configured: broadcastSettings?.configured?.facebook,
                            getLink:
                              "https://developers.facebook.com/docs/messenger-platform/getting-started/quick-start",
                            getLinkLabel:
                              "Get Page Access Token on Meta for Developers →",
                            steps: [
                              "Go to developers.facebook.com → Your App → Messenger/WhatsApp → Configuration",
                              "Paste Callback URL: https://affixworld.com/api/webhooks/facebook",
                              "Paste Verify Token: the value you set below",
                              "Subscribe to: messages, calls, messaging_postbacks",
                              "Generate a permanent Page Access Token for your Facebook Page",
                            ],
                            fields: [
                              {
                                key: "FB_APP_SECRET",
                                label:
                                  "Meta App Secret (for secure WhatsApp call webhooks)",
                                placeholder:
                                  "Meta App Settings → Basic → App Secret",
                                current: broadcastSettings?.FB_APP_SECRET ?? "",
                                secret: true,
                              },
                              {
                                key: "FB_PAGE_ACCESS_TOKEN",
                                label: "Page Access Token",
                                placeholder: "EAAxxxxxxx…",
                                current:
                                  broadcastSettings?.FB_PAGE_ACCESS_TOKEN ?? "",
                                secret: true,
                              },
                              {
                                key: "FB_VERIFY_TOKEN",
                                label:
                                  "Webhook Verify Token (any secret word you choose)",
                                placeholder: "affix_webhook_verify",
                                current:
                                  (broadcastSettings as any)?.FB_VERIFY_TOKEN ??
                                  "",
                              },
                            ],
                          },
                          {
                            sectionKey: "google",
                            title: "Google Contacts Import",
                            icon: "🔵",
                            configured: !!(broadcastSettings as any)
                              ?.GOOGLE_OAUTH_CLIENT_ID,
                            getLink:
                              "https://console.cloud.google.com/apis/credentials",
                            getLinkLabel:
                              "Get OAuth Client ID on Google Cloud Console →",
                            steps: [
                              "Go to console.cloud.google.com → APIs & Services → Credentials",
                              "Create Project → Enable 'Google People API' (APIs & Services → Library)",
                              "Create Credentials → OAuth 2.0 Client ID → Web Application",
                              `Add Authorised JavaScript origin: https://affixworld.com`,
                              "Copy the Client ID and paste below",
                            ],
                            fields: [
                              {
                                key: "GOOGLE_OAUTH_CLIENT_ID",
                                label: "OAuth 2.0 Client ID",
                                placeholder:
                                  "123456789-abcdef.apps.googleusercontent.com",
                                current:
                                  (broadcastSettings as any)
                                    ?.GOOGLE_OAUTH_CLIENT_ID ?? "",
                              },
                            ],
                          },
                        ] as const
                      ).map(section => {
                        const isEditing =
                          editingSections[section.sectionKey] ??
                          !section.configured;
                        const hasNewValues = section.fields.some(
                          f => !!settingsForm[f.key]
                        );
                        return (
                          <Card
                            key={section.sectionKey}
                            className={`p-5 space-y-4 transition-all ${section.configured && !isEditing ? "border-green-200 bg-green-50/30" : ""}`}
                          >
                            {/* Header */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="text-lg">{section.icon}</span>
                                <h3 className="font-semibold">
                                  {section.title}
                                </h3>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-xs px-2.5 py-1 rounded-full font-bold ${section.configured ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}
                                >
                                  {section.configured
                                    ? "✓ Configured"
                                    : "Not configured"}
                                </span>
                                {section.configured && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingSections(prev => ({
                                        ...prev,
                                        [section.sectionKey]: !isEditing,
                                      }))
                                    }
                                    className="text-xs px-3 py-1 rounded-full border border-border bg-white hover:border-accent hover:text-accent transition-colors cursor-pointer font-medium"
                                  >
                                    {isEditing ? "✕ Cancel" : "✎ Edit"}
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Saved summary (not editing) */}
                            {section.configured && !isEditing && (
                              <div className="bg-green-50 border border-green-200 rounded-lg p-3 space-y-1.5">
                                <p className="text-xs font-semibold text-green-700 mb-2">
                                  ✓ Credentials saved and active
                                </p>
                                {section.fields.map(f =>
                                  f.current ? (
                                    <div
                                      key={f.key}
                                      className="flex items-center gap-2 text-xs"
                                    >
                                      <span className="text-muted-foreground w-40 shrink-0">
                                        {f.label}:
                                      </span>
                                      <code className="font-mono text-green-800 bg-green-100 px-1.5 py-0.5 rounded">
                                        {f.current}
                                      </code>
                                    </div>
                                  ) : null
                                )}
                              </div>
                            )}

                            {/* Edit / setup form */}
                            {isEditing && (
                              <>
                                <div className="bg-muted/40 rounded-lg p-3 space-y-1.5">
                                  <a
                                    href={section.getLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-semibold text-accent hover:underline block"
                                  >
                                    {section.getLinkLabel}
                                  </a>
                                  {section.steps.map((s, i) => (
                                    <p
                                      key={i}
                                      className="text-xs text-muted-foreground"
                                    >
                                      <span className="font-medium text-foreground">
                                        {i + 1}.
                                      </span>{" "}
                                      {s}
                                    </p>
                                  ))}
                                </div>

                                <div className="space-y-3">
                                  {section.fields.map(f => (
                                    <div key={f.key}>
                                      <Label className="text-xs font-semibold mb-1 block">
                                        {f.label}
                                      </Label>
                                      <Input
                                        type={
                                          (f as any).secret
                                            ? "password"
                                            : "text"
                                        }
                                        placeholder={
                                          f.current
                                            ? `Current: ${f.current} (leave blank to keep)`
                                            : f.placeholder
                                        }
                                        value={settingsForm[f.key] ?? ""}
                                        onChange={e =>
                                          setSettingsForm(prev => ({
                                            ...prev,
                                            [f.key]: e.target.value,
                                          }))
                                        }
                                        className="font-mono text-sm"
                                      />
                                    </div>
                                  ))}
                                </div>

                                <Button
                                  size="sm"
                                  className={`w-full ${hasNewValues ? "bg-accent text-white hover:bg-accent/90" : "bg-muted text-muted-foreground cursor-not-allowed"}`}
                                  disabled={
                                    saveBroadcastSettings.isPending ||
                                    !hasNewValues
                                  }
                                  onClick={() => {
                                    const payload: Record<string, string> = {};
                                    for (const f of section.fields) {
                                      if (settingsForm[f.key]?.trim())
                                        payload[f.key] =
                                          settingsForm[f.key].trim();
                                    }
                                    if (Object.keys(payload).length === 0) {
                                      toast.error(
                                        "Enter at least one value to save"
                                      );
                                      return;
                                    }
                                    saveBroadcastSettings.mutate(
                                      payload as any
                                    );
                                  }}
                                >
                                  {saveBroadcastSettings.isPending
                                    ? "Saving…"
                                    : `Save ${section.title}`}
                                </Button>
                              </>
                            )}
                          </Card>
                        );
                      })}
                    </div>
                  )}

                  {/* ── COMPOSE TAB ── */}
                  {/* ── CAMPAIGNS TAB ── */}
                  {settingsTab === "campaigns" && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold">Broadcast Campaigns</h3>
                        <button
                          type="button"
                          onClick={() => refetchCampaigns()}
                          className="text-xs text-accent cursor-pointer hover:underline"
                        >
                          ↻ Refresh
                        </button>
                      </div>

                      {(waCampaigns as any[]).length === 0 && (
                        <Card className="p-8 text-center text-muted-foreground">
                          No campaigns yet. Send a broadcast to create one.
                        </Card>
                      )}

                      {(waCampaigns as any[]).map((c: any) => {
                        const deliveryRate =
                          c.sent > 0
                            ? Math.round((c.delivered / c.sent) * 100)
                            : 0;
                        const readRate =
                          c.delivered > 0
                            ? Math.round((c.readCount / c.delivered) * 100)
                            : 0;
                        const isExpanded = expandedCampaign === c.id;
                        return (
                          <Card key={c.id} className="overflow-hidden">
                            <div
                              className="px-4 py-3 cursor-pointer hover:bg-muted/20"
                              onClick={() =>
                                setExpandedCampaign(isExpanded ? null : c.id)
                              }
                            >
                              {/* Header row */}
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm truncate">
                                    {c.name}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {new Date(c.createdAt).toLocaleString(
                                      "en-KE",
                                      { dateStyle: "short", timeStyle: "short" }
                                    )}{" "}
                                    · {c.templateName ?? "custom"}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`text-xs px-2 py-0.5 rounded-full font-bold ${c.status === "completed" ? "bg-green-100 text-green-700" : c.status === "running" ? "bg-blue-100 text-blue-700 animate-pulse" : "bg-red-100 text-red-700"}`}
                                  >
                                    {c.status === "running"
                                      ? "⏳ running"
                                      : c.status}
                                  </span>
                                  {c.status === "running" && (
                                    <button
                                      type="button"
                                      onClick={e => {
                                        e.stopPropagation();
                                        if (
                                          confirm(
                                            `Stop campaign "${c.name}"? Remaining messages will NOT be sent.`
                                          )
                                        )
                                          stopCampaign.mutate({
                                            campaignId: c.id,
                                          });
                                      }}
                                      className="text-xs px-3 py-1 rounded-full bg-red-500 text-white font-bold hover:bg-red-600 cursor-pointer transition-colors"
                                    >
                                      ⏹ Stop Now
                                    </button>
                                  )}
                                </div>
                              </div>
                              {/* Compact stats row — all on one line */}
                              <div className="flex items-center gap-3 flex-wrap">
                                {[
                                  {
                                    label: "Total",
                                    value: c.total,
                                    color: "text-foreground",
                                    rate: null,
                                  },
                                  {
                                    label: "Sent",
                                    value: c.sent,
                                    color: "text-blue-600",
                                    rate:
                                      c.total > 0
                                        ? Math.round((c.sent / c.total) * 100)
                                        : null,
                                  },
                                  {
                                    label: "Delivered",
                                    value: c.delivered,
                                    color: "text-green-600",
                                    rate:
                                      deliveryRate > 0 ? deliveryRate : null,
                                  },
                                  {
                                    label: "Read",
                                    value: c.readCount,
                                    color: "text-purple-600",
                                    rate: readRate > 0 ? readRate : null,
                                  },
                                  {
                                    label: "Failed",
                                    value: c.failed,
                                    color: "text-red-500",
                                    rate: null,
                                  },
                                  {
                                    label: "Cost",
                                    value: `KSh ${Math.round(parseFloat(c.costKes)).toLocaleString()}`,
                                    color: "text-orange-600",
                                    rate: null,
                                  },
                                ].map(s => (
                                  <div
                                    key={s.label}
                                    className="flex items-baseline gap-1"
                                  >
                                    <span
                                      className={`text-base font-bold ${s.color}`}
                                    >
                                      {s.value}
                                    </span>
                                    {s.rate !== null && (
                                      <span
                                        className={`text-[10px] font-medium ${s.color} opacity-70`}
                                      >
                                        {s.rate}%
                                      </span>
                                    )}
                                    <span className="text-[10px] text-muted-foreground">
                                      {s.label}
                                    </span>
                                  </div>
                                ))}
                              </div>
                              {/* Thin progress bar */}
                              {c.sent > 0 && (
                                <div className="mt-2 flex gap-1 h-1.5 rounded-full overflow-hidden bg-muted">
                                  <div
                                    className="bg-green-500 transition-all"
                                    style={{ width: `${deliveryRate}%` }}
                                    title={`Delivered ${deliveryRate}%`}
                                  />
                                  <div
                                    className="bg-purple-500 transition-all"
                                    style={{
                                      width: `${(readRate * deliveryRate) / 100}%`,
                                    }}
                                    title={`Read ${readRate}%`}
                                  />
                                </div>
                              )}
                            </div>
                            {isExpanded && (
                              <div className="border-t p-4 max-h-60 overflow-y-auto bg-muted/10">
                                <p className="text-xs font-semibold mb-2 text-muted-foreground">
                                  Message log (
                                  {(campaignMessages as any[]).length} entries)
                                </p>
                                <div className="space-y-1">
                                  {(campaignMessages as any[])
                                    .slice(0, 100)
                                    .map((m: any) => (
                                      <div
                                        key={m.id}
                                        className="flex items-center gap-2 text-xs font-mono"
                                      >
                                        <span
                                          className={`w-16 shrink-0 font-bold ${m.status === "delivered" ? "text-green-600" : m.status === "read" ? "text-purple-600" : m.status === "failed" ? "text-red-500" : "text-blue-600"}`}
                                        >
                                          {m.status}
                                        </span>
                                        <span className="text-muted-foreground">
                                          +{m.phone}
                                        </span>
                                      </div>
                                    ))}
                                </div>
                              </div>
                            )}
                          </Card>
                        );
                      })}
                    </div>
                  )}

                  {/* ── CONTACTS TAB ── */}
                  {settingsTab === "contacts" && (
                    <div className="space-y-4">
                      {/* Sub-tabs */}
                      <div className="flex gap-2 border-b pb-3">
                        {(
                          [
                            ["contacts", "👥 All Contacts"],
                            ["lists", "📋 Lists"],
                          ] as const
                        ).map(([k, l]) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setListSubTab(k)}
                            className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer transition-all ${listSubTab === k ? "bg-[#25d366] text-white" : "text-muted-foreground hover:bg-muted"}`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>

                      {/* ── All Contacts ── */}
                      {listSubTab === "contacts" && (
                        <div className="space-y-3">
                          {/* Search bar */}
                          <Input
                            placeholder="🔍 Search name or number…"
                            value={contactSearch}
                            onChange={e => setContactSearch(e.target.value)}
                            className="text-sm w-full"
                          />

                          {/* Add contact form — all in one row */}
                          <Card className="p-3 border-[#25d366]/30 bg-[#25d366]/5">
                            <p className="text-xs font-semibold text-[#25d366] mb-2">
                              + Add New Contact
                            </p>
                            <div className="flex gap-2 flex-wrap">
                              <select
                                value={manualCountry}
                                onChange={e => setManualCountry(e.target.value)}
                                className="rounded-md border border-input bg-background px-2 py-2 text-sm w-28 shrink-0"
                              >
                                {[
                                  { code: "254", label: "🇰🇪 +254 KE" },
                                  { code: "255", label: "🇹🇿 +255 TZ" },
                                  { code: "256", label: "🇺🇬 +256 UG" },
                                  { code: "234", label: "🇳🇬 +234 NG" },
                                  { code: "44", label: "🇬🇧 +44 UK" },
                                  { code: "1", label: "🇺🇸 +1 US" },
                                ].map(c => (
                                  <option key={c.code} value={c.code}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                              <Input
                                placeholder="Phone e.g. 712345678"
                                value={newContactPhone}
                                onChange={e =>
                                  setNewContactPhone(
                                    e.target.value.replace(/[^\d\s\-+()]/g, "")
                                  )
                                }
                                onKeyDown={e => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    document
                                      .getElementById("contact-add-btn")
                                      ?.click();
                                  }
                                }}
                                className="font-mono text-sm flex-1 min-w-32"
                                autoFocus={false}
                              />
                              <Input
                                placeholder="Name (optional)"
                                value={newContactName}
                                onChange={e =>
                                  setNewContactName(e.target.value)
                                }
                                onKeyDown={e => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    document
                                      .getElementById("contact-add-btn")
                                      ?.click();
                                  }
                                }}
                                className="text-sm flex-1 min-w-32"
                              />
                              <Button
                                id="contact-add-btn"
                                className="bg-[#25d366] hover:bg-[#1ea855] text-white shrink-0 font-bold"
                                disabled={
                                  !newContactPhone.trim() ||
                                  addContact.isPending
                                }
                                onClick={() => {
                                  const phone = normalisePhone(
                                    newContactPhone.trim(),
                                    manualCountry
                                  );
                                  if (!phone) {
                                    toast.error(
                                      "Please enter a valid phone number"
                                    );
                                    return;
                                  }
                                  addContact.mutate({
                                    phone,
                                    name: newContactName.trim() || undefined,
                                  });
                                }}
                              >
                                {addContact.isPending
                                  ? "Adding…"
                                  : "+ Add Contact"}
                              </Button>
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-1.5">
                              Format: 07xx xxx xxx or +254 7xx xxx xxx · Press
                              Enter to add quickly
                            </p>
                          </Card>

                          {/* Import CSV */}
                          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer hover:border-[#25d366] hover:bg-[#25d366]/5 transition-colors text-sm text-muted-foreground w-fit">
                            📁 Import contacts from CSV
                            <input
                              type="file"
                              accept=".csv,.txt"
                              className="hidden"
                              onChange={e => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = ev =>
                                  parseCsvForDialog(
                                    String(ev.target?.result ?? "")
                                  );
                                reader.readAsText(file);
                                e.target.value = "";
                              }}
                            />
                          </label>

                          {/* Bulk actions */}
                          {markedContacts.size > 0 && (
                            <div className="flex items-center gap-3 bg-accent/10 rounded-xl px-4 py-2.5">
                              <span className="text-sm font-semibold">
                                {markedContacts.size} selected
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-red-600 border-red-200 h-7"
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Delete ${markedContacts.size} contacts?`
                                    )
                                  ) {
                                    markedContacts.forEach(id =>
                                      deleteContact.mutate({ id })
                                    );
                                    setMarkedContacts(new Set());
                                  }
                                }}
                              >
                                🗑 Delete
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7"
                                onClick={() => setMarkedContacts(new Set())}
                              >
                                Clear
                              </Button>
                            </div>
                          )}

                          <Card className="overflow-hidden">
                            {/* Mark all */}
                            <div className="flex items-center gap-3 px-4 py-2 border-b bg-muted/30">
                              <input
                                type="checkbox"
                                className="rounded cursor-pointer"
                                checked={
                                  markedContacts.size ===
                                    (waContacts as any[]).length &&
                                  (waContacts as any[]).length > 0
                                }
                                onChange={e =>
                                  setMarkedContacts(
                                    e.target.checked
                                      ? new Set(
                                          (waContacts as any[]).map(
                                            (c: any) => c.id
                                          )
                                        )
                                      : new Set()
                                  )
                                }
                              />
                              <span className="text-xs text-muted-foreground">
                                Mark all ({(waContacts as any[]).length}{" "}
                                contacts)
                              </span>
                            </div>
                            <div className="divide-y max-h-96 overflow-y-auto">
                              {(waContacts as any[])
                                .filter(
                                  (c: any) =>
                                    !contactSearch ||
                                    c.phone?.includes(contactSearch) ||
                                    c.name
                                      ?.toLowerCase()
                                      .includes(contactSearch.toLowerCase())
                                )
                                .map((c: any) => (
                                  <div
                                    key={c.id}
                                    className={`flex items-center gap-3 px-4 py-2.5 hover:bg-muted/20 ${markedContacts.has(c.id) ? "bg-accent/5" : ""}`}
                                  >
                                    <input
                                      type="checkbox"
                                      className="rounded cursor-pointer shrink-0"
                                      checked={markedContacts.has(c.id)}
                                      onChange={e =>
                                        setMarkedContacts(prev => {
                                          const n = new Set(prev);
                                          e.target.checked
                                            ? n.add(c.id)
                                            : n.delete(c.id);
                                          return n;
                                        })
                                      }
                                    />
                                    <div className="w-8 h-8 rounded-full bg-[#25d366]/20 flex items-center justify-center text-xs font-bold text-[#25d366] shrink-0">
                                      {(c.name ?? c.phone)?.[0]?.toUpperCase()}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-medium truncate">
                                        {c.name || (
                                          <span className="text-muted-foreground italic text-xs">
                                            No name
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-xs font-mono text-muted-foreground">
                                        +{c.phone}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleOptIn.mutate({
                                            phone: c.phone,
                                            optedIn: !c.optedIn,
                                          })
                                        }
                                        className={`text-[10px] px-2 py-0.5 rounded-full cursor-pointer font-bold ${c.optedIn ? "bg-[#25d366]/20 text-[#25d366]" : "bg-gray-100 text-gray-400"}`}
                                      >
                                        {c.optedIn ? "✓" : "✗"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (confirm("Delete?"))
                                            deleteContact.mutate({ id: c.id });
                                        }}
                                        className="text-red-300 hover:text-red-600 cursor-pointer text-xs w-5 h-5 flex items-center justify-center rounded hover:bg-red-50"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          </Card>
                        </div>
                      )}

                      {/* ── Lists ── */}
                      {listSubTab === "lists" && (
                        <div className="space-y-3">
                          {!selectedListView ? (
                            <>
                              <div className="flex items-center justify-between">
                                <p className="text-sm text-muted-foreground">
                                  {(waLists as any[]).length} lists
                                </p>
                                <Button
                                  size="sm"
                                  className="bg-accent text-white"
                                  onClick={() => {
                                    const name = prompt("List name:");
                                    if (name) createList.mutate({ name });
                                  }}
                                >
                                  + New List
                                </Button>
                              </div>
                              <div className="space-y-2">
                                {(waLists as any[]).length === 0 && (
                                  <Card className="p-8 text-center text-muted-foreground">
                                    <p className="text-2xl mb-2">📋</p>
                                    <p className="text-sm">
                                      No lists yet. Import a CSV to create your
                                      first list.
                                    </p>
                                  </Card>
                                )}
                                {(waLists as any[]).map((list: any) => (
                                  <Card
                                    key={list.id}
                                    className="p-4 hover:border-accent/40 cursor-pointer transition-all"
                                    onClick={() => {
                                      setSelectedListView(list);
                                      setListMemberSearch("");
                                      setMarkedContacts(new Set());
                                    }}
                                  >
                                    <div className="flex items-center justify-between">
                                      <div>
                                        <p className="font-semibold">
                                          {list.name}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                          {list.contactCount ?? 0} contacts ·
                                          Created{" "}
                                          {new Date(
                                            list.createdAt
                                          ).toLocaleDateString("en-KE")}
                                        </p>
                                      </div>
                                      <div
                                        className="flex gap-2"
                                        onClick={e => e.stopPropagation()}
                                      >
                                        <button
                                          type="button"
                                          className="text-xs px-2 py-1 rounded border hover:border-accent cursor-pointer"
                                          onClick={() => {
                                            const n = prompt(
                                              "New name:",
                                              list.name
                                            );
                                            if (n)
                                              renameListMut.mutate({
                                                id: list.id,
                                                name: n,
                                              });
                                          }}
                                        >
                                          ✎ Rename
                                        </button>
                                        <button
                                          type="button"
                                          className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50 cursor-pointer"
                                          onClick={() => {
                                            if (
                                              confirm(
                                                `Delete list "${list.name}"?`
                                              )
                                            )
                                              deleteList.mutate({
                                                id: list.id,
                                              });
                                          }}
                                        >
                                          🗑
                                        </button>
                                        <button
                                          type="button"
                                          className="text-xs px-3 py-1 rounded bg-[#25d366] text-white font-semibold cursor-pointer"
                                          onClick={() => {
                                            setSelectedListIds(prev =>
                                              prev.includes(list.id)
                                                ? prev.filter(
                                                    id => id !== list.id
                                                  )
                                                : [...prev, list.id]
                                            );
                                            setSettingsTab("compose");
                                            toast.success(
                                              `"${list.name}" added to compose`
                                            );
                                          }}
                                        >
                                          Use →
                                        </button>
                                      </div>
                                    </div>
                                  </Card>
                                ))}
                              </div>
                            </>
                          ) : (
                            // List detail view
                            <div className="space-y-3">
                              <div className="flex items-center gap-3 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedListView(null)}
                                  className="text-muted-foreground hover:text-foreground cursor-pointer text-sm"
                                >
                                  ← Back
                                </button>
                                <h3 className="font-bold">
                                  {selectedListView.name}
                                </h3>
                                <span className="text-xs bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                                  {(listMembers as any[]).length} contacts
                                </span>
                                <Button
                                  size="sm"
                                  className="bg-[#25d366] text-white ml-auto"
                                  onClick={() => {
                                    setSelectedListIds(prev =>
                                      prev.includes(selectedListView.id)
                                        ? prev
                                        : [...prev, selectedListView.id]
                                    );
                                    setSettingsTab("compose");
                                  }}
                                >
                                  📤 Send to this list →
                                </Button>
                              </div>

                              {/* Add single contact to this list */}
                              <Card className="p-3 border-[#25d366]/20 bg-[#25d366]/5">
                                <p className="text-xs font-semibold mb-2 text-[#25d366]">
                                  + Add contact to this list
                                </p>
                                <div className="flex gap-2">
                                  <select
                                    value={manualCountry}
                                    onChange={e =>
                                      setManualCountry(e.target.value)
                                    }
                                    className="rounded-md border border-input bg-background px-2 py-1.5 text-xs w-32 shrink-0"
                                  >
                                    {[
                                      { code: "254", label: "🇰🇪 +254" },
                                      { code: "255", label: "🇹🇿 +255" },
                                      { code: "256", label: "🇺🇬 +256" },
                                      { code: "234", label: "🇳🇬 +234" },
                                      { code: "44", label: "🇬🇧 +44" },
                                      { code: "1", label: "🇺🇸 +1" },
                                    ].map(c => (
                                      <option key={c.code} value={c.code}>
                                        {c.label}
                                      </option>
                                    ))}
                                  </select>
                                  <Input
                                    placeholder="Phone number"
                                    value={newContactPhone}
                                    onChange={e =>
                                      setNewContactPhone(
                                        e.target.value.replace(
                                          /[^\d\s\-+()]/g,
                                          ""
                                        )
                                      )
                                    }
                                    onKeyDown={e => {
                                      if (e.key === "Enter") {
                                        e.preventDefault(); /* add below */
                                      }
                                    }}
                                    className="font-mono text-sm flex-1"
                                  />
                                  <Input
                                    placeholder="Name (optional)"
                                    value={newContactName}
                                    onChange={e =>
                                      setNewContactName(e.target.value)
                                    }
                                    className="text-sm flex-1"
                                  />
                                  <Button
                                    size="sm"
                                    className="bg-[#25d366] text-white shrink-0"
                                    disabled={!newContactPhone.trim()}
                                    onClick={async () => {
                                      const phone = normalisePhone(
                                        newContactPhone.trim(),
                                        manualCountry
                                      );
                                      if (!phone || phone.length < 7) {
                                        toast.error("Invalid phone number");
                                        return;
                                      }
                                      try {
                                        // Pass listId to server so it adds to contact AND list atomically
                                        await addContact.mutateAsync({
                                          phone,
                                          name:
                                            newContactName.trim() || undefined,
                                          listId: selectedListView.id,
                                        });
                                        toast.success(
                                          `Contact added to ${selectedListView.name}`
                                        );
                                        setNewContactPhone("");
                                        setNewContactName("");
                                        refetchListMembers();
                                        refetchLists(); // refresh count
                                      } catch (e: any) {
                                        toast.error(
                                          e?.message ?? "Failed to add contact"
                                        );
                                      }
                                    }}
                                  >
                                    + Add
                                  </Button>
                                </div>
                              </Card>

                              <div className="flex gap-2">
                                <Input
                                  placeholder="Search contacts in this list…"
                                  value={listMemberSearch}
                                  onChange={e =>
                                    setListMemberSearch(e.target.value)
                                  }
                                  className="text-sm flex-1"
                                />
                              </div>

                              <Card className="overflow-hidden">
                                {(listMembers as any[]).length === 0 ? (
                                  <p className="text-center text-muted-foreground text-sm py-8">
                                    No contacts in this list yet. Add one above
                                    or import a CSV.
                                  </p>
                                ) : (
                                  <div className="divide-y max-h-96 overflow-y-auto">
                                    {(listMembers as any[])
                                      .filter(
                                        (m: any) =>
                                          !listMemberSearch ||
                                          m.name
                                            ?.toLowerCase()
                                            .includes(
                                              listMemberSearch.toLowerCase()
                                            ) ||
                                          m.phone?.includes(listMemberSearch)
                                      )
                                      .map((m: any) => (
                                        <div
                                          key={m.id}
                                          className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/20 group"
                                        >
                                          <div className="w-8 h-8 rounded-full bg-[#25d366]/20 text-[#25d366] flex items-center justify-center text-xs font-bold shrink-0">
                                            {(m.name ??
                                              m.phone)?.[0]?.toUpperCase()}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium">
                                              {m.name || (
                                                <span className="text-muted-foreground italic text-xs">
                                                  No name
                                                </span>
                                              )}
                                            </p>
                                            <p className="text-xs font-mono text-muted-foreground">
                                              +{m.phone}
                                            </p>
                                          </div>
                                          <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button
                                              type="button"
                                              className="text-xs px-2 py-1 rounded border border-border hover:border-accent cursor-pointer text-muted-foreground hover:text-accent"
                                              onClick={() => {
                                                const newPhone = prompt(
                                                  "Edit phone number:",
                                                  m.phone
                                                );
                                                if (
                                                  newPhone &&
                                                  newPhone !== m.phone
                                                ) {
                                                  const normalised =
                                                    normalisePhone(
                                                      newPhone.trim(),
                                                      "+254"
                                                    );
                                                  if (normalised) {
                                                    addContact.mutate({
                                                      phone: normalised,
                                                      name: m.name || undefined,
                                                    });
                                                    toast.success(
                                                      "Contact updated"
                                                    );
                                                  } else
                                                    toast.error(
                                                      "Invalid phone number"
                                                    );
                                                }
                                              }}
                                            >
                                              ✎ Edit
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                removeFromListMut.mutate({
                                                  listId: selectedListView.id,
                                                  contactId: m.id,
                                                })
                                              }
                                              className="text-xs px-2 py-1 rounded border border-red-200 text-red-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                            >
                                              ✕
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                  </div>
                                )}
                              </Card>

                              {/* Import CSV to this list */}
                              <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed cursor-pointer hover:border-[#25d366] hover:bg-[#25d366]/5 transition-colors text-sm text-muted-foreground">
                                <span>📁</span> Import more contacts from CSV
                                into this list
                                <input
                                  type="file"
                                  accept=".csv,.txt"
                                  className="hidden"
                                  onChange={e => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    const reader = new FileReader();
                                    reader.onload = ev => {
                                      parseCsvForDialog(
                                        String(ev.target?.result ?? "")
                                      );
                                      setCsvTargetListId(selectedListView.id);
                                    };
                                    reader.readAsText(file);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── TEMPLATES TAB ── */}
                  {settingsTab === "templates" && (
                    <div className="space-y-6">
                      <div className="flex items-center justify-between flex-wrap gap-3">
                        <div>
                          <p className="font-semibold">
                            WhatsApp Approved Templates
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Click a template to preview how it looks on the
                            recipient's phone, set the image, and send.
                          </p>
                        </div>
                        <a
                          href="https://business.facebook.com/wa/manage/message-templates/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-accent hover:underline font-medium"
                        >
                          + Create new template →
                        </a>
                      </div>

                      {!waTemplates?.ok && (
                        <Card className="p-6 text-center text-muted-foreground">
                          {waTemplates?.error ?? "Loading templates…"}
                        </Card>
                      )}
                      {waTemplates?.ok && !waTemplates.templates?.length && (
                        <Card className="p-6 text-center text-muted-foreground">
                          No approved templates yet. Usually takes 24–48h after
                          submitting to Meta.
                        </Card>
                      )}

                      {waTemplates?.ok &&
                        (waTemplates.templates?.length ?? 0) > 0 && (
                          <div className="grid md:grid-cols-2 gap-6">
                            {/* Left — template list */}
                            <div className="space-y-3">
                              {waTemplates!.templates!.map((tpl: any) => {
                                const isSelected =
                                  selectedTemplate?.name === tpl.name;
                                return (
                                  <Card
                                    key={tpl.name}
                                    className={`p-4 cursor-pointer transition-all hover:border-accent/50 ${isSelected ? "border-accent bg-accent/5 shadow-sm" : ""}`}
                                    onClick={() => {
                                      setSelectedTemplate(
                                        isSelected ? null : tpl
                                      );
                                      setTemplateBodyVar("");
                                      setTemplateHeaderImg(prev => ({
                                        ...prev,
                                      }));
                                    }}
                                  >
                                    <div className="flex items-center justify-between mb-2">
                                      <span className="font-semibold text-sm">
                                        {tpl.name}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">
                                          ✓ Approved
                                        </span>
                                        <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                                          {tpl.category}
                                        </span>
                                      </div>
                                    </div>
                                    {/* Mini preview */}
                                    <div className="bg-[#e5ddd5] rounded-lg p-2 mt-2">
                                      <div className="bg-white rounded-lg overflow-hidden shadow-sm max-w-[220px]">
                                        {(() => {
                                          const hdr = tpl.components?.find(
                                            (c: any) => c.type === "HEADER"
                                          );
                                          const body = tpl.components?.find(
                                            (c: any) => c.type === "BODY"
                                          );
                                          const btns = tpl.components?.find(
                                            (c: any) => c.type === "BUTTONS"
                                          );
                                          const imgSrc =
                                            templateHeaderImg[tpl.name] ||
                                            proxyImg(
                                              hdr?.example?.header_handle?.[0]
                                            );
                                          return (
                                            <>
                                              {hdr?.format === "IMAGE" &&
                                                (imgSrc ? (
                                                  <img
                                                    src={imgSrc}
                                                    alt=""
                                                    className="w-full h-20 object-cover"
                                                    onError={e => {
                                                      (
                                                        e.target as HTMLImageElement
                                                      ).style.display = "none";
                                                    }}
                                                  />
                                                ) : (
                                                  <div className="w-full h-20 bg-gray-200 flex items-center justify-center text-xs text-gray-400">
                                                    📷 Image header
                                                  </div>
                                                ))}
                                              <div className="p-2 text-xs text-gray-800 leading-relaxed line-clamp-3">
                                                {body?.text}
                                              </div>
                                              {btns?.buttons?.length > 0 && (
                                                <div className="border-t divide-y">
                                                  {btns.buttons.map(
                                                    (b: any, i: number) => (
                                                      <div
                                                        key={i}
                                                        className="text-center text-xs text-[#0099cc] font-medium py-1.5"
                                                      >
                                                        {b.type === "URL"
                                                          ? "🔗"
                                                          : "↩"}{" "}
                                                        {b.text}
                                                      </div>
                                                    )
                                                  )}
                                                </div>
                                              )}
                                            </>
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  </Card>
                                );
                              })}
                            </div>

                            {/* Right — full preview + send */}
                            <div className="space-y-4">
                              {selectedTemplate ? (
                                (() => {
                                  const hdr = selectedTemplate.components?.find(
                                    (c: any) => c.type === "HEADER"
                                  );
                                  const body =
                                    selectedTemplate.components?.find(
                                      (c: any) => c.type === "BODY"
                                    );
                                  const footer =
                                    selectedTemplate.components?.find(
                                      (c: any) => c.type === "FOOTER"
                                    );
                                  const btns =
                                    selectedTemplate.components?.find(
                                      (c: any) => c.type === "BUTTONS"
                                    );
                                  const imgSrc =
                                    templateHeaderImg[selectedTemplate.name] ||
                                    hdr?.example?.header_handle?.[0];
                                  const previewBody = templateBodyVar
                                    ? body?.text?.replace(
                                        /\{\{1\}\}/g,
                                        templateBodyVar
                                      )
                                    : body?.text;
                                  return (
                                    <div className="space-y-4">
                                      {/* Full phone preview */}
                                      <div>
                                        <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
                                          Preview — as seen on recipient's phone
                                        </p>
                                        <div className="bg-[#111b21] rounded-3xl p-3 shadow-xl max-w-[320px] mx-auto">
                                          {/* Phone top bar */}
                                          <div className="flex items-center gap-2 px-2 py-1 mb-2">
                                            <div className="w-8 h-8 rounded-full bg-[#25d366] flex items-center justify-center text-white text-xs font-bold">
                                              A
                                            </div>
                                            <div>
                                              <p className="text-white text-xs font-semibold">
                                                Affix
                                              </p>
                                              <p className="text-gray-400 text-[10px]">
                                                online
                                              </p>
                                            </div>
                                          </div>
                                          {/* Chat area */}
                                          <div
                                            className="bg-[#0a1929] rounded-2xl p-3 min-h-[300px]"
                                            style={{
                                              backgroundImage:
                                                "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.02'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
                                            }}
                                          >
                                            {/* Message bubble */}
                                            <div className="max-w-[260px]">
                                              <div className="bg-[#202c33] rounded-lg overflow-hidden shadow-md">
                                                {/* Header image */}
                                                {hdr?.format === "IMAGE" &&
                                                  (imgSrc ? (
                                                    <img
                                                      src={imgSrc}
                                                      alt=""
                                                      className="w-full max-h-40 object-cover"
                                                      onError={e => {
                                                        (
                                                          e.target as HTMLImageElement
                                                        ).style.display =
                                                          "none";
                                                      }}
                                                    />
                                                  ) : (
                                                    <div className="w-full h-32 bg-[#2a3942] flex items-center justify-center text-gray-500 text-sm">
                                                      📷 Image will appear here
                                                    </div>
                                                  ))}
                                                {/* Body */}
                                                <div className="p-3">
                                                  <p className="text-[#e9edef] text-xs leading-relaxed whitespace-pre-wrap">
                                                    {previewBody}
                                                  </p>
                                                  {footer && (
                                                    <p className="text-[#8696a0] text-[10px] mt-1.5">
                                                      {footer.text}
                                                    </p>
                                                  )}
                                                  <p className="text-[#8696a0] text-[10px] text-right mt-1">
                                                    12:34 ✓✓
                                                  </p>
                                                </div>
                                                {/* Buttons */}
                                                {btns?.buttons?.length > 0 && (
                                                  <div className="border-t border-[#2a3942] divide-y divide-[#2a3942]">
                                                    {btns.buttons.map(
                                                      (b: any, i: number) => (
                                                        <div
                                                          key={i}
                                                          className="text-center text-[#00a3ff] text-xs font-medium py-2.5 cursor-pointer hover:bg-[#2a3942]"
                                                        >
                                                          {b.type === "URL"
                                                            ? "🔗 "
                                                            : "↩ "}
                                                          {b.text}
                                                        </div>
                                                      )
                                                    )}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Config */}
                                      <Card className="p-4 space-y-3">
                                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                                          Customise before sending
                                        </p>
                                        {hdr?.format === "IMAGE" && (
                                          <div>
                                            <Label className="text-xs font-semibold mb-1 block">
                                              Custom image URL (optional — uses
                                              template default if blank)
                                            </Label>
                                            <Input
                                              placeholder="https://your-site.com/image.jpg"
                                              className="text-xs font-mono"
                                              value={
                                                templateHeaderImg[
                                                  selectedTemplate.name
                                                ] ?? ""
                                              }
                                              onChange={e =>
                                                setTemplateHeaderImg(prev => ({
                                                  ...prev,
                                                  [selectedTemplate.name]:
                                                    e.target.value,
                                                }))
                                              }
                                            />
                                          </div>
                                        )}
                                        {body?.text?.includes("{{") && (
                                          <div>
                                            <Label className="text-xs font-semibold mb-1 block">
                                              Variable {"{{1}}"} value
                                            </Label>
                                            <Input
                                              placeholder="e.g. John, 20% off, your booking reference"
                                              value={templateBodyVar}
                                              onChange={e =>
                                                setTemplateBodyVar(
                                                  e.target.value
                                                )
                                              }
                                              className="text-sm"
                                            />
                                          </div>
                                        )}

                                        <div className="pt-2 space-y-2">
                                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span>Recipients</span>
                                            <span className="font-semibold text-foreground">
                                              {importedPhones.length} numbers
                                              loaded
                                            </span>
                                          </div>
                                          {importedPhones.length === 0 && (
                                            <p className="text-xs text-amber-600">
                                              Go to Compose tab → Phone Numbers
                                              section to add recipients first
                                            </p>
                                          )}
                                          <Button
                                            className="w-full bg-[#25d366] hover:bg-[#1ea855] text-white font-semibold"
                                            disabled={
                                              sendTemplate.isPending ||
                                              importedPhones.length === 0
                                            }
                                            onClick={() => {
                                              if (
                                                !confirm(
                                                  `Send "${selectedTemplate.name}" to ${importedPhones.length} numbers?`
                                                )
                                              )
                                                return;
                                              const components: any[] = [];
                                              const customImg =
                                                templateHeaderImg[
                                                  selectedTemplate.name
                                                ];
                                              if (
                                                hdr?.format === "IMAGE" &&
                                                customImg
                                              ) {
                                                components.push({
                                                  type: "header",
                                                  parameters: [
                                                    {
                                                      type: "image",
                                                      image: {
                                                        link: customImg,
                                                      },
                                                    },
                                                  ],
                                                });
                                              }
                                              if (
                                                templateBodyVar &&
                                                body?.text?.includes("{{")
                                              ) {
                                                components.push({
                                                  type: "body",
                                                  parameters: [
                                                    {
                                                      type: "text",
                                                      text: templateBodyVar,
                                                    },
                                                  ],
                                                });
                                              }
                                              sendTemplate.mutate({
                                                phones: importedPhones,
                                                templateName:
                                                  selectedTemplate.name,
                                                languageCode:
                                                  selectedTemplate.language,
                                                bodyText:
                                                  templateBodyVar || undefined,
                                              });
                                            }}
                                          >
                                            {sendTemplate.isPending
                                              ? "Sending…"
                                              : `📤 Send to ${importedPhones.length} numbers`}
                                          </Button>
                                        </div>
                                      </Card>
                                    </div>
                                  );
                                })()
                              ) : (
                                <div className="text-center text-muted-foreground py-16">
                                  <p className="text-4xl mb-3">📱</p>
                                  <p className="text-sm">
                                    Select a template on the left to see a full
                                    phone preview
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  {
                    settingsTab === "compose" && (
                      <>
                        {/* Channel selector cards */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {[
                            {
                              key: "email",
                              label: "Email",
                              emoji: "✉️",
                              desc: "All users with email",
                            },
                            {
                              key: "whatsapp",
                              label: "WhatsApp",
                              emoji: "💬",
                              desc: "Direct to phone",
                            },
                            {
                              key: "sms",
                              label: "SMS",
                              emoji: "📱",
                              desc: "Africa's Talking",
                            },
                            {
                              key: "facebook",
                              label: "Facebook",
                              emoji: "📘",
                              desc: "Messenger inbox",
                            },
                          ].map(ch => {
                            const active =
                              channelStatus?.[
                                ch.key as keyof typeof channelStatus
                              ];
                            const selected = broadcastChannels.includes(ch.key);
                            return (
                              <button
                                key={ch.key}
                                type="button"
                                disabled={!active}
                                onClick={() =>
                                  active &&
                                  setBroadcastChannels(prev =>
                                    selected
                                      ? prev.filter(c => c !== ch.key)
                                      : [...prev, ch.key]
                                  )
                                }
                                className={`relative p-4 rounded-2xl border-2 text-left transition-all cursor-pointer group ${
                                  selected && active
                                    ? "border-accent bg-accent/5 shadow-md"
                                    : active
                                      ? "border-border hover:border-accent/40 bg-background"
                                      : "border-dashed border-muted opacity-40 cursor-not-allowed bg-muted/20"
                                }`}
                              >
                                {selected && active && (
                                  <div className="absolute top-3 right-3 w-4 h-4 rounded-full bg-accent flex items-center justify-center">
                                    <span className="text-white text-[8px] font-bold">
                                      ✓
                                    </span>
                                  </div>
                                )}
                                <span className="text-2xl block mb-2">
                                  {ch.emoji}
                                </span>
                                <p className="font-bold text-sm">{ch.label}</p>
                                <p
                                  className={`text-xs mt-0.5 ${active ? "text-muted-foreground" : "text-muted-foreground/50"}`}
                                >
                                  {active ? ch.desc : "Not configured"}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid md:grid-cols-2 gap-6">
                          {/* LEFT — Composer */}
                          <div className="space-y-5">
                            {/* Channels — now just audience selector inline */}
                            <div>
                              <Label className="text-sm font-semibold mb-2 block">
                                Send via
                              </Label>
                              <div className="flex flex-wrap gap-2">
                                {[
                                  { key: "email", label: "Email" },
                                  { key: "whatsapp", label: "WhatsApp" },
                                  { key: "sms", label: "SMS" },
                                  { key: "facebook", label: "Facebook" },
                                ].map(ch => {
                                  const checked = broadcastChannels.includes(
                                    ch.key
                                  );
                                  const available =
                                    channelStatus?.[
                                      ch.key as keyof typeof channelStatus
                                    ] ?? ch.key === "email";
                                  return (
                                    <button
                                      key={ch.key}
                                      type="button"
                                      disabled={!available}
                                      onClick={() =>
                                        setBroadcastChannels(prev =>
                                          checked
                                            ? prev.filter(c => c !== ch.key)
                                            : [...prev, ch.key]
                                        )
                                      }
                                      className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all ${checked && available ? "bg-accent text-white border-accent" : "bg-muted text-muted-foreground border-border"} ${!available ? "opacity-40 cursor-not-allowed" : "cursor-pointer hover:border-accent"}`}
                                    >
                                      {ch.label}
                                      {!available ? " ⚙" : ""}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Audience */}
                            <div>
                              <Label className="text-sm font-semibold mb-2 block">
                                Recipients
                              </Label>
                              <div className="flex gap-2 flex-wrap">
                                {[
                                  { key: "all", label: "All Users" },
                                  { key: "hosts", label: "Hosts Only" },
                                  { key: "users_only", label: "Clients Only" },
                                  {
                                    key: "imported",
                                    label: "Imported Numbers",
                                  },
                                ].map(a => (
                                  <button
                                    key={a.key}
                                    type="button"
                                    onClick={() =>
                                      setBroadcastAudience(a.key as any)
                                    }
                                    className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all cursor-pointer ${broadcastAudience === a.key ? "bg-accent text-white border-accent" : "bg-muted text-muted-foreground border-border hover:border-accent"}`}
                                  >
                                    {a.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Phone number management — shown when WhatsApp selected or imported audience */}
                            {(broadcastChannels.includes("whatsapp") ||
                              broadcastAudience === "imported") && (
                              <div className="border rounded-xl p-4 space-y-4 bg-muted/30">
                                <div className="flex items-center justify-between">
                                  <Label className="text-sm font-semibold">
                                    Phone Numbers
                                  </Label>
                                  {importedPhones.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setImportedPhones([]);
                                        setImportError("");
                                      }}
                                      className="text-xs text-red-500 hover:text-red-700 cursor-pointer font-medium"
                                    >
                                      Clear all ({importedPhones.length})
                                    </button>
                                  )}
                                </div>

                                {/* Country code + manual entry */}
                                <div className="space-y-2">
                                  <p className="text-xs text-muted-foreground font-medium">
                                    Add number manually (any country)
                                  </p>
                                  <div className="flex gap-2">
                                    <select
                                      value={manualCountry}
                                      onChange={e =>
                                        setManualCountry(e.target.value)
                                      }
                                      className="shrink-0 rounded-md border border-input bg-background px-2 py-2 text-sm font-mono w-36"
                                    >
                                      {[
                                        { code: "254", label: "🇰🇪 +254 Kenya" },
                                        {
                                          code: "255",
                                          label: "🇹🇿 +255 Tanzania",
                                        },
                                        {
                                          code: "256",
                                          label: "🇺🇬 +256 Uganda",
                                        },
                                        {
                                          code: "250",
                                          label: "🇷🇼 +250 Rwanda",
                                        },
                                        {
                                          code: "251",
                                          label: "🇪🇹 +251 Ethiopia",
                                        },
                                        {
                                          code: "234",
                                          label: "🇳🇬 +234 Nigeria",
                                        },
                                        { code: "233", label: "🇬🇭 +233 Ghana" },
                                        {
                                          code: "27",
                                          label: "🇿🇦 +27 S. Africa",
                                        },
                                        { code: "44", label: "🇬🇧 +44 UK" },
                                        {
                                          code: "1",
                                          label: "🇺🇸 +1 USA/Canada",
                                        },
                                        { code: "971", label: "🇦🇪 +971 UAE" },
                                        { code: "966", label: "🇸🇦 +966 Saudi" },
                                        { code: "49", label: "🇩🇪 +49 Germany" },
                                        { code: "33", label: "🇫🇷 +33 France" },
                                        { code: "91", label: "🇮🇳 +91 India" },
                                        { code: "86", label: "🇨🇳 +86 China" },
                                        {
                                          code: "61",
                                          label: "🇦🇺 +61 Australia",
                                        },
                                      ].map(c => (
                                        <option key={c.code} value={c.code}>
                                          {c.label}
                                        </option>
                                      ))}
                                    </select>
                                    <Input
                                      className="font-mono flex-1"
                                      placeholder="712 345 678"
                                      value={manualPhone}
                                      onChange={e =>
                                        setManualPhone(
                                          e.target.value.replace(
                                            /[^\d\s\-+()]/g,
                                            ""
                                          )
                                        )
                                      }
                                      onKeyDown={e => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          addManualPhone();
                                        }
                                      }}
                                    />
                                    <Button
                                      type="button"
                                      onClick={addManualPhone}
                                      className="shrink-0 bg-accent text-white hover:bg-accent/90"
                                    >
                                      + Add
                                    </Button>
                                  </div>
                                </div>

                                {/* CSV / TXT upload */}
                                <div className="space-y-2">
                                  <p className="text-xs text-muted-foreground font-medium">
                                    Or import from file / paste list / Google
                                  </p>
                                  <div className="flex gap-2 flex-wrap">
                                    <label className="flex-1 min-w-[120px] cursor-pointer">
                                      <div className="border-2 border-dashed rounded-lg p-2.5 text-center hover:border-accent transition-colors text-sm text-muted-foreground">
                                        📁 Upload CSV or TXT
                                      </div>
                                      <input
                                        type="file"
                                        accept=".csv,.txt,text/plain,text/csv"
                                        className="hidden"
                                        onChange={handlePhoneFileUpload}
                                      />
                                    </label>
                                    <Textarea
                                      className="flex-1 min-w-[120px] font-mono text-xs resize-none"
                                      rows={2}
                                      placeholder={
                                        "+254 712 345 678\n+1 555 234 5678"
                                      }
                                      onBlur={e => {
                                        if (e.target.value.trim()) {
                                          parsePhoneFile(e.target.value);
                                          e.target.value = "";
                                        }
                                      }}
                                    />
                                  </div>
                                  {/* Google Contacts import */}
                                  <button
                                    type="button"
                                    onClick={importFromGoogleContacts}
                                    disabled={googleImporting}
                                    className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border-2 border-dashed border-[#4285F4]/40 hover:border-[#4285F4] hover:bg-[#4285F4]/5 transition-all cursor-pointer disabled:opacity-50 text-sm font-medium text-[#4285F4]"
                                  >
                                    {googleImporting ? (
                                      <span className="animate-spin">⟳</span>
                                    ) : (
                                      <svg
                                        viewBox="0 0 24 24"
                                        className="w-5 h-5"
                                        fill="none"
                                      >
                                        <path
                                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                          fill="#4285F4"
                                        />
                                        <path
                                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                          fill="#34A853"
                                        />
                                        <path
                                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                                          fill="#FBBC05"
                                        />
                                        <path
                                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                          fill="#EA4335"
                                        />
                                      </svg>
                                    )}
                                    {googleImporting
                                      ? "Connecting to Google…"
                                      : "Import from Google Contacts"}
                                  </button>
                                </div>

                                {importError && (
                                  <p
                                    className={`text-xs ${importError.startsWith("✓") ? "text-green-600" : "text-amber-600"}`}
                                  >
                                    {importError}
                                  </p>
                                )}

                                {/* Number list with remove buttons */}
                                {importedPhones.length > 0 && (
                                  <div className="max-h-40 overflow-y-auto bg-white rounded-lg border divide-y text-xs font-mono">
                                    {importedPhones.map((p, i) => (
                                      <div
                                        key={i}
                                        className="flex items-center justify-between px-3 py-1.5"
                                      >
                                        <span className="text-foreground">
                                          +{p}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setImportedPhones(prev =>
                                              prev.filter((_, j) => j !== i)
                                            )
                                          }
                                          className="text-red-400 hover:text-red-600 cursor-pointer ml-2 font-sans"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {importedPhones.length === 0 && (
                                  <p className="text-xs text-muted-foreground text-center py-1">
                                    No numbers added yet
                                  </p>
                                )}

                                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 space-y-1">
                                  <p className="font-semibold">
                                    Anti-spam built in:
                                  </p>
                                  <p>
                                    • 2–4s random delay between messages
                                    &nbsp;•&nbsp; 30s pause every 20 messages
                                  </p>
                                  <p>
                                    • Cold outreach to new numbers requires
                                    Meta-approved templates
                                  </p>
                                </div>
                              </div>
                            )}

                            {/* Subject — hidden when template is selected (template has its own header) */}
                            {!composeTemplate && (
                              <div>
                                <Label className="text-sm font-semibold mb-1.5 block">
                                  Subject / Title
                                </Label>
                                <Input
                                  placeholder="e.g. Hi {first_name}, new listings this weekend!"
                                  value={broadcastSubject}
                                  onChange={e =>
                                    setBroadcastSubject(e.target.value)
                                  }
                                  maxLength={200}
                                />
                              </div>
                            )}

                            {/* Template info banner — shown instead of subject when template selected */}
                            {composeTemplate &&
                              (() => {
                                const hdr = composeTemplate.components?.find(
                                  (c: any) => c.type === "HEADER"
                                );
                                const btns = composeTemplate.components?.find(
                                  (c: any) => c.type === "BUTTONS"
                                );
                                const needsImage = hdr?.format === "IMAGE";
                                const currentImg =
                                  templateHeaderImg[composeTemplate.name];
                                return (
                                  <div className="border border-[#25d366]/30 rounded-xl overflow-hidden">
                                    <div className="bg-[#25d366]/10 px-3 py-2 flex items-center gap-2">
                                      <span className="text-[#25d366] font-bold text-sm">
                                        📋 {composeTemplate.name}
                                      </span>
                                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                                        Approved
                                      </span>
                                      {btns?.buttons?.length > 0 && (
                                        <span className="text-xs text-muted-foreground ml-auto">
                                          {btns.buttons
                                            .map((b: any) => b.text)
                                            .join(" · ")}
                                        </span>
                                      )}
                                    </div>

                                    {needsImage && (
                                      <div className="p-3 space-y-2">
                                        <div className="flex items-center justify-between">
                                          <Label className="text-xs font-semibold text-red-600">
                                            🖼 Header Image — required for this
                                            template
                                          </Label>
                                          {currentImg && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setTemplateHeaderImg(prev => {
                                                  const n = { ...prev };
                                                  delete n[
                                                    composeTemplate.name
                                                  ];
                                                  return n;
                                                })
                                              }
                                              className="text-xs text-red-400 cursor-pointer"
                                            >
                                              ✕ Remove
                                            </button>
                                          )}
                                        </div>
                                        {currentImg ? (
                                          <div className="flex items-center gap-3">
                                            <img
                                              src={currentImg}
                                              alt=""
                                              className="w-20 h-14 object-cover rounded-lg border"
                                              onError={e => {
                                                (
                                                  e.target as HTMLImageElement
                                                ).style.display = "none";
                                              }}
                                            />
                                            <div>
                                              <p className="text-xs text-green-600 font-semibold">
                                                ✓ Image ready
                                              </p>
                                              <p className="text-[10px] text-muted-foreground font-mono truncate max-w-[200px]">
                                                {currentImg.slice(0, 50)}…
                                              </p>
                                            </div>
                                          </div>
                                        ) : (
                                          <div className="space-y-2">
                                            <label className="flex items-center gap-2 p-3 border-2 border-dashed border-red-200 rounded-lg cursor-pointer hover:border-[#25d366] hover:bg-[#25d366]/5 transition-colors">
                                              <span className="text-xl">
                                                📁
                                              </span>
                                              <div>
                                                <p className="text-sm font-medium text-red-600">
                                                  Upload header image
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                  Must be a public image — will
                                                  be shown at the top of the
                                                  WhatsApp message
                                                </p>
                                              </div>
                                              <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={async e => {
                                                  const file =
                                                    e.target.files?.[0];
                                                  if (!file) return;
                                                  e.target.value = "";
                                                  const reader =
                                                    new FileReader();
                                                  reader.onload = ev => {
                                                    const b64 = String(
                                                      ev.target?.result ?? ""
                                                    );
                                                    uploadFile.mutate(
                                                      {
                                                        base64: b64,
                                                        filename: file.name,
                                                        mimeType: file.type,
                                                      },
                                                      {
                                                        onSuccess: r => {
                                                          setTemplateHeaderImg(
                                                            prev => ({
                                                              ...prev,
                                                              [composeTemplate.name]:
                                                                r.url,
                                                            })
                                                          );
                                                        },
                                                      }
                                                    );
                                                  };
                                                  reader.readAsDataURL(file);
                                                }}
                                              />
                                            </label>
                                            <p className="text-xs text-muted-foreground">
                                              Or paste a public URL:{" "}
                                              <input
                                                className="border rounded px-2 py-0.5 text-xs font-mono w-64 ml-1"
                                                placeholder="https://..."
                                                onBlur={e => {
                                                  if (
                                                    e.target.value.startsWith(
                                                      "http"
                                                    )
                                                  ) {
                                                    setTemplateHeaderImg(
                                                      prev => ({
                                                        ...prev,
                                                        [composeTemplate.name]:
                                                          e.target.value,
                                                      })
                                                    );
                                                    e.target.value = "";
                                                  }
                                                }}
                                              />
                                            </p>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}

                            {/* Message with variable toolbar */}
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <Label className="text-sm font-semibold">
                                  Message
                                </Label>
                                <div className="flex gap-1 flex-wrap">
                                  <span className="text-xs text-muted-foreground mr-1">
                                    Insert:
                                  </span>
                                  {[
                                    "{name}",
                                    "{first_name}",
                                    "{email}",
                                    "{phone}",
                                  ].map(v => (
                                    <button
                                      key={v}
                                      type="button"
                                      onClick={() => insertVariable(v)}
                                      className="text-xs px-2 py-0.5 rounded bg-accent/10 text-accent hover:bg-accent/20 font-mono transition-colors cursor-pointer border border-accent/20"
                                    >
                                      {v}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <Textarea
                                ref={el => setMsgRef(el)}
                                placeholder={
                                  "Hi {first_name},\n\nWe have exciting new listings on Affix this week...\n\nCheck them out at affixworld.com"
                                }
                                value={broadcastMessage}
                                onChange={e =>
                                  setBroadcastMessage(e.target.value)
                                }
                                rows={8}
                                maxLength={5000}
                                className="resize-none font-mono text-sm"
                              />
                              <p className="text-xs text-muted-foreground mt-1">
                                {broadcastMessage.length}/5000 · Variables are
                                replaced with each recipient's real data
                              </p>

                              {/* Media upload — WhatsApp only, hidden when template selected (template includes its own media) */}
                              {broadcastChannels.includes("whatsapp") &&
                                !composeTemplate && (
                                  <div className="border-2 border-dashed rounded-xl p-3 space-y-2 bg-muted/10 hover:border-[#25d366]/40 transition-colors">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-xs font-semibold">
                                        📎 Attach Media (WhatsApp)
                                      </Label>
                                      {mediaFile && (
                                        <button
                                          type="button"
                                          onClick={() => setMediaFile(null)}
                                          className="text-xs text-red-500 cursor-pointer"
                                        >
                                          ✕ Remove
                                        </button>
                                      )}
                                    </div>
                                    {mediaFile ? (
                                      <div className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 border">
                                        <span className="text-lg">
                                          {mediaFile.type === "image"
                                            ? "🖼"
                                            : mediaFile.type === "video"
                                              ? "🎥"
                                              : mediaFile.type === "audio"
                                                ? "🎵"
                                                : "📄"}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                          <p className="text-xs font-medium truncate">
                                            {mediaFile.name}
                                          </p>
                                          <p className="text-[10px] text-muted-foreground">
                                            {uploadFile.isPending
                                              ? "Uploading…"
                                              : mediaFile.url
                                                ? "✓ Ready to send"
                                                : "Processing…"}
                                          </p>
                                        </div>
                                      </div>
                                    ) : (
                                      <label className="flex items-center justify-center gap-2 border border-dashed rounded-lg p-3 cursor-pointer hover:bg-muted/30 transition-colors text-sm text-muted-foreground">
                                        <span>📁</span> Click to upload image,
                                        video, audio or document
                                        <input
                                          type="file"
                                          className="hidden"
                                          accept="image/*,video/*,audio/*,.pdf,.doc,.docx"
                                          onChange={handleMediaFileUpload}
                                        />
                                      </label>
                                    )}
                                  </div>
                                )}

                              {/* Button options — WhatsApp only, hidden when template selected (template has its own buttons) */}
                              {broadcastChannels.includes("whatsapp") &&
                                !composeTemplate && (
                                  <div className="border rounded-xl p-3 space-y-3 bg-muted/10">
                                    <div className="flex items-center justify-between">
                                      <Label className="text-xs font-semibold">
                                        🔘 Add Buttons (optional)
                                      </Label>
                                      <span className="text-[10px] text-muted-foreground">
                                        Quick Reply max 3 · URL max 2 · Phone
                                        max 1
                                      </span>
                                    </div>
                                    {composeButtons.map((btn, i) => (
                                      <div
                                        key={i}
                                        className="flex gap-2 items-center"
                                      >
                                        <select
                                          value={btn.type}
                                          onChange={e =>
                                            setComposeButtons(prev =>
                                              prev.map((b, j) =>
                                                j === i
                                                  ? {
                                                      ...b,
                                                      type: e.target.value,
                                                    }
                                                  : b
                                              )
                                            )
                                          }
                                          className="rounded-md border border-input bg-background px-2 py-1.5 text-xs w-32 shrink-0"
                                        >
                                          <option value="quick_reply">
                                            ↩ Quick Reply
                                          </option>
                                          <option value="url">
                                            🔗 Visit Website
                                          </option>
                                          <option value="phone">
                                            📞 Call Number
                                          </option>
                                          <option value="copy_code">
                                            📋 Copy Code
                                          </option>
                                        </select>
                                        <Input
                                          placeholder="Button label"
                                          value={btn.text}
                                          onChange={e =>
                                            setComposeButtons(prev =>
                                              prev.map((b, j) =>
                                                j === i
                                                  ? {
                                                      ...b,
                                                      text: e.target.value,
                                                    }
                                                  : b
                                              )
                                            )
                                          }
                                          className="text-xs flex-1"
                                        />
                                        {btn.type === "url" && (
                                          <Input
                                            placeholder="https://…"
                                            value={btn.url ?? ""}
                                            onChange={e =>
                                              setComposeButtons(prev =>
                                                prev.map((b, j) =>
                                                  j === i
                                                    ? {
                                                        ...b,
                                                        url: e.target.value,
                                                      }
                                                    : b
                                                )
                                              )
                                            }
                                            className="text-xs flex-1 font-mono"
                                          />
                                        )}
                                        {btn.type === "phone" && (
                                          <Input
                                            placeholder="+254…"
                                            value={btn.phone ?? ""}
                                            onChange={e =>
                                              setComposeButtons(prev =>
                                                prev.map((b, j) =>
                                                  j === i
                                                    ? {
                                                        ...b,
                                                        phone: e.target.value,
                                                      }
                                                    : b
                                                )
                                              )
                                            }
                                            className="text-xs flex-1 font-mono"
                                          />
                                        )}
                                        {btn.type === "copy_code" && (
                                          <Input
                                            placeholder="Promo code"
                                            value={btn.code ?? ""}
                                            onChange={e =>
                                              setComposeButtons(prev =>
                                                prev.map((b, j) =>
                                                  j === i
                                                    ? {
                                                        ...b,
                                                        code: e.target.value,
                                                      }
                                                    : b
                                                )
                                              )
                                            }
                                            className="text-xs flex-1"
                                          />
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setComposeButtons(prev =>
                                              prev.filter((_, j) => j !== i)
                                            )
                                          }
                                          className="text-red-400 hover:text-red-600 cursor-pointer shrink-0 text-sm"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ))}
                                    {composeButtons.length < 10 && (
                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setComposeButtons(prev => [
                                              ...prev,
                                              { type: "quick_reply", text: "" },
                                            ])
                                          }
                                          className="text-xs px-3 py-1.5 rounded-lg border border-dashed hover:border-[#25d366] hover:text-[#25d366] cursor-pointer transition-colors"
                                        >
                                          + Quick Reply
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setComposeButtons(prev => [
                                              ...prev,
                                              {
                                                type: "url",
                                                text: "",
                                                url: "",
                                              },
                                            ])
                                          }
                                          className="text-xs px-3 py-1.5 rounded-lg border border-dashed hover:border-accent hover:text-accent cursor-pointer transition-colors"
                                        >
                                          + Visit Website
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setComposeButtons(prev => [
                                              ...prev,
                                              {
                                                type: "phone",
                                                text: "",
                                                phone: "",
                                              },
                                            ])
                                          }
                                          className="text-xs px-3 py-1.5 rounded-lg border border-dashed hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
                                        >
                                          + Call
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}

                              {/* Contact list selector */}
                              {(waLists as any[]).length > 0 && (
                                <div className="border rounded-xl p-3 space-y-2 bg-muted/10">
                                  <div className="flex items-center justify-between">
                                    <Label className="text-xs font-semibold">
                                      📋 Send to Contact Lists
                                    </Label>
                                    <button
                                      type="button"
                                      onClick={() => setSettingsTab("contacts")}
                                      className="text-xs text-accent hover:underline cursor-pointer"
                                    >
                                      Manage lists →
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {(waLists as any[]).map((list: any) => {
                                      const isSelected =
                                        selectedListIds.includes(list.id);
                                      return (
                                        <button
                                          key={list.id}
                                          type="button"
                                          onClick={() => {
                                            const next = isSelected
                                              ? selectedListIds.filter(
                                                  id => id !== list.id
                                                )
                                              : [...selectedListIds, list.id];
                                            setSelectedListIds(next);
                                            if (next.length > 0)
                                              setBroadcastAudience("imported"); // use only list contacts
                                          }}
                                          className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-all ${isSelected ? "bg-[#25d366] text-white border-[#25d366]" : "border-border text-muted-foreground hover:border-[#25d366]/50"}`}
                                        >
                                          {isSelected ? "✓ " : ""}
                                          {list.name} ({list.contactCount ?? 0})
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {selectedListIds.length > 0 && (
                                    <p className="text-xs text-[#25d366] font-medium">
                                      ✓ {selectedListIds.length} list(s)
                                      selected — messages will go to all
                                      contacts in these lists
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>

                            {(() => {
                              const needsImport =
                                broadcastAudience === "imported" &&
                                importedPhones.length === 0 &&
                                selectedListIds.length === 0;
                              const needsSubject =
                                !composeTemplate && !broadcastSubject.trim();
                              const needsMessage =
                                !composeTemplate && !broadcastMessage.trim();
                              const needsHeaderImg = !!(
                                composeTemplate &&
                                composeTemplate.components?.find(
                                  (c: any) => c.type === "HEADER"
                                )?.format === "IMAGE" &&
                                !templateHeaderImg[composeTemplate.name]
                              );
                              const isDisabled =
                                sendBroadcast.isPending ||
                                needsSubject ||
                                needsMessage ||
                                broadcastChannels.length === 0 ||
                                needsImport ||
                                needsHeaderImg;
                              const totalListContacts = (waLists as any[])
                                .filter((l: any) =>
                                  selectedListIds.includes(l.id)
                                )
                                .reduce(
                                  (s: number, l: any) =>
                                    s + (l.contactCount ?? 0),
                                  0
                                );
                              const totalRecipCount =
                                importedPhones.length + totalListContacts;

                              // Show what's blocking the send
                              const blockReasons: string[] = [];
                              if (broadcastChannels.length === 0)
                                blockReasons.push(
                                  "Select at least one channel (Email or WhatsApp)"
                                );
                              if (needsSubject)
                                blockReasons.push(
                                  "Fill in the Subject / Title field"
                                );
                              if (needsMessage)
                                blockReasons.push("Write a message");
                              if (needsImport)
                                blockReasons.push(
                                  "Add phone numbers manually, import a list, or select a contact list"
                                );
                              if (needsHeaderImg)
                                blockReasons.push(
                                  "Upload a header image for the selected template"
                                );

                              return (
                                <>
                                  {/* Blocking reasons */}
                                  {blockReasons.length > 0 && (
                                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1">
                                      <p className="text-xs font-semibold text-amber-700">
                                        Complete these to send:
                                      </p>
                                      {blockReasons.map((r, i) => (
                                        <p
                                          key={i}
                                          className="text-xs text-amber-600"
                                        >
                                          • {r}
                                        </p>
                                      ))}
                                    </div>
                                  )}

                                  {/* Recipient count summary */}
                                  {totalRecipCount > 0 && !isDisabled && (
                                    <div className="bg-[#25d366]/10 border border-[#25d366]/20 rounded-xl px-4 py-2.5 flex items-center justify-between">
                                      <p className="text-sm font-semibold text-[#25d366]">
                                        {totalRecipCount > 10
                                          ? `📤 ${totalRecipCount.toLocaleString()} recipients — will send in background`
                                          : `📤 ${totalRecipCount} recipients`}
                                      </p>
                                      {totalRecipCount > 10 && (
                                        <p className="text-xs text-muted-foreground">
                                          Campaign tab shows progress
                                        </p>
                                      )}
                                    </div>
                                  )}

                                  <Button
                                    className={`w-full text-white font-bold py-3.5 text-sm transition-all ${isDisabled ? "bg-muted text-muted-foreground cursor-not-allowed" : "bg-accent hover:bg-accent/90 shadow-md"}`}
                                    disabled={isDisabled}
                                    onClick={() => {
                                      // Show confirmation modal instead of browser confirm
                                      setPendingSendPayload({
                                        subject: broadcastSubject.trim(),
                                        message: broadcastMessage.trim(),
                                        channels: broadcastChannels as any,
                                        audience: broadcastAudience,
                                        importedPhones:
                                          importedPhones.length > 0
                                            ? importedPhones
                                            : undefined,
                                        listIds:
                                          selectedListIds.length > 0
                                            ? selectedListIds
                                            : undefined,
                                        mediaUrl: mediaFile?.url || undefined,
                                        mediaType:
                                          (mediaFile?.type as any) || undefined,
                                        buttons:
                                          composeButtons.filter(b =>
                                            b.text.trim()
                                          ).length > 0
                                            ? (composeButtons.filter(b =>
                                                b.text.trim()
                                              ) as any)
                                            : undefined,
                                        templateName:
                                          composeTemplate?.name || undefined,
                                        templateLanguage:
                                          composeTemplate?.language ||
                                          undefined,
                                        templateBodyVar:
                                          templateBodyVar || undefined,
                                        templateHeaderImageUrl: composeTemplate
                                          ? templateHeaderImg[
                                              composeTemplate.name
                                            ] || undefined
                                          : undefined,
                                      });
                                      setShowSendConfirm(true);
                                    }}
                                  >
                                    <Send className="w-4 h-4 mr-2" />
                                    {sendBroadcast.isPending
                                      ? "Sending… (do not close this page)"
                                      : isDisabled
                                        ? "Complete fields above to send"
                                        : `Send Broadcast${totalRecipCount > 0 ? ` (${totalRecipCount.toLocaleString()})` : ""}`}
                                  </Button>
                                </>
                              );
                            })()}
                          </div>
                          {/* end LEFT composer */}

                          {/* RIGHT — Template picker + Live Preview */}
                          <div className="space-y-4">
                            {/* Template picker */}
                            {waTemplates?.ok &&
                              (waTemplates.templates?.length ?? 0) > 0 &&
                              broadcastChannels.includes("whatsapp") && (
                                <div className="rounded-2xl border border-border overflow-hidden">
                                  <div className="bg-gradient-to-r from-[#0f1117] to-[#1a1f2e] px-4 py-3 flex items-center justify-between">
                                    <p className="text-white/80 text-xs font-semibold uppercase tracking-widest">
                                      Use a Template
                                    </p>
                                    {composeTemplate && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setComposeTemplate(null);
                                          setBroadcastSubject("");
                                          setBroadcastMessage("");
                                          setComposeButtons([]);
                                          setMediaFile(null);
                                        }}
                                        className="text-white/40 hover:text-white text-xs cursor-pointer"
                                      >
                                        ✕ Clear template
                                      </button>
                                    )}
                                  </div>
                                  <div className="p-3 flex gap-2 overflow-x-auto">
                                    {waTemplates!.templates!.map((tpl: any) => {
                                      const hdr = tpl.components?.find(
                                        (c: any) => c.type === "HEADER"
                                      );
                                      const imgSrc = proxyImg(
                                        hdr?.example?.header_handle?.[0]
                                      );
                                      const isChosen =
                                        composeTemplate?.name === tpl.name;
                                      return (
                                        <button
                                          key={tpl.name}
                                          type="button"
                                          onClick={() => {
                                            if (isChosen) {
                                              setComposeTemplate(null);
                                              return;
                                            }
                                            setComposeTemplate(tpl);
                                            // Auto-fill compose fields from template
                                            const body = tpl.components?.find(
                                              (c: any) => c.type === "BODY"
                                            );
                                            const hdr = tpl.components?.find(
                                              (c: any) => c.type === "HEADER"
                                            );
                                            const btns = tpl.components?.find(
                                              (c: any) => c.type === "BUTTONS"
                                            );
                                            // For IMAGE header, subject should be empty (image speaks for itself)
                                            // For TEXT header, use the header text
                                            // Never use the template name as the message subject
                                            const headerText =
                                              hdr?.format === "TEXT"
                                                ? (hdr.text ?? "")
                                                : "";
                                            setBroadcastSubject(headerText);
                                            if (body?.text)
                                              setBroadcastMessage(body.text);
                                            if (btns?.buttons?.length) {
                                              setComposeButtons(
                                                btns.buttons.map((b: any) => ({
                                                  type:
                                                    b.type === "URL"
                                                      ? "url"
                                                      : b.type ===
                                                          "PHONE_NUMBER"
                                                        ? "phone"
                                                        : "quick_reply",
                                                  text: b.text || "",
                                                  url: b.url,
                                                  phone: b.phone_number,
                                                }))
                                              );
                                            }
                                            // Don't auto-set mediaFile — template image is part of the approved template on Meta's side.
                                            // Only pass an image URL if admin explicitly uploads a custom override.
                                            setMediaFile(null);
                                          }}
                                          className={`shrink-0 w-32 rounded-xl border-2 overflow-hidden text-left transition-all cursor-pointer ${isChosen ? "border-accent shadow-md" : "border-border hover:border-accent/40"}`}
                                        >
                                          {imgSrc ? (
                                            <img
                                              src={imgSrc}
                                              alt=""
                                              className="w-full h-20 object-cover"
                                            />
                                          ) : (
                                            <div className="w-full h-20 bg-muted flex items-center justify-center text-2xl">
                                              📋
                                            </div>
                                          )}
                                          <div className="p-2">
                                            <p className="text-xs font-bold truncate">
                                              {tpl.name}
                                            </p>
                                            <p className="text-xs text-green-600 font-semibold">
                                              ✓ Approved
                                            </p>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                            {/* Preview card — phone mockup when template selected, else email preview */}
                            <div className="rounded-2xl overflow-hidden border border-border shadow-sm">
                              <div className="bg-gradient-to-r from-[#0f1117] to-[#1a1f2e] px-4 py-3 flex items-center justify-between">
                                <p className="text-white/80 text-xs font-semibold uppercase tracking-widest">
                                  {composeTemplate
                                    ? "WhatsApp Preview"
                                    : "Live Preview"}
                                </p>
                                <p className="text-white/30 text-xs">
                                  Sample: Jane Mwangi
                                </p>
                              </div>
                              <div className="bg-[#f0f2f5] p-4 min-h-[200px]">
                                {composeTemplate ? (
                                  (() => {
                                    const hdr =
                                      composeTemplate.components?.find(
                                        (c: any) => c.type === "HEADER"
                                      );
                                    const body =
                                      composeTemplate.components?.find(
                                        (c: any) => c.type === "BODY"
                                      );
                                    const footer =
                                      composeTemplate.components?.find(
                                        (c: any) => c.type === "FOOTER"
                                      );
                                    const btns =
                                      composeTemplate.components?.find(
                                        (c: any) => c.type === "BUTTONS"
                                      );
                                    const imgSrc = proxyImg(
                                      hdr?.example?.header_handle?.[0]
                                    );
                                    return (
                                      <div className="bg-[#0a1929] rounded-2xl p-3 max-w-sm mx-auto">
                                        <div className="flex items-center gap-2 px-1 py-1 mb-2">
                                          <div className="w-8 h-8 rounded-full bg-[#25d366] flex items-center justify-center text-white text-xs font-bold">
                                            A
                                          </div>
                                          <div>
                                            <p className="text-white text-xs font-semibold">
                                              Affix
                                            </p>
                                            <p className="text-gray-400 text-[10px]">
                                              online
                                            </p>
                                          </div>
                                        </div>
                                        <div className="bg-[#202c33] rounded-lg overflow-hidden shadow-md">
                                          {hdr?.format === "IMAGE" &&
                                            (imgSrc ? (
                                              <img
                                                src={imgSrc}
                                                alt=""
                                                className="w-full max-h-40 object-cover"
                                                onError={e => {
                                                  (
                                                    e.target as HTMLImageElement
                                                  ).style.display = "none";
                                                }}
                                              />
                                            ) : (
                                              <div className="w-full h-32 bg-[#2a3942] flex items-center justify-center text-gray-500 text-sm">
                                                📷 Image header
                                              </div>
                                            ))}
                                          <div className="p-3">
                                            <p className="text-[#e9edef] text-xs leading-relaxed whitespace-pre-wrap">
                                              {body?.text}
                                            </p>
                                            {footer && (
                                              <p className="text-[#8696a0] text-[10px] mt-1.5">
                                                {footer.text}
                                              </p>
                                            )}
                                            <p className="text-[#8696a0] text-[10px] text-right mt-1">
                                              12:34 ✓✓
                                            </p>
                                          </div>
                                          {btns?.buttons?.length > 0 && (
                                            <div className="border-t border-[#2a3942] divide-y divide-[#2a3942]">
                                              {btns.buttons.map(
                                                (b: any, i: number) => (
                                                  <div
                                                    key={i}
                                                    className="text-center text-[#00a3ff] text-xs font-medium py-2"
                                                  >
                                                    {b.type === "URL"
                                                      ? "🔗 "
                                                      : "↩ "}
                                                    {b.text}
                                                  </div>
                                                )
                                              )}
                                            </div>
                                          )}
                                        </div>
                                        <p className="text-[#8696a0] text-[10px] text-center mt-2">
                                          Tap Send Broadcast to send this
                                          template
                                        </p>
                                      </div>
                                    );
                                  })()
                                ) : broadcastSubject ||
                                  broadcastMessage ||
                                  mediaFile ? (
                                  <div className="bg-[#0a1929] rounded-2xl p-3 max-w-sm mx-auto">
                                    <div className="flex items-center gap-2 px-1 py-1 mb-2">
                                      <div className="w-8 h-8 rounded-full bg-[#25d366] flex items-center justify-center text-white text-xs font-bold">
                                        A
                                      </div>
                                      <div>
                                        <p className="text-white text-xs font-semibold">
                                          Affix
                                        </p>
                                        <p className="text-gray-400 text-[10px]">
                                          online
                                        </p>
                                      </div>
                                    </div>
                                    <div className="bg-[#202c33] rounded-lg overflow-hidden shadow-md">
                                      {/* Media preview */}
                                      {mediaFile && (
                                        <div className="bg-[#2a3942] p-3 text-center text-[#8696a0] text-xs">
                                          {mediaFile.type === "image"
                                            ? "🖼"
                                            : mediaFile.type === "video"
                                              ? "🎥"
                                              : mediaFile.type === "audio"
                                                ? "🎵"
                                                : "📄"}{" "}
                                          {mediaFile.name}
                                          {uploadFile.isPending &&
                                            " — uploading…"}
                                        </div>
                                      )}
                                      <div className="p-3">
                                        {/* Don't show subject as text when using image-header template */}
                                        {broadcastSubject &&
                                          !composeTemplate && (
                                            <p className="text-white text-xs font-bold mb-1">
                                              {previewPersonalise(
                                                broadcastSubject
                                              )}
                                            </p>
                                          )}
                                        <p className="text-[#e9edef] text-xs leading-relaxed whitespace-pre-wrap">
                                          {previewPersonalise(
                                            broadcastMessage
                                          ) || (
                                            <span className="text-[#8696a0] italic">
                                              Message…
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-[#8696a0] text-[10px] text-right mt-1">
                                          12:34 ✓✓
                                        </p>
                                      </div>
                                      {/* Button preview */}
                                      {composeButtons.filter(b => b.text.trim())
                                        .length > 0 && (
                                        <div className="border-t border-[#2a3942] divide-y divide-[#2a3942]">
                                          {composeButtons
                                            .filter(b => b.text.trim())
                                            .map((btn, i) => (
                                              <div
                                                key={i}
                                                className="text-center text-[#00a3ff] text-xs font-medium py-2"
                                              >
                                                {btn.type === "url"
                                                  ? "🔗 "
                                                  : btn.type === "phone"
                                                    ? "📞 "
                                                    : btn.type === "copy_code"
                                                      ? "📋 "
                                                      : "↩ "}
                                                {btn.text}
                                              </div>
                                            ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-center text-muted-foreground py-8">
                                    <p className="text-3xl mb-2">👁</p>
                                    <p className="text-xs">
                                      Start typing to see a WhatsApp preview
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Variables card */}
                            <div className="rounded-2xl border border-border overflow-hidden">
                              <div className="bg-muted/50 px-4 py-3 border-b border-border">
                                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                                  Personalisation Variables
                                </p>
                              </div>
                              <div className="p-4 grid grid-cols-2 gap-2">
                                {[
                                  ["{name}", "Full name"],
                                  ["{first_name}", "First name"],
                                  ["{email}", "Email"],
                                  ["{phone}", "Phone number"],
                                ].map(([v, desc]) => (
                                  <button
                                    key={v}
                                    type="button"
                                    onClick={() => insertVariable(v)}
                                    className="text-left px-3 py-2 rounded-xl border border-border hover:border-accent hover:bg-accent/5 transition-all group cursor-pointer"
                                  >
                                    <code className="text-accent text-xs font-mono font-bold block">
                                      {v}
                                    </code>
                                    <span className="text-muted-foreground text-xs group-hover:text-foreground">
                                      {desc}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Results */}
                            {broadcastResult && (
                              <div
                                className={`rounded-2xl border overflow-hidden ${(broadcastResult as any).isBackground ? "border-blue-200 bg-blue-50/50" : broadcastResult.results.whatsapp?.failed > 0 && broadcastResult.results.whatsapp?.sent === 0 ? "border-red-200 bg-red-50/50" : "border-[#25d366]/30 bg-[#25d366]/5"}`}
                              >
                                <div
                                  className={`px-4 py-3 flex items-center justify-between ${(broadcastResult as any).isBackground ? "bg-blue-500" : broadcastResult.results.whatsapp?.failed > 0 && broadcastResult.results.whatsapp?.sent === 0 ? "bg-red-500" : "bg-[#25d366]"}`}
                                >
                                  <p className="text-white font-bold text-sm">
                                    {(broadcastResult as any).isBackground
                                      ? `📤 Sending ${broadcastResult.totalRecipients} messages in background…`
                                      : broadcastResult.results.whatsapp?.sent >
                                          0
                                        ? `✓ Broadcast sent — ${broadcastResult.totalRecipients} recipients`
                                        : `✗ Broadcast failed — ${broadcastResult.totalRecipients} attempted`}
                                  </p>
                                  {broadcastResult.campaignId && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSettingsTab("campaigns")
                                      }
                                      className="text-white/80 hover:text-white text-xs underline cursor-pointer"
                                    >
                                      View campaign →
                                    </button>
                                  )}
                                </div>
                                <div className="p-4 space-y-3">
                                  {/* Error details */}
                                  {broadcastResult.waErrors?.length > 0 && (
                                    <div className="bg-red-50 border border-red-200 rounded-xl p-3 space-y-1">
                                      <p className="text-xs font-bold text-red-700">
                                        Failure details:
                                      </p>
                                      {broadcastResult.waErrors.map(
                                        (e: string, i: number) => (
                                          <p
                                            key={i}
                                            className="text-xs text-red-600 font-mono"
                                          >
                                            {e}
                                          </p>
                                        )
                                      )}
                                      {broadcastResult.results.whatsapp
                                        ?.failed > 0 && (
                                        <div className="mt-2 text-xs text-red-700 bg-red-100 rounded-lg p-2 space-y-1">
                                          <p className="font-semibold">
                                            Common causes:
                                          </p>
                                          <p>
                                            • Number not registered on WhatsApp
                                          </p>
                                          <p>
                                            • Cannot message your own business
                                            number
                                          </p>
                                          <p>
                                            • Phone number format incorrect (use
                                            254712345678)
                                          </p>
                                          <p>
                                            • Access token expired — check API
                                            Settings
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 gap-2">
                                    {Object.entries(
                                      broadcastResult.results as Record<
                                        string,
                                        { sent: number; failed: number }
                                      >
                                    ).map(([ch, r]) =>
                                      r.sent + r.failed > 0 ? (
                                        <div
                                          key={ch}
                                          className="bg-white rounded-xl p-3"
                                        >
                                          <p className="font-bold text-sm mb-2">
                                            {ch === "whatsapp"
                                              ? "💬 WhatsApp"
                                              : ch === "email"
                                                ? "✉ Email"
                                                : ch === "sms"
                                                  ? "📱 SMS"
                                                  : "📘 Facebook"}
                                          </p>
                                          <div className="space-y-1 text-xs">
                                            <div className="flex justify-between">
                                              <span className="text-muted-foreground">
                                                Recipients
                                              </span>
                                              <span className="font-bold">
                                                {r.sent + r.failed}
                                              </span>
                                            </div>
                                            <div className="flex justify-between">
                                              <span className="text-muted-foreground">
                                                ✓ Sent
                                              </span>
                                              <span
                                                className={`font-bold ${r.sent > 0 ? "text-[#25d366]" : "text-muted-foreground"}`}
                                              >
                                                {r.sent}
                                              </span>
                                            </div>
                                            <div className="flex justify-between">
                                              <span className="text-muted-foreground">
                                                ✗ Failed
                                              </span>
                                              <span
                                                className={`font-bold ${r.failed > 0 ? "text-red-500" : "text-muted-foreground"}`}
                                              >
                                                {r.failed}
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                      ) : null
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => setSettingsTab("settings")}
                              className="w-full py-2.5 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:border-accent hover:text-accent transition-all cursor-pointer"
                            >
                              ⚙ Configure channels (SMS, Facebook) →
                            </button>
                          </div>
                        </div>
                      </>
                    ) /* end compose tab */
                  }
                </div>
              </div>
            )}

            {/* ── Send Confirmation Modal — shows exact preview before sending ── */}
            {showSendConfirm && pendingSendPayload && (
              <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
                  <div className="bg-red-600 px-6 py-4 flex items-center justify-between">
                    <div>
                      <p className="text-white font-bold text-lg">
                        ⚠️ Confirm Before Sending
                      </p>
                      <p className="text-white/80 text-xs">
                        Review carefully — messages cannot be recalled
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSendConfirm(false);
                        setPendingSendPayload(null);
                      }}
                      className="text-white/70 hover:text-white text-xl cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="p-6 space-y-4">
                    {/* Template or message preview */}
                    {pendingSendPayload.templateName ? (
                      <div>
                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-2">
                          Template to be sent:
                        </p>
                        <div className="bg-[#0a1929] rounded-xl p-4">
                          <div className="bg-[#202c33] rounded-lg overflow-hidden">
                            {pendingSendPayload.templateHeaderImageUrl && (
                              <img
                                src={pendingSendPayload.templateHeaderImageUrl}
                                alt=""
                                className="w-full max-h-32 object-cover"
                                onError={e => {
                                  (e.target as HTMLImageElement).style.display =
                                    "none";
                                }}
                              />
                            )}
                            {!pendingSendPayload.templateHeaderImageUrl && (
                              <div className="w-full h-20 bg-[#2a3942] flex items-center justify-center text-red-400 text-xs font-bold">
                                ⚠️ NO HEADER IMAGE — will fail
                              </div>
                            )}
                            <div className="p-3">
                              {(() => {
                                const tpl = waTemplates?.templates?.find(
                                  (t: any) =>
                                    t.name === pendingSendPayload.templateName
                                );
                                const body = tpl?.components?.find(
                                  (c: any) => c.type === "BODY"
                                );
                                const btns = tpl?.components?.find(
                                  (c: any) => c.type === "BUTTONS"
                                );
                                return (
                                  <>
                                    <p className="text-[#e9edef] text-xs leading-relaxed whitespace-pre-wrap">
                                      {body?.text ?? "(template body)"}
                                    </p>
                                    {btns?.buttons?.length > 0 && (
                                      <div className="border-t border-[#2a3942] mt-2 pt-2 space-y-1">
                                        {btns.buttons.map(
                                          (b: any, i: number) => (
                                            <p
                                              key={i}
                                              className="text-[#00a3ff] text-xs text-center"
                                            >
                                              🔗 {b.text}
                                            </p>
                                          )
                                        )}
                                      </div>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-2">
                          Message to be sent:
                        </p>
                        <div className="bg-muted/40 rounded-xl p-4 space-y-1">
                          <p className="font-bold text-sm">
                            {pendingSendPayload.subject}
                          </p>
                          <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                            {pendingSendPayload.message?.slice(0, 200)}
                            {pendingSendPayload.message?.length > 200
                              ? "…"
                              : ""}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Recipients */}
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                      <p className="text-sm font-bold text-amber-800">
                        📤 Will be sent to:
                      </p>
                      <p className="text-lg font-bold text-amber-900 mt-1">
                        {(pendingSendPayload.importedPhones?.length ?? 0) +
                          (waLists as any[])
                            .filter((l: any) =>
                              (pendingSendPayload.listIds ?? []).includes(l.id)
                            )
                            .reduce(
                              (s: number, l: any) => s + (l.contactCount ?? 0),
                              0
                            ) || "All Users"}{" "}
                        recipients
                      </p>
                      <p className="text-xs text-amber-700 mt-1">
                        via {(pendingSendPayload.channels ?? []).join(", ")}
                      </p>
                    </div>

                    {!pendingSendPayload.templateHeaderImageUrl &&
                      pendingSendPayload.templateName && (
                        <div className="bg-red-50 border border-red-300 rounded-xl p-3">
                          <p className="text-sm font-bold text-red-700">
                            ❌ Missing header image — this will FAIL
                          </p>
                          <p className="text-xs text-red-600">
                            Go back and upload a header image for this template
                          </p>
                        </div>
                      )}

                    <div className="flex gap-3 pt-2">
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => {
                          setShowSendConfirm(false);
                          setPendingSendPayload(null);
                        }}
                      >
                        ← Go Back & Review
                      </Button>
                      <Button
                        className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold"
                        disabled={
                          !!(
                            pendingSendPayload.templateName &&
                            !pendingSendPayload.templateHeaderImageUrl
                          ) || sendBroadcast.isPending
                        }
                        onClick={() => {
                          sendBroadcast.mutate(pendingSendPayload);
                          setShowSendConfirm(false);
                          setPendingSendPayload(null);
                        }}
                      >
                        {sendBroadcast.isPending
                          ? "Sending…"
                          : "✓ Confirm & Send"}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── CSV Column Mapping Dialog — global modal ── */}
            {csvDialog && (
              <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                  <div className="bg-[#0f1117] px-6 py-4 rounded-t-2xl flex items-center justify-between">
                    <div>
                      <p className="text-white font-bold">
                        Import CSV — Map Columns
                      </p>
                      <p className="text-white/50 text-xs">
                        Tell us which column is the name and which is the phone
                        number
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCsvDialog(null)}
                      className="text-white/50 hover:text-white cursor-pointer text-xl"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="p-6 space-y-5">
                    {/* List name */}
                    <div>
                      <Label className="text-sm font-semibold mb-1.5 block">
                        List Name *
                      </Label>
                      <Input
                        placeholder="e.g. Nairobi Leads May 2026"
                        value={csvListName}
                        onChange={e => setCsvListName(e.target.value)}
                        className="text-sm"
                        autoFocus
                      />
                    </div>

                    {/* Column mapping */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm font-semibold mb-1.5 block">
                          Name Column
                        </Label>
                        <select
                          value={csvNameCol}
                          onChange={e => setCsvNameCol(Number(e.target.value))}
                          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                        >
                          <option value={-1}>— No name column —</option>
                          {csvDialog.headers.map((h, i) => (
                            <option key={i} value={i}>
                              {h || `Column ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <Label className="text-sm font-semibold mb-1.5 block">
                          Phone Column *
                        </Label>
                        <select
                          value={csvPhoneCol}
                          onChange={e => setCsvPhoneCol(Number(e.target.value))}
                          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                        >
                          {csvDialog.headers.map((h, i) => (
                            <option key={i} value={i}>
                              {h || `Column ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Add to existing list option */}
                    <div>
                      <Label className="text-sm font-semibold mb-1.5 block">
                        Save to
                      </Label>
                      <div className="flex gap-2">
                        <label
                          className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-all ${!csvTargetListId ? "border-[#25d366] bg-[#25d366]/5" : "border-border"}`}
                        >
                          <input
                            type="radio"
                            checked={!csvTargetListId}
                            onChange={() => setCsvTargetListId(null)}
                          />
                          <span className="text-sm">New list</span>
                        </label>
                        {(waLists as any[]).length > 0 && (
                          <label
                            className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-all ${!!csvTargetListId ? "border-[#25d366] bg-[#25d366]/5" : "border-border"}`}
                          >
                            <input
                              type="radio"
                              checked={!!csvTargetListId}
                              onChange={() =>
                                setCsvTargetListId((waLists as any[])[0]?.id)
                              }
                            />
                            <span className="text-sm">Existing list</span>
                          </label>
                        )}
                      </div>
                      {csvTargetListId ? (
                        <select
                          value={csvTargetListId}
                          onChange={e =>
                            setCsvTargetListId(Number(e.target.value))
                          }
                          className="w-full mt-2 rounded-lg border border-input bg-background px-3 py-2 text-sm"
                        >
                          {(waLists as any[]).map((l: any) => (
                            <option key={l.id} value={l.id}>
                              {l.name} ({l.contactCount ?? 0} contacts)
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          className="mt-2 text-sm"
                          placeholder="List name e.g. Nairobi Leads May 2026"
                          value={csvListName}
                          onChange={e => setCsvListName(e.target.value)}
                          autoFocus
                        />
                      )}
                    </div>

                    {/* Preview table */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                          Preview (first 7 of {csvDialog.allRows.length} rows)
                        </p>
                        <span className="text-xs font-bold text-[#25d366]">
                          Total: {csvDialog.allRows.length} contacts
                        </span>
                      </div>
                      <div className="rounded-xl border overflow-hidden overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="bg-muted/50">
                            <tr>
                              {csvDialog.headers.map((h, i) => (
                                <th
                                  key={i}
                                  className={`px-3 py-2 text-left font-semibold whitespace-nowrap ${i === csvNameCol ? "text-blue-600 bg-blue-50" : i === csvPhoneCol ? "text-green-600 bg-green-50" : ""}`}
                                >
                                  {h || `Col ${i + 1}`}
                                  {i === csvNameCol
                                    ? " ← Name"
                                    : i === csvPhoneCol
                                      ? " ← Phone"
                                      : ""}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {csvDialog.rows.map((row, ri) => (
                              <tr key={ri} className="hover:bg-muted/20">
                                {csvDialog.headers.map((_, ci) => (
                                  <td
                                    key={ci}
                                    className={`px-3 py-1.5 ${ci === csvNameCol ? "text-blue-700 font-medium" : ci === csvPhoneCol ? "text-green-700 font-bold font-mono" : "text-muted-foreground"}`}
                                  >
                                    {row[ci] || (
                                      <span className="italic opacity-40">
                                        —
                                      </span>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <Button
                        className="flex-1 bg-[#25d366] hover:bg-[#1ea855] text-white font-semibold"
                        disabled={
                          (!csvListName.trim() && !csvTargetListId) ||
                          importToList.isPending
                        }
                        onClick={() => {
                          const contacts = csvDialog.allRows
                            .map(row => ({
                              phone:
                                normalisePhone(
                                  (row[csvPhoneCol] ?? "").replace(
                                    /[^\d+]/g,
                                    ""
                                  ),
                                  undefined
                                ) ?? "",
                              name:
                                csvNameCol >= 0
                                  ? row[csvNameCol] || undefined
                                  : undefined,
                            }))
                            .filter(c => c.phone.length >= 9);
                          if (contacts.length === 0) {
                            toast.error(
                              "No valid phone numbers found. Check the Phone column selection."
                            );
                            return;
                          }
                          importToList.mutate({
                            ...(csvTargetListId
                              ? { listId: csvTargetListId }
                              : { listName: csvListName.trim() }),
                            contacts,
                          });
                        }}
                      >
                        {importToList.isPending
                          ? `Importing ${csvDialog.allRows.length} contacts…`
                          : `Import all ${csvDialog.allRows.length} contacts ${csvTargetListId ? "into selected list" : `into "${csvListName || "…"}"`}`}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setCsvDialog(null);
                          setCsvTargetListId(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "inbox" &&
              (() => {
                const conversations = inboxConversations;
                const activeConv = inboxActiveConv;
                const totalUnread = conversations.reduce(
                  (s, c) => s + c.unread,
                  0
                );
                const convImages =
                  activeConv?.msgs
                    .filter((m: any) => m.messageType === "image" && m.mediaId)
                    .map((m: any) => m.mediaId as string) ?? [];
                const fwdText = Array.from(selectedMsgs)
                  .map(
                    id =>
                      activeConv?.msgs.find((m: any) => m.id === id)?.message
                  )
                  .filter(Boolean)
                  .join("\n");

                return (
                  <div className="flex h-[calc(100vh-4rem)] -m-4 lg:-m-8 overflow-hidden border-t border-border bg-background">
                    <Dialog
                      open={showRecallInfo}
                      onOpenChange={setShowRecallInfo}
                    >
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>
                            Delete for everyone is unavailable
                          </DialogTitle>
                          <DialogDescription>
                            The connected WhatsApp, Messenger and SMS services
                            do not let Affix recall delivered customer copies.
                            No messages have been deleted. “Delete for me” only
                            hides a message in your own Affix inbox.
                          </DialogDescription>
                        </DialogHeader>
                        <Button onClick={() => setShowRecallInfo(false)}>
                          Understood
                        </Button>
                      </DialogContent>
                    </Dialog>
                    {/* Lightbox */}
                    {lightboxOpen && convImages.length > 0 && (
                      <ImageLightbox
                        images={convImages}
                        index={lightboxIdx}
                        onClose={() => setLightboxOpen(false)}
                        onChange={setLightboxIdx}
                      />
                    )}

                    {/* Message action dropdown (fixed — not clipped by scroll container) */}
                    {openMsgMenu !== null &&
                      msgMenuPos &&
                      (() => {
                        const msg = activeConv?.msgs.find(
                          (m: any) => m.id === openMsgMenu
                        );
                        const x = Math.min(
                          msgMenuPos.x,
                          window.innerWidth - 160
                        );
                        const y = Math.min(
                          msgMenuPos.y + 4,
                          window.innerHeight - 190
                        );
                        return (
                          <div
                            ref={msgMenuRef}
                            role="menu"
                            aria-label="Message actions"
                            onKeyDown={event => {
                              if (
                                ![
                                  "ArrowDown",
                                  "ArrowUp",
                                  "Home",
                                  "End",
                                ].includes(event.key)
                              )
                                return;
                              event.preventDefault();
                              const items = Array.from(
                                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                                  "button:not(:disabled)"
                                )
                              );
                              const index = items.indexOf(
                                document.activeElement as HTMLButtonElement
                              );
                              const next =
                                event.key === "Home"
                                  ? 0
                                  : event.key === "End"
                                    ? items.length - 1
                                    : (index +
                                        (event.key === "ArrowDown" ? 1 : -1) +
                                        items.length) %
                                      items.length;
                              items[next]?.focus();
                            }}
                            style={{
                              position: "fixed",
                              top: Math.max(8, y),
                              left: Math.max(8, x),
                              zIndex: 40,
                            }}
                            className="bg-white shadow-2xl rounded-xl py-1 min-w-[140px] border border-gray-100"
                            onClick={e => e.stopPropagation()}
                          >
                            <button
                              role="menuitem"
                              type="button"
                              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                              onClick={() => {
                                setSelectionMode(true);
                                setSelectedMsgs(new Set([openMsgMenu]));
                                setOpenMsgMenu(null);
                              }}
                            >
                              <span>☑</span> Select
                            </button>
                            <button
                              role="menuitem"
                              type="button"
                              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                              onClick={() => {
                                setSelectionMode(true);
                                setSelectedMsgs(new Set([openMsgMenu]));
                                setShowForwardModal(true);
                                setOpenMsgMenu(null);
                              }}
                            >
                              <span>↗</span> Forward
                            </button>
                            <button
                              role="menuitem"
                              type="button"
                              disabled={!msg?.message?.trim()}
                              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    msg.message
                                  );
                                  toast.success("Copied");
                                } catch {
                                  toast.error(
                                    "Could not copy. Allow clipboard access and try again."
                                  );
                                }
                                setOpenMsgMenu(null);
                              }}
                            >
                              <span>⎘</span> Copy
                            </button>
                            <button
                              role="menuitem"
                              type="button"
                              disabled={deleteForMe.isPending}
                              title="Delete from your Affix inbox"
                              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-gray-50 disabled:opacity-50"
                              onClick={() =>
                                deleteForMe.mutate({ ids: [openMsgMenu] })
                              }
                            >
                              <Trash2 className="w-4 h-4" /> Delete
                            </button>
                          </div>
                        );
                      })()}

                    {/* Forward modal */}
                    {showForwardModal && (
                      <ForwardModal
                        text={fwdText}
                        contacts={forwardContacts}
                        sending={forwardMsgs.isPending}
                        onClose={() => setShowForwardModal(false)}
                        onSend={phones =>
                          forwardMsgs.mutate({
                            ids: Array.from(selectedMsgs),
                            phones,
                          })
                        }
                      />
                    )}

                    {/* Conversation list */}
                    <div
                      className={`flex flex-col border-r border-border ${selectedConversation ? "hidden md:flex" : "flex"} w-full md:w-80 shrink-0`}
                    >
                      {/* Header */}
                      <div className="border-b border-border bg-muted/30 space-y-2 p-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <h2 className="font-bold text-base">Messages</h2>
                            {totalUnread > 0 && (
                              <span className="bg-[#25d366] text-white text-xs font-bold px-2 py-0.5 rounded-full">
                                {totalUnread}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1">
                            {(
                              ["all", "whatsapp", "facebook", "sms"] as const
                            ).map(f => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setInboxFilter(f)}
                                className={`px-2 py-1 rounded-lg text-xs font-medium cursor-pointer transition-all ${inboxFilter === f ? "bg-[#25d366] text-white" : "text-muted-foreground hover:bg-muted"}`}
                              >
                                {f === "all"
                                  ? "All"
                                  : f === "whatsapp"
                                    ? "WA"
                                    : f === "facebook"
                                      ? "FB"
                                      : "SMS"}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => refetchInbox()}
                              className="px-2 py-1 rounded-lg text-xs text-muted-foreground hover:bg-muted cursor-pointer"
                            >
                              ↻
                            </button>
                          </div>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            placeholder="Search by name or number…"
                            value={inboxSearch}
                            onChange={e => setInboxSearch(e.target.value)}
                            className="w-full rounded-xl border border-input bg-white px-3 py-2 pl-8 text-sm focus:outline-none focus:ring-1 focus:ring-[#25d366]"
                          />
                          <span className="absolute left-2.5 top-2.5 text-muted-foreground text-xs">
                            🔍
                          </span>
                          {inboxSearch && (
                            <button
                              type="button"
                              onClick={() => setInboxSearch("")}
                              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer text-xs"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto">
                        {(() => {
                          const filtered = conversations.filter(
                            c =>
                              (inboxFilter === "all" ||
                                c.channel === inboxFilter) &&
                              (!inboxSearch ||
                                c.name
                                  .toLowerCase()
                                  .includes(inboxSearch.toLowerCase()) ||
                                c.senderId.includes(
                                  inboxSearch.replace(/\D/g, "")
                                ))
                          );
                          if (!filtered.length)
                            return (
                              <div className="p-8 text-center text-muted-foreground">
                                <p className="text-3xl mb-2">💬</p>
                                <p className="text-sm">No conversations yet</p>
                                <p className="text-xs mt-1">
                                  Messages from WhatsApp, Facebook, and SMS will
                                  appear here
                                </p>
                              </div>
                            );
                          return filtered.map(conv => (
                            <button
                              key={conv.senderId}
                              type="button"
                              onClick={() => {
                                setSelectedConversation(conv.senderId);
                                setSelectionMode(false);
                                setSelectedMsgs(new Set());
                                scrolledConvRef.current = null;
                                const firstUnread = conv.msgs.find(
                                  (m: any) =>
                                    m.direction === "in" &&
                                    m.status === "unread"
                                );
                                setFirstUnreadId(firstUnread?.id ?? null);
                                if (conv.unread > 0)
                                  markAllRead.mutate({
                                    senderId: conv.senderId,
                                  });
                              }}
                              className={`w-full flex items-center gap-3 px-4 py-3 border-b border-border hover:bg-muted/40 transition-colors text-left cursor-pointer ${selectedConversation === conv.senderId ? "bg-[#25d366]/10 border-l-4 border-l-[#25d366]" : ""}`}
                            >
                              <div
                                className={`w-12 h-12 rounded-full shrink-0 flex items-center justify-center text-white font-bold text-lg ${inboxAvatarColor(conv.name || conv.senderId)}`}
                              >
                                {conv.name?.[0]?.toUpperCase() || "?"}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between mb-0.5">
                                  <p
                                    className={`font-semibold text-sm truncate ${conv.unread > 0 ? "text-foreground" : ""}`}
                                  >
                                    {conv.name}
                                  </p>
                                  <p className="text-xs text-muted-foreground shrink-0 ml-2">
                                    {new Date(
                                      conv.last.createdAt
                                    ).toLocaleTimeString("en-KE", {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between">
                                  <p
                                    className={`text-xs truncate ${conv.unread > 0 ? "text-foreground font-medium" : "text-muted-foreground"}`}
                                  >
                                    {conv.last.direction === "out"
                                      ? "You: "
                                      : ""}
                                    {conv.last.message?.slice(0, 40)}
                                  </p>
                                  {conv.unread > 0 && (
                                    <span className="bg-[#25d366] text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center shrink-0 ml-1">
                                      {conv.unread}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          ));
                        })()}
                      </div>
                    </div>

                    {/* Chat panel */}
                    {activeConv ? (
                      <div className="flex flex-col flex-1 min-w-0">
                        {/* Header */}
                        <div className="px-4 py-3 border-b border-border bg-muted/30 flex items-center gap-3">
                          <button
                            type="button"
                            className="md:hidden text-muted-foreground hover:text-foreground cursor-pointer"
                            onClick={() => {
                              setSelectedConversation(null);
                              setSelectionMode(false);
                              setSelectedMsgs(new Set());
                            }}
                          >
                            ←
                          </button>
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${inboxAvatarColor(activeConv.name || activeConv.senderId)}`}
                          >
                            {activeConv.name?.[0]?.toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm truncate">
                              {activeConv.name}
                            </p>
                            <p className="text-xs text-muted-foreground font-mono">
                              +{activeConv.senderId} · {activeConv.channel}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            {(["audio", "video"] as const).map(kind => (
                              <Button
                                key={kind}
                                variant="ghost"
                                size="icon"
                                aria-label={`Start ${kind} call`}
                                title={`Start ${kind} call`}
                                disabled={activeConv.channel !== "whatsapp"}
                                onClick={() =>
                                  setWaCallTarget({
                                    id: crypto.randomUUID(),
                                    phone: activeConv.senderId,
                                    name: activeConv.name,
                                    kind,
                                  })
                                }
                              >
                                {kind === "audio" ? (
                                  <Phone className="w-5 h-5" />
                                ) : (
                                  <Video className="w-5 h-5" />
                                )}
                              </Button>
                            ))}
                          </div>
                          <span
                            className={`text-xs px-2 py-1 rounded-full font-bold shrink-0 ${activeConv.channel === "whatsapp" ? "bg-[#25d366]/20 text-[#25d366]" : "bg-blue-100 text-blue-700"}`}
                          >
                            {activeConv.channel === "whatsapp"
                              ? "💬 WA"
                              : activeConv.channel === "facebook"
                                ? "📘 FB"
                                : "📱 SMS"}
                          </span>
                        </div>

                        {/* Selection toolbar */}
                        {selectionMode && (
                          <div className="flex flex-wrap items-center gap-3 px-4 py-2 bg-[#075e54] text-white shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectionMode(false);
                                setSelectedMsgs(new Set());
                              }}
                              className="text-white/70 hover:text-white cursor-pointer text-lg leading-none"
                            >
                              ✕
                            </button>
                            <span className="font-semibold text-sm flex-1">
                              {selectedMsgs.size} selected
                            </span>
                            <button
                              type="button"
                              disabled={
                                selectedMsgs.size === 0 || deleteForMe.isPending
                              }
                              onClick={() =>
                                deleteForMe.mutate({
                                  ids: Array.from(selectedMsgs),
                                })
                              }
                              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-sm disabled:opacity-40"
                            >
                              Delete for me
                            </button>
                            <button
                              type="button"
                              disabled={selectedMsgs.size === 0}
                              onClick={() => setShowRecallInfo(true)}
                              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-sm disabled:opacity-40"
                            >
                              Delete for everyone…
                            </button>
                            <button
                              type="button"
                              disabled={selectedMsgs.size === 0}
                              onClick={() => setShowForwardModal(true)}
                              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-semibold disabled:opacity-40 cursor-pointer transition-colors"
                            >
                              ↗ Forward
                            </button>
                          </div>
                        )}

                        {/* Messages area */}
                        <div className="flex-1 relative overflow-hidden">
                          {/* Scroll to top / bottom */}
                          <div className="absolute right-3 bottom-3 flex flex-col gap-2 z-10">
                            <button
                              type="button"
                              title="Scroll to top"
                              onClick={() =>
                                chatScrollRef.current &&
                                (chatScrollRef.current.scrollTop = 0)
                              }
                              className="w-8 h-8 rounded-full bg-white/90 shadow-md flex items-center justify-center text-gray-600 hover:bg-white cursor-pointer text-sm border border-gray-200/80 transition-colors"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              title="Scroll to bottom"
                              onClick={() =>
                                chatScrollRef.current &&
                                (chatScrollRef.current.scrollTop =
                                  chatScrollRef.current.scrollHeight)
                              }
                              className="w-8 h-8 rounded-full bg-white/90 shadow-md flex items-center justify-center text-gray-600 hover:bg-white cursor-pointer text-sm border border-gray-200/80 transition-colors"
                            >
                              ↓
                            </button>
                          </div>

                          <div
                            ref={chatScrollRef}
                            className="h-full overflow-y-auto p-4 space-y-1"
                            onScroll={() => {
                              cancelTouchMenu();
                              if (openMsgMenu !== null) setOpenMsgMenu(null);
                            }}
                            style={{
                              background:
                                "url(\"data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='%23e5ddd5' fill-opacity='0.4'%3E%3Cpath d='M20 20.5V18H0v5h5v5H0v5h20v-5h15v5H40V20h-5v-2h5V5H25V0H20v5h5v10h-5v5.5z'/%3E%3C/g%3E%3C/svg%3E\")",
                              backgroundColor: "#efeae2",
                            }}
                          >
                            {(() => {
                              let lastDateLabel = "";
                              const today = new Date();
                              const yesterday = new Date(today);
                              yesterday.setDate(today.getDate() - 1);
                              const isSameDay = (a: Date, b: Date) =>
                                a.getFullYear() === b.getFullYear() &&
                                a.getMonth() === b.getMonth() &&
                                a.getDate() === b.getDate();
                              return activeConv.msgs.map((msg: any) => {
                                const d = new Date(msg.createdAt);
                                const dateLabel = isSameDay(d, today)
                                  ? "Today"
                                  : isSameDay(d, yesterday)
                                    ? "Yesterday"
                                    : d.toLocaleDateString("en-KE", {
                                        weekday: "long",
                                        day: "numeric",
                                        month: "short",
                                      });
                                const showDateSep = dateLabel !== lastDateLabel;
                                if (showDateSep) lastDateLabel = dateLabel;
                                const ds = msg.deliveryStatus;
                                const ticks =
                                  msg.direction === "out" ? (
                                    ds === "failed" ? (
                                      <span className="inline-flex flex-col items-end gap-0.5 text-[11px] text-red-600 leading-tight">
                                        <span>! Failed</span>
                                        {msg.deliveryError && (
                                          <span className="max-w-[260px] text-right text-[10px] text-red-700/80 break-words">
                                            {msg.deliveryError.replace(
                                              /https?:\/\/\S+/g,
                                              "Open Meta Billing to resolve the account issue."
                                            )}
                                          </span>
                                        )}
                                      </span>
                                    ) : ds === "read" ? (
                                      <span className="text-[11px] text-blue-500 leading-none select-none">
                                        ✓✓
                                      </span>
                                    ) : ds === "delivered" ? (
                                      <span className="text-[11px] text-gray-400 leading-none select-none">
                                        ✓✓
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-gray-400 leading-none select-none">
                                        ✓
                                      </span>
                                    )
                                  ) : null;
                                const callPath = msg.message?.match(
                                  /\/call\/[a-f0-9]{48}#[a-f0-9]{64}/
                                )?.[0];
                                const isImage =
                                  msg.messageType === "image" && msg.mediaId;
                                let templateButtons: Array<{
                                  text: string;
                                  url: string;
                                }> = [];
                                if (
                                  msg.messageType === "template" &&
                                  msg.rawPayload
                                ) {
                                  try {
                                    const payload = JSON.parse(msg.rawPayload);
                                    if (Array.isArray(payload?.buttons))
                                      templateButtons = payload.buttons.filter(
                                        (button: any) =>
                                          button?.text && button?.url
                                      );
                                  } catch {}
                                }
                                const isSelected = selectedMsgs.has(msg.id);
                                return (
                                  <div
                                    key={msg.id}
                                    data-msgid={String(msg.id)}
                                    data-firstunread={
                                      msg.id === firstUnreadId
                                        ? "true"
                                        : undefined
                                    }
                                    className="group"
                                  >
                                    {showDateSep && (
                                      <div className="flex justify-center my-3">
                                        <span className="text-[11px] bg-white/80 text-gray-500 px-3 py-1 rounded-full shadow-sm">
                                          {dateLabel}
                                        </span>
                                      </div>
                                    )}
                                    <div
                                      className={`flex ${msg.direction === "out" ? "justify-end" : "justify-start"} mb-1 items-end gap-1 ${selectionMode ? "cursor-pointer" : ""}`}
                                      onClick={
                                        selectionMode
                                          ? () =>
                                              setSelectedMsgs(prev => {
                                                const n = new Set(prev);
                                                n.has(msg.id)
                                                  ? n.delete(msg.id)
                                                  : n.add(msg.id);
                                                return n;
                                              })
                                          : undefined
                                      }
                                    >
                                      {selectionMode && (
                                        <div
                                          className={`self-center mr-1 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${isSelected ? "bg-[#25d366] border-[#25d366]" : "border-gray-400 bg-white"}`}
                                        >
                                          {isSelected && (
                                            <span className="text-white text-[9px] font-bold">
                                              ✓
                                            </span>
                                          )}
                                        </div>
                                      )}
                                      {/* ⋮ menu button — before bubble for incoming, after for outgoing */}
                                      {!selectionMode &&
                                        msg.direction === "in" && (
                                          <button
                                            type="button"
                                            onClick={e => {
                                              e.stopPropagation();
                                              const r =
                                                e.currentTarget.getBoundingClientRect();
                                              setMsgMenuPos({
                                                x: r.left,
                                                y: r.bottom,
                                              });
                                              setOpenMsgMenu(
                                                openMsgMenu === msg.id
                                                  ? null
                                                  : msg.id
                                              );
                                            }}
                                            aria-label="Message actions"
                                            className="text-gray-400 hover:text-gray-600 text-lg leading-none px-2 pb-2 cursor-pointer shrink-0 md:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                                          >
                                            ⋮
                                          </button>
                                        )}
                                      <div
                                        data-message-bubble="true"
                                        onContextMenu={event => {
                                          event.preventDefault();
                                          event.stopPropagation();
                                          cancelTouchMenu();
                                          setMsgMenuPos({
                                            x: event.clientX,
                                            y: event.clientY,
                                          });
                                          setOpenMsgMenu(msg.id);
                                        }}
                                        onPointerDown={event => {
                                          if (event.pointerType !== "touch")
                                            return;
                                          cancelTouchMenu();
                                          suppressTouchClick.current = null;
                                          const { clientX: x, clientY: y } =
                                            event;
                                          touchMenu.current = {
                                            x,
                                            y,
                                            timer: setTimeout(() => {
                                              suppressTouchClick.current =
                                                msg.id;
                                              setMsgMenuPos({ x, y });
                                              setOpenMsgMenu(msg.id);
                                            }, 550),
                                          };
                                        }}
                                        onPointerMove={event => {
                                          if (
                                            touchMenu.current &&
                                            Math.hypot(
                                              event.clientX -
                                                touchMenu.current.x,
                                              event.clientY -
                                                touchMenu.current.y
                                            ) > 10
                                          )
                                            cancelTouchMenu();
                                        }}
                                        onPointerUp={cancelTouchMenu}
                                        onPointerCancel={cancelTouchMenu}
                                        onClickCapture={event => {
                                          if (
                                            suppressTouchClick.current ===
                                            msg.id
                                          ) {
                                            event.preventDefault();
                                            event.stopPropagation();
                                          }
                                          suppressTouchClick.current = null;
                                        }}
                                        className={`max-w-[88%] sm:max-w-[75%] ${msg.messageType === "template" ? "w-full sm:w-[640px]" : ""} rounded-2xl shadow-sm overflow-hidden transition-all ${msg.direction === "out" ? "bg-[#d9fdd3] rounded-br-sm" : "bg-white rounded-bl-sm"} ${isSelected ? "ring-2 ring-[#25d366]" : ""}`}
                                      >
                                        {isImage && (
                                          <InboxImage
                                            mediaId={msg.mediaId}
                                            onClick={() => {
                                              const idx = convImages.indexOf(
                                                msg.mediaId
                                              );
                                              setLightboxIdx(
                                                idx >= 0 ? idx : 0
                                              );
                                              setLightboxOpen(true);
                                            }}
                                          />
                                        )}
                                        <div className="px-3 py-2">
                                          {msg.message &&
                                            !(
                                              isImage &&
                                              msg.message === "📷 Photo"
                                            ) && (
                                              <p className="text-sm text-gray-800 whitespace-pre-wrap">
                                                {msg.message}
                                              </p>
                                            )}
                                          {callPath && (
                                            <a
                                              href={callPath}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-block mt-2 text-sm text-blue-700 underline"
                                            >
                                              Join call
                                            </a>
                                          )}
                                          {templateButtons.length > 0 && (
                                            <div className="mt-2 border-t border-black/10 pt-1">
                                              {templateButtons.map(
                                                (button, index) => (
                                                  <a
                                                    key={`${button.text}-${index}`}
                                                    href={button.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="block text-center text-sm font-semibold text-blue-700 py-2 border-b border-black/10 last:border-b-0 hover:bg-white/30 rounded"
                                                  >
                                                    {button.text}
                                                  </a>
                                                )
                                              )}
                                            </div>
                                          )}
                                          <div className="flex items-center justify-end gap-1 mt-0.5">
                                            <p className="text-[10px] text-gray-400">
                                              {d.toLocaleTimeString("en-KE", {
                                                hour: "2-digit",
                                                minute: "2-digit",
                                              })}
                                            </p>
                                            {ticks}
                                          </div>
                                        </div>
                                      </div>
                                      {/* ⋮ menu button for outgoing messages */}
                                      {!selectionMode &&
                                        msg.direction === "out" && (
                                          <button
                                            type="button"
                                            onClick={e => {
                                              e.stopPropagation();
                                              const r =
                                                e.currentTarget.getBoundingClientRect();
                                              setMsgMenuPos({
                                                x: r.left - 140,
                                                y: r.bottom,
                                              });
                                              setOpenMsgMenu(
                                                openMsgMenu === msg.id
                                                  ? null
                                                  : msg.id
                                              );
                                            }}
                                            aria-label="Message actions"
                                            className="text-gray-400 hover:text-gray-600 text-lg leading-none px-2 pb-2 cursor-pointer shrink-0 md:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                                          >
                                            ⋮
                                          </button>
                                        )}
                                    </div>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>

                        {/* Reply input */}
                        <div className="p-3 border-t border-border bg-muted/20 shrink-0">
                          {replyMediaUrl && (
                            <div className="mb-2 flex items-center gap-2 bg-muted rounded-lg px-3 py-1.5 text-xs">
                              <span>
                                📎 {replyMediaType}:{" "}
                                {replyMediaUrl.slice(0, 40)}…
                              </span>
                              <button
                                type="button"
                                onClick={() => setReplyMediaUrl("")}
                                className="text-red-500 cursor-pointer ml-auto"
                              >
                                ✕
                              </button>
                            </div>
                          )}
                          <div className="flex gap-2 items-end">
                            {activeConv.channel === "whatsapp" && (
                              <label className="cursor-pointer text-gray-500 hover:text-[#25d366] transition-colors pb-2">
                                <span className="text-xl">📎</span>
                                <input
                                  type="file"
                                  className="hidden"
                                  onChange={e => {
                                    const f = e.target.files?.[0];
                                    if (!f) return;
                                    const type = f.type.startsWith("image/")
                                      ? "image"
                                      : f.type.startsWith("video/")
                                        ? "video"
                                        : "document";
                                    setReplyMediaType(type as any);
                                    setReplyMediaUrl(URL.createObjectURL(f));
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            )}
                            <Textarea
                              rows={1}
                              className="flex-1 resize-none rounded-2xl border border-border bg-white text-sm py-2.5 px-4 min-h-[42px] max-h-32"
                              placeholder={`Message ${activeConv.name}…`}
                              value={replyText}
                              onChange={e => setReplyText(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  if (!replyText.trim() && !replyMediaUrl)
                                    return;
                                  const lastIn = activeConv.msgs
                                    .filter((m: any) => m.direction === "in")
                                    .slice(-1)[0];
                                  replyInbox.mutate({
                                    id: lastIn?.id ?? 0,
                                    channel: activeConv.channel,
                                    senderId: activeConv.senderId,
                                    message: replyText.trim(),
                                    ...(replyMediaUrl
                                      ? {
                                          mediaUrl: replyMediaUrl,
                                          mediaType: replyMediaType,
                                        }
                                      : {}),
                                  });
                                  setReplyText("");
                                  setReplyMediaUrl("");
                                }
                              }}
                            />
                            <button
                              type="button"
                              disabled={
                                replyInbox.isPending ||
                                (!replyText.trim() && !replyMediaUrl)
                              }
                              className="w-10 h-10 rounded-full bg-[#25d366] hover:bg-[#1ea855] disabled:opacity-40 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                              onClick={() => {
                                if (!replyText.trim() && !replyMediaUrl) return;
                                const lastIn = activeConv.msgs
                                  .filter((m: any) => m.direction === "in")
                                  .slice(-1)[0];
                                replyInbox.mutate({
                                  id: lastIn?.id ?? 0,
                                  channel: activeConv.channel,
                                  senderId: activeConv.senderId,
                                  message: replyText.trim(),
                                  ...(replyMediaUrl
                                    ? {
                                        mediaUrl: replyMediaUrl,
                                        mediaType: replyMediaType,
                                      }
                                    : {}),
                                });
                                setReplyText("");
                                setReplyMediaUrl("");
                              }}
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 hidden md:flex flex-col items-center justify-center text-muted-foreground bg-[#efeae2]">
                        <div className="text-center">
                          <p className="text-6xl mb-4">💬</p>
                          <p className="font-semibold text-xl">
                            Select a conversation
                          </p>
                          <p className="text-sm mt-1">
                            Choose from the list to start chatting
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminReferrals() {
  const { data: campaign, refetch: refetchCampaign } =
    trpc.referral.getCampaign.useQuery();
  const { data: payouts = [], refetch: refetchPayouts } =
    trpc.referral.adminGetPayouts.useQuery();
  const [rates, setRates] = useState<any>({});
  const [activePayoutTab, setActivePayoutTab] = useState("pending");

  const updateCampaign = trpc.referral.adminUpdateCampaign.useMutation({
    onSuccess: () => {
      refetchCampaign();
      toast.success("Campaign settings saved + emails sent to all users");
    },
  });
  const updatePayout = trpc.referral.adminUpdatePayout.useMutation({
    onSuccess: () => {
      refetchPayouts();
      toast.success("Payout updated");
    },
  });
  const sendMonthlySummary = trpc.referral.adminSendMonthlySummary.useMutation({
    onSuccess: () =>
      toast.success("Monthly summary emails sent to all referral partners"),
    onError: e => toast.error(e.message),
  });

  const pendingPayouts = payouts.filter((p: any) => p.status === "pending");
  const allPayouts = payouts;

  return (
    <div className="space-y-6">
      {/* Campaign control */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Zap className="w-5 h-5 text-accent" /> Referral Campaign
            </h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Control whether commissions accumulate. Referral tracking always
              stays active.
            </p>
          </div>
          <div className="flex flex-col gap-2 items-end">
            <button
              onClick={() =>
                updateCampaign.mutate({ isActive: !campaign?.isActive })
              }
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors ${campaign?.isActive ? "bg-green-500 text-white hover:bg-green-600" : "bg-gray-200 text-gray-700 hover:bg-gray-300"}`}
            >
              {campaign?.isActive ? (
                <>
                  <ToggleRight className="w-5 h-5" /> Campaign ON
                </>
              ) : (
                <>
                  <ToggleLeft className="w-5 h-5" /> Campaign OFF
                </>
              )}
            </button>
            <button
              onClick={() => sendMonthlySummary.mutate()}
              disabled={sendMonthlySummary.isPending}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-border text-muted-foreground hover:border-accent hover:text-accent transition-colors disabled:opacity-50"
            >
              {sendMonthlySummary.isPending
                ? "Sending…"
                : "📊 Send Monthly Summary Emails"}
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-4 gap-4">
          {[
            { key: "stayRate", label: "Stay Booking Rate (%)" },
            { key: "rideRate", label: "Ride Booking Rate (%)" },
            { key: "wearRate", label: "Royale Wear Rate (%)" },
            { key: "hostingRate", label: "Hosting Rate (%)" },
          ].map(f => (
            <div key={f.key}>
              <label className="text-xs text-muted-foreground font-medium">
                {f.label}
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                defaultValue={campaign ? String((campaign as any)[f.key]) : "5"}
                onChange={e =>
                  setRates((r: any) => ({ ...r, [f.key]: e.target.value }))
                }
                className="mt-1 w-full border rounded-lg px-3 py-2 text-sm bg-background"
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-end gap-4">
          <div>
            <label className="text-xs text-muted-foreground font-medium">
              Min Payout (KSh)
            </label>
            <input
              type="number"
              min="100"
              step="100"
              defaultValue={campaign ? String(campaign.minPayout) : "500"}
              onChange={e =>
                setRates((r: any) => ({ ...r, minPayout: e.target.value }))
              }
              className="mt-1 block border rounded-lg px-3 py-2 text-sm bg-background w-40"
            />
          </div>
          <Button
            className="bg-accent text-white"
            onClick={() => updateCampaign.mutate(rates)}
            disabled={
              updateCampaign.isPending || Object.keys(rates).length === 0
            }
          >
            Save Rates
          </Button>
        </div>
      </Card>

      {/* Payout requests */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-accent" /> Payout Requests
          </h2>
          <div className="flex gap-2">
            {["pending", "all"].map(t => (
              <button
                key={t}
                onClick={() => setActivePayoutTab(t)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${activePayoutTab === t ? "bg-accent text-white" : "bg-muted"}`}
              >
                {t === "pending" ? `Pending (${pendingPayouts.length})` : "All"}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          {(activePayoutTab === "pending" ? pendingPayouts : allPayouts)
            .length === 0 && (
            <p className="text-muted-foreground text-sm py-4 text-center">
              No payout requests
            </p>
          )}
          {(activePayoutTab === "pending" ? pendingPayouts : allPayouts).map(
            (p: any) => (
              <div key={p.id} className="border rounded-xl p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold">
                      {p.userName}{" "}
                      <span className="text-muted-foreground font-normal text-sm">
                        ({p.userEmail})
                      </span>
                    </p>
                    <p className="text-lg font-bold text-accent mt-0.5">
                      KSh {p.amount.toLocaleString()}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Method: {p.method.toUpperCase()} ·{" "}
                      {new Date(p.createdAt).toLocaleDateString("en-KE", {
                        dateStyle: "medium",
                      })}
                    </p>
                    <p className="text-sm mt-1 font-mono bg-muted rounded px-2 py-1 inline-block">
                      {p.accountDetails}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 flex-shrink-0">
                    {p.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          className="bg-green-600 text-white hover:bg-green-700"
                          onClick={() =>
                            updatePayout.mutate({
                              id: p.id,
                              status: "approved",
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          className="bg-blue-600 text-white hover:bg-blue-700"
                          onClick={() =>
                            updatePayout.mutate({ id: p.id, status: "paid" })
                          }
                        >
                          Mark Paid
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-red-300 text-red-600"
                          onClick={() =>
                            updatePayout.mutate({
                              id: p.id,
                              status: "rejected",
                            })
                          }
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {p.status !== "pending" && (
                      <span
                        className={`px-3 py-1.5 rounded-full text-xs font-bold ${p.status === "paid" ? "bg-green-100 text-green-700" : p.status === "approved" ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"}`}
                      >
                        {p.status}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      </Card>
    </div>
  );
}
