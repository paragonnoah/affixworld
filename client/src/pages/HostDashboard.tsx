import { useState, useEffect, useMemo, useRef } from "react";
import {
  approvalDeadlineFromRemaining,
  approvalWindowExpired,
  HOST_APPROVAL_WINDOW_MS,
} from "@shared/approvalWindow";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Home,
  Car,
  Calendar,
  Bell,
  Plus,
  CheckCircle,
  XCircle,
  Settings,
  LogOut,
  Users,
  TrendingUp,
  Clock,
  MapPin,
  Star,
  Link,
  Download,
  Copy,
  Trash2,
  RefreshCw,
  Globe,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Search,
  MessageCircle,
  Sparkles,
  ArrowRight,
  DollarSign,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { ksh, imgProxy } from "@/lib/currency";
import { ImageUploader } from "@/components/ImageUploader";
import AffixLogoMark from "@/components/AffixLogoMark";

function ListingCompletion({ type, listing }: { type: "stay" | "ride"; listing: any }) {
  const photos = Array.isArray(listing.photos) ? listing.photos : [];
  const checks = type === "stay"
    ? [
        ["title", Boolean(listing.title?.trim())], ["description", Boolean(listing.description?.trim())],
        ["location", Boolean(listing.location?.trim())], ["price", Number(listing.pricePerNight) > 0],
        ["minimum stay", Number(listing.minimumBookingDays) > 0], ["guest capacity", Number(listing.maxGuests) > 0],
        ["bedrooms", listing.bedrooms != null], ["bathrooms", listing.bathrooms != null],
        ["photos", photos.length > 0], ["amenities", Array.isArray(listing.amenities) && listing.amenities.length > 0],
      ] as const
    : [
        ["title", Boolean(listing.title?.trim())], ["description", Boolean(listing.description?.trim())],
        ["make", Boolean(listing.make?.trim())], ["model", Boolean(listing.model?.trim())],
        ["year", Number(listing.year) > 1900], ["location", Boolean(listing.location?.trim())],
        ["price", Number(listing.pricePerDay) > 0], ["minimum hire", Number(listing.minimumBookingDays) > 0],
        ["seats", Number(listing.numberOfSeats) > 0], ["photos", photos.length > 0],
      ] as const;
  const missing = checks.filter(([, done]) => !done).map(([label]) => label);
  const percent = Math.round(((checks.length - missing.length) / checks.length) * 100);
  return (
    <div className="mt-2" title={missing.length ? `Missing: ${missing.join(", ")}` : "Listing complete"}>
      <div className="flex justify-between text-[11px] text-muted-foreground"><span>Listing completion</span><span>{percent}%</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} /></div>
      {missing.length > 0 ? <p className="mt-1 text-[11px] text-amber-700">Add: {missing.slice(0, 3).join(", ")}{missing.length > 3 ? ` +${missing.length - 3} more` : ""}</p> : null}
    </div>
  );
}

const KENYAN_BANKS = [
  "Absa Bank Kenya",
  "African Banking Corporation (ABC Bank)",
  "Bank of Africa Kenya",
  "Bank of Baroda Kenya",
  "Bank of India Kenya",
  "Citibank Kenya",
  "Co-operative Bank of Kenya",
  "Consolidated Bank of Kenya",
  "Credit Bank Kenya",
  "Diamond Trust Bank (DTB)",
  "DIB Bank Kenya",
  "Equity Bank Kenya",
  "Family Bank Kenya",
  "First Community Bank",
  "Gulf African Bank",
  "Housing Finance (HFC)",
  "I&M Bank Kenya",
  "KCB Bank Kenya",
  "Kenya Women Microfinance Bank (KWFT)",
  "M-Oriental Bank",
  "Middle East Bank Kenya",
  "NCBA Bank Kenya",
  "National Bank of Kenya",
  "Paramount Universal Bank",
  "Prime Bank Kenya",
  "SBM Bank Kenya",
  "Spire Bank",
  "Stanbic Bank Kenya",
  "Standard Chartered Bank Kenya",
  "UBA Kenya Bank",
  "Victoria Commercial Bank",
];

function BankSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="mt-1">
      <datalist id="ke-banks-list">
        {KENYAN_BANKS.map(b => (
          <option key={b} value={b} />
        ))}
      </datalist>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="text"
          list="ke-banks-list"
          autoComplete="off"
          className="w-full h-11 pl-9 pr-3 rounded-lg border-2 border-accent/40 bg-white text-gray-900 text-sm font-medium focus:outline-none focus:border-accent shadow-sm placeholder:text-gray-400"
          placeholder="🔍 Type to search your bank (e.g. Equity, KCB)…"
          value={value}
          onChange={e => onChange(e.target.value)}
        />
      </div>
      {value && KENYAN_BANKS.includes(value) && (
        <p className="text-xs text-green-600 mt-1 font-semibold">
          ✓ {value} selected
        </p>
      )}
    </div>
  );
}

type Booking = {
  id: number;
  type: string;
  status: string;
  clientId: number;
  startDate: string;
  endDate: string;
  totalPrice?: number;
  numberOfGuests?: number;
  stayId?: number | null;
  rideId?: number | null;
  approvalRemainingMs?: number | string;
};

const STATUS_COLOR: Record<string, string> = {
  pending_host_approval: "bg-yellow-100 text-yellow-700",
  awaiting_payment: "bg-blue-100 text-blue-700",
  confirmed: "bg-green-100 text-green-700",
  host_declined: "bg-red-100 text-red-700",
  cancelled: "bg-gray-100 text-gray-600",
  completed: "bg-purple-100 text-purple-700",
};

const PLATFORMS = ["Airbnb", "Booking.com", "VRBO", "Expedia", "Other"];

const AMENITY_CATEGORIES: Record<string, string[]> = {
  Essentials: [
    "WiFi",
    "Air Conditioning",
    "Heating",
    "Washer",
    "Dryer",
    "Iron",
    "Hair Dryer",
    "TV",
  ],
  Kitchen: [
    "Kitchen",
    "Refrigerator",
    "Microwave",
    "Dishwasher",
    "Coffee Maker",
    "Toaster",
    "Kettle",
    "Cooking Basics",
    "Dining Area",
  ],
  Bathroom: ["Hot Water", "Bathtub", "Shower", "Towels", "Toiletries"],
  Bedroom: [
    "Bed Linens",
    "Extra Pillows & Blankets",
    "Wardrobe",
    "Desk",
    "Blackout Curtains",
  ],
  "Outdoor & Recreation": [
    "Garden",
    "Balcony",
    "Terrace",
    "BBQ Grill",
    "Outdoor Furniture",
    "Swimming Pool",
    "Hot Tub",
    "Gym",
  ],
  "Parking & Access": [
    "Free Parking",
    "Street Parking",
    "Secure Parking",
    "EV Charger",
    "Elevator",
    "Wheelchair Access",
  ],
  Safety: [
    "Smoke Alarm",
    "Carbon Monoxide Alarm",
    "Fire Extinguisher",
    "First Aid Kit",
    "CCTV",
    "Secure Lock",
  ],
  Services: [
    "Daily Housekeeping",
    "Concierge",
    "Room Service",
    "Laundry Service",
    "24-hr Check-in",
  ],
  Entertainment: [
    "Game Room",
    "Home Cinema",
    "Books",
    "Board Games",
    "Sound System",
  ],
  Work: ["Workspace", "High-Speed WiFi", "Printer"],
};

const VEHICLE_FEATURE_CATEGORIES: Record<string, string[]> = {
  Comfort: [
    "Air Conditioning",
    "Heating",
    "Leather Seats",
    "Sunroof",
    "Tinted Windows",
    "Spacious Boot",
  ],
  Technology: [
    "GPS Navigation",
    "Bluetooth",
    "USB Charging",
    "Apple CarPlay",
    "Android Auto",
    "Dashcam",
  ],
  Safety: [
    "ABS",
    "Airbags",
    "Backup Camera",
    "360 Camera",
    "Parking Sensors",
    "Lane Assist",
    "Blind Spot Monitor",
  ],
  Extras: [
    "Roof Rack",
    "Tow Hitch",
    "Baby Seat",
    "Snow Chains",
    "Spare Tyre",
    "Jump Cables",
  ],
};

function AmenityPicker({
  categories,
  selected,
  onChange,
}: {
  categories: Record<string, string[]>;
  selected: string[];
  onChange: (val: string[]) => void;
}) {
  const toggle = (item: string) => {
    onChange(
      selected.includes(item)
        ? selected.filter(s => s !== item)
        : [...selected, item]
    );
  };
  return (
    <div className="space-y-3">
      {Object.entries(categories).map(([cat, items]) => (
        <div key={cat}>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
            {cat}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {items.map(item => (
              <button
                key={item}
                type="button"
                onClick={() => toggle(item)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                  selected.includes(item)
                    ? "bg-accent text-white border-accent"
                    : "bg-background text-foreground border-border hover:border-accent"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      ))}
      {selected.length > 0 && (
        <p className="text-xs text-accent font-medium">
          {selected.length} selected
        </p>
      )}
    </div>
  );
}

type LocationSuggestion = { label: string; lat: number; lon: number };

function LocationInput({
  value,
  onChange,
  onCoordsChange,
  placeholder,
}: {
  value: string;
  onChange: (val: string) => void;
  onCoordsChange?: (lat: number, lng: number) => void;
  placeholder?: string;
}) {
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mapElRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const onChangeRef = useRef(onChange);
  const onCoordsRef = useRef(onCoordsChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onCoordsRef.current = onCoordsChange;
  }, [onCoordsChange]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (value.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/location-search?q=${encodeURIComponent(value)}`
        );
        const data: LocationSuggestion[] = await res.json();
        setSuggestions(data);
        setOpen(data.length > 0);
      } catch {
        setSuggestions([]);
      }
    }, 350);
  }, [value]);

  useEffect(() => {
    if (!showMap) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      return;
    }
    const init = async () => {
      if (!document.getElementById("leaflet-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }
      if (!(window as any).L) {
        await new Promise<void>(resolve => {
          const s = document.createElement("script");
          s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
          s.onload = () => resolve();
          document.head.appendChild(s);
        });
      }
      if (!mapElRef.current || leafletMapRef.current) return;
      const L = (window as any).L;
      let center: [number, number] = [-1.2921, 36.8219];
      if (value.trim().length > 2) {
        try {
          const res = await fetch(
            `/api/location-search?q=${encodeURIComponent(value)}`
          );
          const data: LocationSuggestion[] = await res.json();
          if (data[0]) center = [data[0].lat, data[0].lon];
        } catch {}
      }
      const map = L.map(mapElRef.current).setView(center, 14);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a>",
      }).addTo(map);
      const marker = L.marker(center, { draggable: true }).addTo(map);
      leafletMapRef.current = map;
      const reverseGeocode = async (lat: number, lng: number) => {
        onCoordsRef.current?.(lat, lng);
        try {
          const res = await fetch(
            `/api/location-reverse?lat=${lat}&lon=${lng}`
          );
          const data = await res.json();
          if (data.label) onChangeRef.current(data.label);
        } catch {}
      };
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        reverseGeocode(p.lat, p.lng);
      });
      map.on("click", (e: any) => {
        marker.setLatLng(e.latlng);
        reverseGeocode(e.latlng.lat, e.latlng.lng);
      });
    };
    setTimeout(init, 80);
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showMap]);

  return (
    <div className="relative">
      <div className="flex gap-2 mt-1">
        <Input
          className="flex-1"
          placeholder={placeholder ?? "Type a location, e.g. Kitengela…"}
          value={value}
          onChange={e => {
            onChange(e.target.value);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-shrink-0 gap-1.5 text-xs px-3"
          onClick={() => setShowMap(true)}
        >
          <MapPin className="w-3.5 h-3.5" />
          Map
        </Button>
      </div>
      {open && suggestions.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-border rounded-lg shadow-lg overflow-hidden">
          {suggestions.map((r, i) => (
            <button
              key={i}
              type="button"
              className="w-full text-left px-3 py-2.5 text-sm hover:bg-accent/10 transition-colors border-b last:border-0 border-border"
              onMouseDown={() => {
                onChange(r.label);
                onCoordsChange?.(r.lat, r.lon);
                setOpen(false);
                setSuggestions([]);
              }}
            >
              <MapPin className="w-3 h-3 inline mr-1.5 text-accent flex-shrink-0" />
              <span className="font-medium">{r.label}</span>
            </button>
          ))}
        </div>
      )}
      {showMap && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4">
          <div
            className="bg-card rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col"
            style={{ maxHeight: "90vh" }}
          >
            <div className="flex items-start justify-between p-4 border-b gap-4">
              <div>
                <h3 className="font-semibold text-lg">Pick location on map</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Click anywhere or drag the pin to set your location
                </p>
                {value && (
                  <p className="text-xs text-accent mt-1 truncate max-w-sm">
                    {value}
                  </p>
                )}
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <Button
                  type="button"
                  size="sm"
                  className="bg-accent text-white"
                  onClick={() => setShowMap(false)}
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowMap(false)}
                >
                  Close
                </Button>
              </div>
            </div>
            <div
              ref={mapElRef}
              style={{ height: "400px", width: "100%", flex: "none" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function StayCalendarPanel({
  stayId,
  basePrice,
}: {
  stayId: number;
  basePrice: number;
}) {
  const utils = trpc.useUtils();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-based
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const [rangeEnd, setRangeEnd] = useState<string | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [mode, setMode] = useState<"single" | "range">("single");

  const { data: avail = [] } = trpc.stays.getAvailabilityMonth.useQuery({
    stayId,
    year,
    month,
  });
  const { data: priceOvr = [] } = trpc.stays.getPriceOverridesMonth.useQuery({
    stayId,
    year,
    month,
  });

  const setAvailability = trpc.stays.setDateAvailability.useMutation({
    onSuccess: () =>
      utils.stays.getAvailabilityMonth.invalidate({ stayId, year, month }),
  });
  const setRangeAvailability = trpc.stays.setDateRangeAvailability.useMutation({
    onSuccess: data => {
      utils.stays.getAvailabilityMonth.invalidate({ stayId, year, month });
      toast.success(`Updated ${data.count} dates`);
      setRangeStart(null);
      setRangeEnd(null);
    },
    onError: e => toast.error(e.message),
  });
  const setPriceOverride = trpc.stays.setDatePriceOverride.useMutation({
    onSuccess: () => {
      utils.stays.getPriceOverridesMonth.invalidate({ stayId, year, month });
      toast.success("Price saved");
    },
    onError: e => toast.error(e.message),
  });

  const monthName = new Date(year, month - 1, 1).toLocaleString("default", {
    month: "long",
  });
  const firstDay = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month, 0).getDate();

  const availMap = Object.fromEntries(
    (avail as any[]).map((r: any) => [r.date, r.isAvailable])
  );
  const priceMap = Object.fromEntries(
    (priceOvr as any[]).map((r: any) => [r.date, r.price])
  );

  const prevMonth = () => {
    if (month === 1) {
      setYear(y => y - 1);
      setMonth(12);
    } else setMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (month === 12) {
      setYear(y => y + 1);
      setMonth(1);
    } else setMonth(m => m + 1);
  };

  const getDateStr = (d: number) =>
    `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  const getDayStatus = (dateStr: string) => {
    if (dateStr in availMap) return availMap[dateStr] ? "available" : "blocked";
    return "default";
  };

  const isInRange = (dateStr: string) => {
    if (!rangeStart || !rangeEnd) return false;
    const [s, e] =
      rangeStart <= rangeEnd ? [rangeStart, rangeEnd] : [rangeEnd, rangeStart];
    return dateStr >= s && dateStr <= e;
  };

  const handleDateClick = (dateStr: string) => {
    if (mode === "single") {
      setRangeStart(dateStr);
      setRangeEnd(null);
      setPriceInput(priceMap[dateStr] ? String(priceMap[dateStr]) : "");
    } else {
      if (!rangeStart || rangeEnd) {
        setRangeStart(dateStr);
        setRangeEnd(null);
      } else {
        setRangeEnd(dateStr);
      }
    }
  };

  const selectedDate = mode === "single" ? rangeStart : null;
  const selectedAvailable = selectedDate
    ? getDayStatus(selectedDate) !== "blocked"
    : true;

  const rangeSelected = mode === "range" && rangeStart && rangeEnd;
  const [effStart, effEnd] =
    rangeStart && rangeEnd
      ? rangeStart <= rangeEnd
        ? [rangeStart, rangeEnd]
        : [rangeEnd, rangeStart]
      : [rangeStart, rangeStart];

  return (
    <div className="mt-3 border-t pt-3">
      {/* Mode toggle */}
      <div className="flex items-center gap-2 mb-3">
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0"
          onClick={prevMonth}
        >
          ‹
        </Button>
        <span className="text-sm font-semibold flex-1 text-center">
          {monthName} {year}
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0"
          onClick={nextMonth}
        >
          ›
        </Button>
        <div className="flex rounded-lg border overflow-hidden ml-2">
          <button
            className={`text-xs px-2.5 py-1 transition-colors ${mode === "single" ? "bg-accent text-white" : "text-muted-foreground hover:bg-muted"}`}
            onClick={() => {
              setMode("single");
              setRangeStart(null);
              setRangeEnd(null);
            }}
          >
            Single
          </button>
          <button
            className={`text-xs px-2.5 py-1 transition-colors ${mode === "range" ? "bg-accent text-white" : "text-muted-foreground hover:bg-muted"}`}
            onClick={() => {
              setMode("range");
              setRangeStart(null);
              setRangeEnd(null);
            }}
          >
            Range
          </button>
        </div>
      </div>

      {mode === "range" && (
        <p className="text-xs text-muted-foreground mb-2 text-center">
          {!rangeStart
            ? "Click first date"
            : !rangeEnd
              ? "Click last date"
              : `${effStart} → ${effEnd}`}
        </p>
      )}

      {/* Day headers */}
      <div className="grid grid-cols-7 gap-0.5 mb-0.5">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(d => (
          <div
            key={d}
            className="text-center text-xs text-muted-foreground font-medium py-1"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {Array.from({ length: firstDay }).map((_, i) => (
          <div key={`e${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
          const dateStr = getDateStr(day);
          const status = getDayStatus(dateStr);
          const hasPriceOvr = dateStr in priceMap;
          const isSelected =
            selectedDate === dateStr ||
            dateStr === rangeStart ||
            dateStr === rangeEnd;
          const inRange = isInRange(dateStr);
          const isPast = new Date(dateStr) < new Date(now.toDateString());

          let bg = "bg-green-50 hover:bg-green-100 text-green-800";
          if (status === "blocked")
            bg = "bg-red-100 hover:bg-red-200 text-red-700";
          else if (hasPriceOvr)
            bg = "bg-blue-50 hover:bg-blue-100 text-blue-800";
          if (isPast)
            bg = "bg-muted/50 text-muted-foreground cursor-default opacity-60";
          if (inRange && !isPast) bg = "bg-accent/20 text-accent-foreground";
          if (isSelected && !isPast) bg += " ring-2 ring-accent ring-offset-1";

          return (
            <button
              key={day}
              disabled={isPast}
              onClick={() => handleDateClick(dateStr)}
              className={`rounded text-xs py-1.5 transition-all font-medium relative ${bg}`}
            >
              {day}
              {hasPriceOvr && !isPast && (
                <span className="block text-[9px] leading-none opacity-70">
                  {ksh(priceMap[dateStr])}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 mt-2 flex-wrap">
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <span className="w-3 h-3 rounded bg-green-100 inline-block" />
          Available
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <span className="w-3 h-3 rounded bg-red-100 inline-block" />
          Blocked
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <span className="w-3 h-3 rounded bg-blue-100 inline-block" />
          Custom price
        </span>
      </div>

      {/* Range actions */}
      {rangeSelected && (
        <div className="mt-3 p-3 bg-muted/30 rounded space-y-2">
          <p className="text-xs font-semibold">
            {effStart} → {effEnd}
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className="h-7 text-xs flex-1 text-red-600 border-red-200 hover:bg-red-50"
              variant="outline"
              onClick={() =>
                setRangeAvailability.mutate({
                  stayId,
                  startDate: effStart!,
                  endDate: effEnd!,
                  isAvailable: false,
                })
              }
              disabled={setRangeAvailability.isPending}
            >
              Block range
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs flex-1 bg-green-600 text-white hover:bg-green-700"
              onClick={() =>
                setRangeAvailability.mutate({
                  stayId,
                  startDate: effStart!,
                  endDate: effEnd!,
                  isAvailable: true,
                })
              }
              disabled={setRangeAvailability.isPending}
            >
              Unblock range
            </Button>
          </div>
        </div>
      )}

      {/* Single date actions */}
      {mode === "single" && selectedDate && (
        <div className="mt-3 p-3 bg-muted/30 rounded space-y-2">
          <p className="text-xs font-semibold">
            {new Date(selectedDate + "T12:00:00").toLocaleDateString(
              "default",
              {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              }
            )}
          </p>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={selectedAvailable ? "outline" : "default"}
              className={`h-7 text-xs flex-1 ${!selectedAvailable ? "bg-green-600 text-white hover:bg-green-700" : "text-red-600 border-red-200 hover:bg-red-50"}`}
              onClick={() =>
                setAvailability.mutate({
                  stayId,
                  date: selectedDate,
                  isAvailable: !selectedAvailable,
                })
              }
              disabled={setAvailability.isPending}
            >
              {selectedAvailable ? "Block this date" : "Unblock this date"}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              placeholder={`Custom price (default: ${ksh(basePrice)})`}
              value={priceInput}
              onChange={e => setPriceInput(e.target.value)}
              className="h-7 text-xs flex-1"
            />
            <Button
              size="sm"
              className="h-7 text-xs bg-accent text-white"
              onClick={() =>
                setPriceOverride.mutate({
                  stayId,
                  date: selectedDate,
                  price: parseFloat(priceInput) || null,
                })
              }
              disabled={!priceInput || setPriceOverride.isPending}
            >
              Set
            </Button>
            {selectedDate in priceMap && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-destructive"
                onClick={() =>
                  setPriceOverride.mutate({
                    stayId,
                    date: selectedDate,
                    price: null,
                  })
                }
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function useCountdown(targetMs: number) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, targetMs - Date.now())
  );
  useEffect(() => {
    if (remaining <= 0) return;
    const id = setInterval(
      () => setRemaining(Math.max(0, targetMs - Date.now())),
      1000
    );
    return () => clearInterval(id);
  }, [targetMs]);
  const h = Math.floor(remaining / 3600000);
  const m = Math.floor((remaining % 3600000) / 60000);
  const s = Math.floor((remaining % 60000) / 1000);
  return { remaining, h, m, s, expired: remaining <= 0 };
}

function BookingCard({
  b,
  onAction,
  highlighted,
}: {
  b: any;
  onAction: () => void;
  highlighted?: boolean;
}) {
  const utils = trpc.useUtils();
  const [expanded, setExpanded] = useState(!!highlighted);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (highlighted) {
      setExpanded(true);
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlighted]);
  const serverRemaining = Number(b.approvalRemainingMs);
  const createdAt = b.createdAt
    ? new Date(
        b.createdAt instanceof Date ? b.createdAt : String(b.createdAt)
      ).getTime()
    : Date.now();
  const deadline = useMemo(
    () =>
      approvalDeadlineFromRemaining(serverRemaining) ??
      createdAt + HOST_APPROVAL_WINDOW_MS,
    [b.id, b.approvalRemainingMs, createdAt, serverRemaining]
  );
  const countdown = useCountdown(deadline);
  const isPending = b.status === "pending_host_approval";

  const { data: clientProfile } = trpc.bookings.getClientDetails.useQuery(
    { clientId: b.clientId },
    { enabled: expanded && !!b.clientId }
  );

  const approveBooking = trpc.bookings.approveBooking.useMutation({
    onSuccess: () => {
      toast.success("Booking approved");
      utils.bookings.getHostBookings.invalidate();
      onAction();
    },
    onError: e => toast.error(e.message),
  });
  const declineBooking = trpc.bookings.declineBooking.useMutation({
    onSuccess: () => {
      toast.success("Booking declined");
      utils.bookings.getHostBookings.invalidate();
      onAction();
    },
    onError: e => toast.error(e.message),
  });

  const fmtDate = (d: any) => {
    try {
      if (!d) return "—";
      const dt = d instanceof Date ? d : new Date(String(d));
      return isNaN(dt.getTime())
        ? "—"
        : dt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
    } catch {
      return "—";
    }
  };
  const fmtKsh = (v: any) => {
    try {
      const n = parseFloat(String(v));
      return isNaN(n)
        ? "—"
        : `KSh ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    } catch {
      return "—";
    }
  };

  return (
    <Card
      ref={cardRef}
      className={`overflow-hidden ${isPending ? "border-yellow-200 bg-yellow-50/30" : ""} ${highlighted ? "ring-2 ring-accent" : ""}`}
    >
      {/* Header row */}
      <div className="p-4 flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-semibold text-sm">
              {b.type?.toUpperCase()} #{b.id}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLOR[b.status] ?? "bg-gray-100 text-gray-600"}`}
            >
              {b.status?.replace(/_/g, " ")}
            </span>
            {isPending && !countdown.expired && (
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${countdown.h < 4 ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700"}`}
              >
                ⏱ {countdown.h}h {countdown.m}m {countdown.s}s
              </span>
            )}
            {isPending && countdown.expired && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-200 text-red-800">
                ⚠ 24hr window passed
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {fmtDate(b.startDate)} → {fmtDate(b.endDate)}
            {b.numberOfGuests
              ? ` · ${b.numberOfGuests} guest${b.numberOfGuests !== 1 ? "s" : ""}`
              : ""}
            {b.totalPrice ? ` · ${fmtKsh(b.totalPrice)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isPending && !countdown.expired && (
            <>
              <Button
                size="sm"
                className="bg-green-600 hover:bg-green-700 text-white h-8 text-xs"
                onClick={() => approveBooking.mutate({ bookingId: b.id })}
                disabled={approveBooking.isPending}
              >
                <CheckCircle className="w-3.5 h-3.5 mr-1" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive border-destructive/30 h-8 text-xs"
                onClick={() => declineBooking.mutate({ bookingId: b.id })}
                disabled={declineBooking.isPending}
              >
                <XCircle className="w-3.5 h-3.5 mr-1" />
                Decline
              </Button>
            </>
          )}
          {(b.status === "confirmed" ||
            b.status === "checked_in" ||
            b.status === "completed") && (
            <a href={`/bookings/${b.id}/messages`}>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Chat
              </Button>
            </a>
          )}
          <button
            onClick={() => setExpanded(e => !e)}
            className="p-1.5 hover:bg-muted rounded-lg transition-colors"
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="border-t border-border bg-muted/20 p-4 space-y-4">
          {/* Client Notes */}
          {b.clientNotes && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-blue-700 mb-1">
                Message from guest
              </p>
              <p className="text-sm text-blue-900">{b.clientNotes}</p>
            </div>
          )}

          {/* Client Profile */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Guest Profile
            </p>
            {!clientProfile ? (
              <p className="text-sm text-muted-foreground">
                Loading guest details…
              </p>
            ) : (
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-full bg-accent/20 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  {clientProfile.profileImage ? (
                    <img
                      src={clientProfile.profileImage}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-lg font-bold text-accent">
                      {(clientProfile.name || "?")[0].toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm">
                    {clientProfile.name || "—"}
                  </p>
                  {b.source === "offline_pos" ? (
                    <p className="text-xs text-muted-foreground/60 italic">
                      📞 Contact not shared for offline bookings
                    </p>
                  ) : b.status === "confirmed" ||
                    b.status === "completed" ||
                    b.status === "checked_in" ? (
                    clientProfile.phone && (
                      <p className="text-xs text-muted-foreground">
                        {clientProfile.phone}
                      </p>
                    )
                  ) : (
                    <p className="text-xs text-muted-foreground/60 italic">
                      📞 Contact shared after booking confirmed
                    </p>
                  )}
                  {clientProfile.bio && (
                    <p className="text-xs text-muted-foreground mt-0.5 italic line-clamp-2">
                      {clientProfile.bio}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 mt-2">
                    <span className="text-xs bg-background border rounded-full px-2 py-0.5">
                      Member since{" "}
                      {clientProfile.memberSince
                        ? new Date(
                            clientProfile.memberSince instanceof Date
                              ? clientProfile.memberSince
                              : String(clientProfile.memberSince)
                          ).getFullYear()
                        : "—"}
                    </span>
                    <span className="text-xs bg-background border rounded-full px-2 py-0.5">
                      {clientProfile.completedBookings} completed stay
                      {clientProfile.completedBookings !== 1 ? "s" : ""}
                    </span>
                    {clientProfile.avgRating && (
                      <span className="text-xs bg-yellow-50 border border-yellow-200 rounded-full px-2 py-0.5 flex items-center gap-1">
                        <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                        {clientProfile.avgRating.toFixed(1)} avg rating
                      </span>
                    )}
                  </div>
                  {(clientProfile as any).recentReviews?.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Past Reviews
                      </p>
                      {(clientProfile as any).recentReviews.map(
                        (r: any, i: number) => (
                          <div
                            key={i}
                            className="bg-background border rounded-lg px-3 py-2"
                          >
                            <div className="flex items-center gap-1 mb-1">
                              {[1, 2, 3, 4, 5].map(s => (
                                <Star
                                  key={s}
                                  className={`w-3 h-3 ${s <= r.rating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/30"}`}
                                />
                              ))}
                              <span className="text-xs text-muted-foreground ml-1">
                                {new Date(r.createdAt).toLocaleDateString(
                                  "en-KE",
                                  { month: "short", year: "numeric" }
                                )}
                              </span>
                            </div>
                            {r.comment && (
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {r.comment}
                              </p>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Booking breakdown */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Booking Details
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {b.pickupPoint && (
                <div>
                  <span className="text-muted-foreground text-xs">Pickup:</span>
                  <p className="font-medium text-xs">{b.pickupPoint}</p>
                </div>
              )}
              {b.estimatedCheckInTime && (
                <div>
                  <span className="text-muted-foreground text-xs">
                    Est. check-in:
                  </span>
                  <p className="font-medium text-xs">
                    {b.estimatedCheckInTime}
                  </p>
                </div>
              )}
              {b.basePrice && (
                <div>
                  <span className="text-muted-foreground text-xs">
                    Your payout amount:
                  </span>
                  <p className="font-medium text-xs">{fmtKsh(b.basePrice)}</p>
                </div>
              )}
              {b.hostFee && (
                <div>
                  <span className="text-muted-foreground text-xs">
                    {b.pricingModel === "net_rate"
                      ? "Commission added to client price (10%):"
                      : "Platform fee (10%):"}
                  </span>
                  <p className="font-medium text-xs text-muted-foreground">
                    {b.pricingModel === "net_rate" ? "+" : "-"}
                    {fmtKsh(b.hostFee)}
                  </p>
                </div>
              )}
              {b.totalPrice && (
                <div className="col-span-2 border-t pt-1 mt-1">
                  <span className="text-muted-foreground text-xs">
                    Your payout:
                  </span>
                  <p className="font-semibold text-sm text-green-700">
                    {fmtKsh(b.totalPrice || 0)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function CalendarSyncPanel({ stayId }: { stayId: number }) {
  const utils = trpc.useUtils();
  const [addOpen, setAddOpen] = useState(false);
  const [platform, setPlatform] = useState("Airbnb");
  const [icalUrl, setIcalUrl] = useState("");
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  const { data: syncs = [], isLoading } = trpc.stays.getCalendarSyncs.useQuery({
    stayId,
  });

  const getExportUrl = trpc.stays.getCalendarExportUrl.useMutation({
    onSuccess: d => setExportUrl(d.url),
    onError: e => toast.error(e.message),
  });

  const addSync = trpc.stays.addCalendarSync.useMutation({
    onSuccess: () => {
      toast.success("Calendar connected");
      setIcalUrl("");
      setAddOpen(false);
      utils.stays.getCalendarSyncs.invalidate({ stayId });
    },
    onError: e => toast.error(e.message),
  });

  const removeSync = trpc.stays.removeCalendarSync.useMutation({
    onSuccess: () => {
      toast.success("Removed");
      utils.stays.getCalendarSyncs.invalidate({ stayId });
    },
    onError: e => toast.error(e.message),
  });

  const syncNow = trpc.stays.syncCalendar.useMutation({
    onSuccess: d =>
      toast.success(
        `Synced — ${d.totalBlocked} dates blocked${d.errors?.length ? `. Errors: ${d.errors.join(", ")}` : ""}`
      ),
    onError: e => toast.error(e.message),
  });

  const copyUrl = () => {
    if (exportUrl) {
      navigator.clipboard.writeText(exportUrl);
      toast.success("URL copied!");
    }
  };

  return (
    <div className="mt-3 border-t pt-3 space-y-3">
      {/* Export URL */}
      <div>
        <p className="text-xs font-semibold text-muted-foreground mb-1">
          Your iCal Export URL
        </p>
        {exportUrl ? (
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={exportUrl}
              className="flex-1 text-xs bg-muted rounded px-2 py-1.5 font-mono truncate border"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2"
              onClick={copyUrl}
            >
              <Copy className="w-3 h-3" />
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => getExportUrl.mutate({ stayId })}
            disabled={getExportUrl.isPending}
          >
            <Download className="w-3 h-3 mr-1" />
            {getExportUrl.isPending ? "Generating..." : "Generate Export URL"}
          </Button>
        )}
        <p className="text-xs text-muted-foreground mt-1">
          Paste this URL into Airbnb, Booking.com, or VRBO to export your
          bookings.
        </p>
      </div>

      {/* Connected Platforms */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-xs font-semibold text-muted-foreground">
            Connected Calendars ({(syncs as any[]).length})
          </p>
          {(syncs as any[]).length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 text-xs px-2"
              onClick={() => syncNow.mutate({ stayId })}
              disabled={syncNow.isPending}
            >
              <RefreshCw
                className={`w-3 h-3 mr-1 ${syncNow.isPending ? "animate-spin" : ""}`}
              />
              Sync All
            </Button>
          )}
        </div>
        {isLoading && (
          <p className="text-xs text-muted-foreground">Loading...</p>
        )}
        {(syncs as any[]).length === 0 && !isLoading && (
          <p className="text-xs text-muted-foreground">
            No external calendars connected yet.
          </p>
        )}
        <div className="space-y-1.5">
          {(syncs as any[]).map((sync: any) => (
            <div
              key={sync.id}
              className="flex items-center gap-2 bg-muted/50 rounded px-2 py-1.5"
            >
              <Globe className="w-3 h-3 text-accent flex-shrink-0" />
              <span className="text-xs font-medium">{sync.platform}</span>
              <span className="text-xs text-muted-foreground truncate flex-1">
                {sync.icalUrl}
              </span>
              {sync.lastSyncedAt && (
                <span className="text-xs text-muted-foreground flex-shrink-0">
                  synced {new Date(sync.lastSyncedAt).toLocaleDateString()}
                </span>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0 text-destructive flex-shrink-0"
                onClick={() => removeSync.mutate({ id: sync.id })}
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Add Calendar */}
      {addOpen ? (
        <div className="space-y-2 bg-muted/30 rounded p-3">
          <p className="text-xs font-semibold">Add External Calendar</p>
          <select
            value={platform}
            onChange={e => setPlatform(e.target.value)}
            className="w-full text-xs border rounded px-2 py-1.5 bg-background"
          >
            {PLATFORMS.map(p => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <Input
            placeholder="https://www.airbnb.com/calendar/ical/..."
            value={icalUrl}
            onChange={e => setIcalUrl(e.target.value)}
            className="h-8 text-xs"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              className="h-7 text-xs flex-1"
              onClick={() => addSync.mutate({ stayId, platform, icalUrl })}
              disabled={!icalUrl || addSync.isPending}
            >
              {addSync.isPending ? "Connecting..." : "Connect"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => setAddOpen(true)}
        >
          <Plus className="w-3 h-3 mr-1" />
          Import External Calendar
        </Button>
      )}
    </div>
  );
}

function HostMatchSection({
  matchingRequests,
  myOffers,
  hostStays,
  hostRides,
  onOfferSubmitted,
}: {
  matchingRequests: any[];
  myOffers: any[];
  hostStays: any[];
  hostRides: any[];
  onOfferSubmitted: () => void;
}) {
  const [offerModal, setOfferModal] = useState<{
    request: any;
    listing: any;
  } | null>(null);
  const [offerForm, setOfferForm] = useState({
    message: "",
    extras: "",
    estimatedResponseTime: "",
    offerExpiresHours: 24,
  });

  const OFFER_CONTACT_PATTERN =
    /(\b\d{7,}\b|@|https?:\/\/|www\.|\.com\b|\.ke\b|wa\.me|whatsapp)/i;

  const submitOffer = trpc.affixMatch.submitOffer.useMutation({
    onSuccess: () => {
      toast.success("Offer submitted! The client will be notified.");
      setOfferModal(null);
      setOfferForm({
        message: "",
        extras: "",
        estimatedResponseTime: "",
        offerExpiresHours: 24,
      });
      onOfferSubmitted();
    },
    onError: e => toast.error(e.message ?? "Failed to submit offer"),
  });

  const withdrawOffer = trpc.affixMatch.withdrawOffer.useMutation({
    onSuccess: () => {
      toast.success("Offer withdrawn");
      onOfferSubmitted();
    },
    onError: e => toast.error(e.message),
  });

  const offeredRequestIds = new Set(myOffers.map((o: any) => o.requestId));

  const locMatch = (
    listingLoc: string | undefined,
    reqLoc: string | undefined
  ) => {
    if (!reqLoc) return true;
    if (!listingLoc) return false;
    const a = listingLoc.toLowerCase(),
      b = reqLoc.toLowerCase();
    return a.includes(b) || b.includes(a);
  };

  const getMatchingListings = (req: any) => {
    const budgetMax = req.budgetMax ? parseFloat(String(req.budgetMax)) : null;
    const budgetMin = req.budgetMin ? parseFloat(String(req.budgetMin)) : null;
    if (req.type === "stay") {
      return hostStays.filter((s: any) => {
        if (!locMatch(s.location, req.location)) return false;
        const price = parseFloat(String(s.pricePerNight));
        if (budgetMax && price > budgetMax) return false;
        if (budgetMin && price < budgetMin) return false;
        if (
          req.numberOfGuests &&
          s.maxGuests &&
          s.maxGuests < req.numberOfGuests
        )
          return false;
        if (
          req.numberOfBedrooms != null &&
          s.bedrooms != null &&
          s.bedrooms !== req.numberOfBedrooms &&
          !(s.bedrooms >= req.numberOfBedrooms)
        )
          return false;
        return true;
      });
    }
    return hostRides.filter((r: any) => {
      if (!locMatch(r.location, req.location)) return false;
      const price = parseFloat(String(r.pricePerDay));
      if (budgetMax && price > budgetMax) return false;
      if (budgetMin && price < budgetMin) return false;
      if (req.withDriver && !r.withDriverAvailable) return false;
      if (
        req.vehicleType &&
        r.vehicleType &&
        r.vehicleType.toLowerCase() !== req.vehicleType.toLowerCase()
      )
        return false;
      return true;
    });
  };

  return (
    <div className="space-y-6">
      {/* My submitted offers */}
      {myOffers.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            My Submitted Offers
          </h3>
          <div className="space-y-2">
            {myOffers.map((offer: any) => (
              <Card
                key={offer.id}
                className="p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm">
                      {offer.requestLocation ||
                        (offer.requestType === "stay"
                          ? "Stay Request"
                          : "Ride Request")}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${offer.status === "accepted" ? "bg-green-100 text-green-700" : offer.status === "rejected" ? "bg-red-100 text-red-600" : offer.status === "withdrawn" ? "bg-gray-100 text-gray-500" : "bg-blue-100 text-blue-700"}`}
                    >
                      {offer.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Your offer:{" "}
                    <strong className="text-foreground">
                      {ksh(parseFloat(String(offer.offeredPrice)))}
                    </strong>
                  </p>
                </div>
                {offer.status === "pending" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-shrink-0 text-xs"
                    onClick={() => withdrawOffer.mutate({ offerId: offer.id })}
                    disabled={withdrawOffer.isPending}
                  >
                    Withdraw
                  </Button>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Matching requests to bid on */}
      <div>
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
          Requests Matching Your Listings{" "}
          {matchingRequests.length > 0 && `(${matchingRequests.length})`}
        </h3>
        {matchingRequests.length === 0 ? (
          <Card className="p-10 text-center text-muted-foreground">
            <Sparkles className="w-8 h-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No matching client requests right now.</p>
            <p className="text-xs mt-1">
              When clients post requests matching your listings, they'll appear
              here.
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {matchingRequests.map((req: any) => {
              const alreadyBid = offeredRequestIds.has(req.id);
              const matchingListings = getMatchingListings(req);
              return (
                <Card
                  key={req.id}
                  className={`p-4 ${alreadyBid ? "opacity-60 border-green-300 bg-green-50/20" : "hover:border-accent/40 hover:shadow-md"} transition-all`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {req.type === "stay" ? (
                          <Home className="w-4 h-4 text-accent flex-shrink-0" />
                        ) : (
                          <Car className="w-4 h-4 text-accent flex-shrink-0" />
                        )}
                        <span className="font-semibold text-sm">
                          {req.location ||
                            (req.type === "stay"
                              ? "Stay Request"
                              : "Ride Request")}
                        </span>
                        {alreadyBid && (
                          <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-medium">
                            Offer Submitted
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        {req.checkIn && (
                          <span>
                            {new Date(req.checkIn).toLocaleDateString("en-KE", {
                              day: "numeric",
                              month: "short",
                            })}{" "}
                            →{" "}
                            {req.checkOut
                              ? new Date(req.checkOut).toLocaleDateString(
                                  "en-KE",
                                  { day: "numeric", month: "short" }
                                )
                              : "?"}
                          </span>
                        )}
                        {req.preferredCheckInTime && (
                          <span>· Check-in {req.preferredCheckInTime}</span>
                        )}
                        {req.checkOutTime && (
                          <span>· Check-out {req.checkOutTime}</span>
                        )}
                        {req.rideStartDate && (
                          <span>
                            {new Date(req.rideStartDate).toLocaleDateString(
                              "en-KE",
                              { day: "numeric", month: "short" }
                            )}{" "}
                            →{" "}
                            {req.rideEndDate
                              ? new Date(req.rideEndDate).toLocaleDateString(
                                  "en-KE",
                                  { day: "numeric", month: "short" }
                                )
                              : "?"}
                          </span>
                        )}
                        {req.pickupTime && (
                          <span>· Pickup {req.pickupTime}</span>
                        )}
                        {req.numberOfGuests && (
                          <span>
                            · {req.numberOfGuests} guest
                            {req.numberOfGuests > 1 ? "s" : ""}
                          </span>
                        )}
                        {req.numberOfBedrooms != null && (
                          <span>
                            ·{" "}
                            {req.numberOfBedrooms === 0
                              ? "Studio"
                              : `${req.numberOfBedrooms} bed${req.numberOfBedrooms > 1 ? "rooms" : "room"}`}
                          </span>
                        )}
                        {req.numberOfDays && (
                          <span>· {req.numberOfDays} days</span>
                        )}
                        {req.vehicleType && <span>· {req.vehicleType}</span>}
                        {req.withDriver ? <span>· With driver</span> : null}
                        {req.budgetMax && (
                          <span>
                            · Budget:{" "}
                            <strong className="text-foreground">
                              {ksh(parseFloat(String(req.budgetMax)))}
                            </strong>
                          </span>
                        )}
                      </div>
                      {req.notes && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {req.notes}
                        </p>
                      )}
                    </div>
                    {!alreadyBid && matchingListings.length > 0 && (
                      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                        {matchingListings.length > 1 && (
                          <select
                            className="text-xs border border-border rounded-md px-2 py-1 bg-background w-36"
                            defaultValue=""
                            onChange={e => {
                              const listing = matchingListings.find(
                                (l: any) => String(l.id) === e.target.value
                              );
                              if (listing) {
                                setOfferModal({ request: req, listing });
                                setOfferForm({
                                  message: "",
                                  extras: "",
                                  estimatedResponseTime: "",
                                  offerExpiresHours: 24,
                                });
                              }
                            }}
                          >
                            <option value="" disabled>
                              Select listing…
                            </option>
                            {matchingListings.map((l: any) => (
                              <option key={l.id} value={l.id}>
                                {l.title}
                              </option>
                            ))}
                          </select>
                        )}
                        <Button
                          size="sm"
                          className="bg-accent text-white"
                          onClick={() => {
                            setOfferModal({
                              request: req,
                              listing: matchingListings[0],
                            });
                            setOfferForm({
                              message: "",
                              extras: "",
                              estimatedResponseTime: "",
                              offerExpiresHours: 24,
                            });
                          }}
                        >
                          Submit Offer
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Offer submission modal */}
      {offerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Submit Your Offer</h3>
              <button
                onClick={() => setOfferModal(null)}
                className="p-1 hover:bg-muted rounded"
              >
                <span className="text-xl leading-none">×</span>
              </button>
            </div>

            <div className="p-3 bg-muted/40 rounded-lg text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                Listing: {offerModal.listing.title}
              </p>
              <p>{offerModal.listing.location}</p>
            </div>

            <div className="p-3 bg-accent/5 border border-accent/20 rounded-lg">
              <p className="text-xs text-muted-foreground mb-0.5">
                Offer price (from your listing)
              </p>
              <p className="text-lg font-bold text-accent">
                {offerModal.request.type === "stay"
                  ? `${ksh(offerModal.listing.pricePerNight ?? 0)}/night`
                  : `${ksh(offerModal.listing.pricePerDay ?? 0)}/day`}
              </p>
              {offerModal.request.budgetMax && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Client budget: up to{" "}
                  {ksh(parseFloat(String(offerModal.request.budgetMax)))}
                </p>
              )}
            </div>

            <div>
              <Label>Message to Client</Label>
              <textarea
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px] resize-none focus:outline-none focus:ring-2 focus:ring-accent/30"
                placeholder="Tell the client why they should choose you…"
                value={offerForm.message}
                onChange={e =>
                  setOfferForm(f => ({ ...f, message: e.target.value }))
                }
              />
              <p className="text-xs text-muted-foreground mt-0.5">
                Do not include phone numbers, emails, or links.
              </p>
            </div>

            <div>
              <Label>Extras / Perks Included</Label>
              <Input
                className="mt-1"
                placeholder="e.g. Free airport pickup, breakfast included"
                value={offerForm.extras}
                onChange={e =>
                  setOfferForm(f => ({ ...f, extras: e.target.value }))
                }
              />
            </div>

            <div>
              <Label>Estimated Response / Availability</Label>
              <Input
                className="mt-1"
                placeholder="e.g. Available immediately, can confirm in 1hr"
                value={offerForm.estimatedResponseTime}
                onChange={e =>
                  setOfferForm(f => ({
                    ...f,
                    estimatedResponseTime: e.target.value,
                  }))
                }
              />
            </div>

            <div>
              <Label>Offer Valid For</Label>
              <select
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
                value={offerForm.offerExpiresHours}
                onChange={e =>
                  setOfferForm(f => ({
                    ...f,
                    offerExpiresHours: Number(e.target.value),
                  }))
                }
              >
                <option value={2}>2 hours</option>
                <option value={6}>6 hours</option>
                <option value={12}>12 hours</option>
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
              </select>
              <p className="text-xs text-muted-foreground mt-0.5">
                Client will be reminded to pay before your offer expires.
              </p>
            </div>

            <Button
              className="w-full bg-accent text-white"
              disabled={submitOffer.isPending}
              onClick={() => {
                if (
                  offerForm.message &&
                  OFFER_CONTACT_PATTERN.test(offerForm.message)
                ) {
                  toast.error(
                    "Message must not contain phone numbers, emails, or links. Contact details are shared only after booking."
                  );
                  return;
                }
                if (
                  offerForm.extras &&
                  OFFER_CONTACT_PATTERN.test(offerForm.extras)
                ) {
                  toast.error(
                    "Extras must not contain phone numbers, emails, or links."
                  );
                  return;
                }
                submitOffer.mutate({
                  requestId: offerModal.request.id,
                  listingId: offerModal.listing.id,
                  listingType: offerModal.request.type,
                  message: offerForm.message || undefined,
                  extras: offerForm.extras || undefined,
                  estimatedResponseTime:
                    offerForm.estimatedResponseTime || undefined,
                  offerExpiresHours: offerForm.offerExpiresHours,
                });
              }}
            >
              {submitOffer.isPending ? "Submitting…" : "Submit Offer"}
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function HostDashboard() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState("bookings");
  const [showPublishReviewDialog, setShowPublishReviewDialog] = useState(false);
  const [highlightBookingId, setHighlightBookingId] = useState<number | null>(
    null
  );

  // Deep link from an email button — e.g. /host?bookingId=123 — opens that
  // exact booking in the Bookings tab instead of just the generic dashboard.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("bookingId");
    if (id && !Number.isNaN(Number(id))) {
      setActiveTab("bookings");
      setHighlightBookingId(Number(id));
    }
  }, []);

  // Stay form
  const [stayForm, setStayForm] = useState({
    title: "",
    description: "",
    locationRoad: "",
    locationArea: "",
    locationCity: "",
    pricePerNight: "",
    minimumBookingDays: "",
    weeklyDiscountPercent: "",
    monthlyDiscountPercent: "",
    maxGuests: "2",
    bedrooms: "",
    bathrooms: "",
    selectedAmenities: [] as string[],
    photos: [] as string[],
    lat: null as number | null,
    lng: null as number | null,
  });
  const [airbnbUrl, setAirbnbUrl] = useState("");
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState<Record<string, boolean>>({});
  // Editing an existing (possibly admin-created, incomplete) listing reuses this
  // same Add Stay/Add Ride form instead of a separate, thinner edit form.
  const [editingStayId, setEditingStayId] = useState<number | null>(null);
  const [editingRideId, setEditingRideId] = useState<number | null>(null);
  // Wallet state
  const [walletPanel, setWalletPanel] = useState<
    "none" | "withdraw" | "escrow" | "analytics" | "payout-settings"
  >("none");
  const [withdrawMethod, setWithdrawMethod] = useState<"bank" | "mpesa">(
    "mpesa"
  );
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [bankDetails, setBankDetails] = useState({
    bankName: "",
    accountName: "",
    accountNumber: "",
  });
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [payoutForm, setPayoutForm] = useState({
    method: "mpesa" as "bank" | "mpesa",
    mpesaPhone: "",
    bankName: "",
    accountName: "",
    accountNumber: "",
  });
  // Ride form
  const [rideForm, setRideForm] = useState({
    title: "",
    description: "",
    vehicleType: "Small Car",
    make: "",
    model: "",
    year: String(new Date().getFullYear()),
    numberOfSeats: "",
    pricePerDay: "",
    minimumBookingDays: "",
    weeklyDiscountPercent: "",
    monthlyDiscountPercent: "",
    locationRoad: "",
    locationArea: "",
    locationCity: "",
    selectedFeatures: [] as string[],
    withDriverAvailable: false,
    withDriverPrice: "",
    photos: [] as string[],
    lat: null as number | null,
    lng: null as number | null,
  });
  const [listingDraftsReady, setListingDraftsReady] = useState(false);

  useEffect(() => {
    try {
      const stayDraft = JSON.parse(localStorage.getItem("affix-host-stay-draft-v1") || "null");
      const rideDraft = JSON.parse(localStorage.getItem("affix-host-ride-draft-v1") || "null");
      if (stayDraft) setStayForm(current => ({ ...current, ...stayDraft }));
      if (rideDraft) setRideForm(current => ({ ...current, ...rideDraft }));
      if (stayDraft || rideDraft) toast.info("Your unfinished listing draft was restored.");
    } catch {
      localStorage.removeItem("affix-host-stay-draft-v1");
      localStorage.removeItem("affix-host-ride-draft-v1");
    }
    setListingDraftsReady(true);
  }, []);

  useEffect(() => {
    if (!listingDraftsReady || activeTab !== "add-stay" || editingStayId !== null) return;
    const timer = window.setTimeout(() => {
      if (stayForm.title || stayForm.description || stayForm.photos.length) localStorage.setItem("affix-host-stay-draft-v1", JSON.stringify(stayForm));
      else localStorage.removeItem("affix-host-stay-draft-v1");
    }, 500);
    return () => window.clearTimeout(timer);
  }, [listingDraftsReady, activeTab, editingStayId, stayForm]);

  useEffect(() => {
    if (!listingDraftsReady || activeTab !== "add-ride" || editingRideId !== null) return;
    const timer = window.setTimeout(() => {
      if (rideForm.title || rideForm.description || rideForm.photos.length) localStorage.setItem("affix-host-ride-draft-v1", JSON.stringify(rideForm));
      else localStorage.removeItem("affix-host-ride-draft-v1");
    }, 500);
    return () => window.clearTimeout(timer);
  }, [listingDraftsReady, activeTab, editingRideId, rideForm]);

  const utils = trpc.useUtils();

  const { data: bookingsRaw = [] } = trpc.bookings.getHostBookings.useQuery();
  const { data: hostStaysRaw = [] } = trpc.stays.getHostStays.useQuery();
  const { data: hostRidesRaw = [] } = trpc.rides.getHostRides.useQuery();
  const { data: matchingRequests = [], refetch: refetchMatchingRequests } =
    trpc.affixMatch.getMatchingRequests.useQuery();
  const { data: myOffers = [], refetch: refetchMyOffers } =
    trpc.affixMatch.getMyOffers.useQuery();
  const { data: notifsRaw = [] } = trpc.user.getNotifications.useQuery();
  const { data: wallet } = trpc.hostProfile.getWallet.useQuery(undefined, {
    enabled: activeTab === "wallet",
  });
  const { data: escrowHistoryRaw = [] } =
    trpc.hostProfile.getEscrowHistory.useQuery(undefined, {
      enabled: activeTab === "wallet",
    });
  const { data: heldEscrowRaw = [] } =
    trpc.hostProfile.getHeldEscrowDetails.useQuery(undefined, {
      enabled: activeTab === "wallet",
    });
  const { data: analytics } = trpc.hostProfile.getEarningsAnalytics.useQuery(
    undefined,
    { enabled: activeTab === "wallet" }
  );
  const { data: withdrawalsRaw = [] } =
    trpc.hostProfile.getWithdrawalRequests.useQuery(undefined, {
      enabled: activeTab === "wallet",
    });
  const escrowHistory = escrowHistoryRaw as any[];
  const heldEscrow = heldEscrowRaw as any[];
  const withdrawals = withdrawalsRaw as any[];

  const bookings = bookingsRaw as Booking[];
  const stays = hostStaysRaw as any[];
  const rides = hostRidesRaw as any[];
  const notifs = notifsRaw as any[];
  const unreadCount = notifs.filter((n: any) => !n.isRead).length;

  const isApprovalWindowExpired = (b: Booking) => {
    const expired = approvalWindowExpired(b.approvalRemainingMs);
    if (expired !== null) return expired;
    const createdAt = (b as any).createdAt
      ? new Date(
          (b as any).createdAt instanceof Date
            ? (b as any).createdAt
            : String((b as any).createdAt)
        ).getTime()
      : Date.now();
    return Date.now() > createdAt + HOST_APPROVAL_WINDOW_MS;
  };

  const pendingBookings = bookings.filter(
    b => b.status === "pending_host_approval" && !isApprovalWindowExpired(b)
  );

  const fmtDate = (d: any): string => {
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
  const fmtKsh = (v: any): string => {
    try {
      const n = parseFloat(String(v));
      return isNaN(n)
        ? "—"
        : `KSh ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    } catch {
      return "—";
    }
  };

  const approveBooking = trpc.bookings.approveBooking.useMutation({
    onSuccess: () => {
      toast.success("Booking approved — client notified");
      utils.bookings.getHostBookings.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const declineBooking = trpc.bookings.declineBooking.useMutation({
    onSuccess: () => {
      toast.success("Booking declined");
      utils.bookings.getHostBookings.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const { data: responseStats } = trpc.bookings.getHostResponseStats.useQuery(
    undefined,
    { enabled: activeTab === "bookings" }
  );

  const requestWithdrawal = trpc.hostProfile.requestWithdrawal.useMutation({
    onSuccess: () => {
      toast.success(
        "Withdrawal request submitted! We'll process it within 24–48 hours."
      );
      setWalletPanel("none");
      setWithdrawAmount("");
      setBankDetails({ bankName: "", accountName: "", accountNumber: "" });
      setMpesaPhone("");
      utils.hostProfile.getWallet.invalidate();
      utils.hostProfile.getWithdrawalRequests.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const { data: hostProfile } = trpc.hostProfile.get.useQuery(undefined, {
    enabled: activeTab === "wallet",
  });
  const updateProfile = trpc.hostProfile.update.useMutation({
    onSuccess: () => {
      toast.success("Payout account saved!");
      setWalletPanel("none");
      utils.hostProfile.get.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const markAllRead = trpc.user.markAllNotificationsRead.useMutation({
    onSuccess: () => utils.user.getNotifications.invalidate(),
  });
  const markRead = trpc.user.markNotificationRead.useMutation({
    onSuccess: () => utils.user.getNotifications.invalidate(),
  });

  const importFromAirbnb = trpc.stays.importFromAirbnb.useMutation({
    onSuccess: data => {
      const filled: string[] = [];
      setStayForm(f => ({
        ...f,
        ...(data.title ? (filled.push("title"), { title: data.title }) : {}),
        ...(data.description
          ? (filled.push("description"), { description: data.description })
          : {}),
        ...(data.location
          ? (filled.push("location"), { location: data.location })
          : {}),
        ...(data.pricePerNight
          ? (filled.push("price"), { pricePerNight: data.pricePerNight })
          : {}),
        ...(data.maxGuests
          ? (filled.push("guests"), { maxGuests: String(data.maxGuests) })
          : {}),
        ...(data.amenities.length
          ? (filled.push("amenities"), { selectedAmenities: data.amenities })
          : {}),
        ...(data.photos.length
          ? (filled.push("photos"), { photos: data.photos })
          : {}),
      }));
      setAirbnbUrl("");
      setImportSummary(
        `Imported: ${filled.join(", ")}. Review and adjust before publishing.`
      );
      toast.success(
        `Airbnb listing imported — ${data.photos.length} photos, ${data.amenities.length} amenities`
      );
    },
    onError: e => toast.error(e.message),
  });

  const createStay = trpc.stays.create.useMutation({
    onSuccess: () => {
      localStorage.removeItem("affix-host-stay-draft-v1");
      utils.stays.getHostStays.invalidate();
      setStayForm({
        title: "",
        description: "",
        locationRoad: "",
        locationArea: "",
        locationCity: "",
        pricePerNight: "",
        minimumBookingDays: "",
        weeklyDiscountPercent: "",
        monthlyDiscountPercent: "",
        maxGuests: "2",
        bedrooms: "",
        bathrooms: "",
        selectedAmenities: [],
        photos: [],
        lat: null,
        lng: null,
      } as any);
      setImportSummary(null);
      setShowPublishReviewDialog(true);
    },
    onError: e => toast.error(e.message),
  });
  const updateStay = trpc.stays.update.useMutation({
    onSuccess: res => {
      utils.stays.getHostStays.invalidate();
      toast.success(
        res.activated ? "Listing completed and published!" : "Listing saved!"
      );
      setEditingStayId(null);
      setActiveTab("listings");
    },
    onError: e => toast.error(e.message),
  });
  const deleteStay = trpc.stays.deleteMyStay.useMutation({
    onSuccess: () => {
      toast.success("Stay deleted");
      utils.stays.getHostStays.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const updateRide = trpc.rides.update.useMutation({
    onSuccess: res => {
      utils.rides.getHostRides.invalidate();
      toast.success(
        res.activated ? "Listing completed and published!" : "Listing saved!"
      );
      setEditingRideId(null);
      setActiveTab("listings");
    },
    onError: e => toast.error(e.message),
  });
  const deleteRide = trpc.rides.deleteMyRide.useMutation({
    onSuccess: () => {
      toast.success("Ride deleted");
      utils.rides.getHostRides.invalidate();
    },
    onError: e => toast.error(e.message),
  });

  const createRide = trpc.rides.create.useMutation({
    onSuccess: () => {
      localStorage.removeItem("affix-host-ride-draft-v1");
      utils.rides.getHostRides.invalidate();
      setRideForm({
        title: "",
        description: "",
        vehicleType: "Small Car",
        make: "",
        model: "",
        year: String(new Date().getFullYear()),
        numberOfSeats: "",
        pricePerDay: "",
        minimumBookingDays: "",
        weeklyDiscountPercent: "",
        monthlyDiscountPercent: "",
        locationRoad: "",
        locationArea: "",
        locationCity: "",
        selectedFeatures: [],
        withDriverAvailable: false,
        withDriverPrice: "",
        photos: [],
        lat: null,
        lng: null,
      } as any);
      setShowPublishReviewDialog(true);
    },
    onError: e => toast.error(e.message),
  });

  const handleCreateStay = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !stayForm.title ||
      !stayForm.pricePerNight ||
      !Number.isInteger(Number(stayForm.minimumBookingDays)) ||
      Number(stayForm.minimumBookingDays) < 1
    ) {
      toast.error("Fill required fields");
      return;
    }
    if (
      !stayForm.locationRoad ||
      !stayForm.locationArea ||
      !stayForm.locationCity
    ) {
      toast.error("All three location fields are required (Road, Area, City)");
      return;
    }
    const location = `${stayForm.locationRoad.trim()}, ${stayForm.locationArea.trim()}, ${stayForm.locationCity.trim()}`;
    const price = parseFloat(stayForm.pricePerNight);
    const payload = {
      title: stayForm.title,
      description: stayForm.description,
      location,
      pricePerNight: price,
      minimumBookingDays: Number(stayForm.minimumBookingDays),
      weeklyDiscountPercent: stayForm.weeklyDiscountPercent
        ? parseFloat(stayForm.weeklyDiscountPercent)
        : undefined,
      monthlyDiscountPercent: stayForm.monthlyDiscountPercent
        ? parseFloat(stayForm.monthlyDiscountPercent)
        : undefined,
      maxGuests: parseInt(stayForm.maxGuests) || 2,
      bedrooms: stayForm.bedrooms ? parseInt(stayForm.bedrooms) : undefined,
      bathrooms: stayForm.bathrooms ? parseInt(stayForm.bathrooms) : undefined,
      amenities: stayForm.selectedAmenities,
      photos: stayForm.photos,
      latitude: stayForm.lat ?? undefined,
      longitude: stayForm.lng ?? undefined,
    };
    if (editingStayId)
      updateStay.mutate({ id: editingStayId, ...payload, status: "active" } as any);
    else createStay.mutate(payload as any);
  };

  // Completing an admin-created (or any existing) draft reuses this exact
  // Add Stay form — pre-filled — instead of a separate, thinner edit form.
  const startEditStay = (s: any) => {
    const parts = String(s.location ?? "")
      .split(",")
      .map((p: string) => p.trim());
    setStayForm({
      title: s.title ?? "",
      description: s.description ?? "",
      locationRoad: parts[0] ?? "",
      locationArea: parts[1] ?? "",
      locationCity: parts[2] ?? "",
      pricePerNight: s.pricePerNight != null ? String(s.pricePerNight) : "",
      minimumBookingDays:
        s.minimumBookingDays != null ? String(s.minimumBookingDays) : "",
      weeklyDiscountPercent: s.weeklyDiscountPercent
        ? String(s.weeklyDiscountPercent)
        : "",
      monthlyDiscountPercent: s.monthlyDiscountPercent
        ? String(s.monthlyDiscountPercent)
        : "",
      maxGuests: s.maxGuests != null ? String(s.maxGuests) : "2",
      bedrooms: s.bedrooms != null ? String(s.bedrooms) : "",
      bathrooms: s.bathrooms != null ? String(s.bathrooms) : "",
      selectedAmenities: Array.isArray(s.amenities) ? s.amenities : [],
      photos: Array.isArray(s.photos) ? s.photos : [],
      lat: s.latitude != null ? Number(s.latitude) : null,
      lng: s.longitude != null ? Number(s.longitude) : null,
    } as any);
    setEditingStayId(s.id);
    setActiveTab("add-stay");
  };

  const handleCreateRide = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !rideForm.title ||
      !rideForm.pricePerDay ||
      !Number.isInteger(Number(rideForm.minimumBookingDays)) ||
      Number(rideForm.minimumBookingDays) < 1
    ) {
      toast.error("Fill required fields");
      return;
    }
    if (
      !rideForm.locationRoad ||
      !rideForm.locationArea ||
      !rideForm.locationCity
    ) {
      toast.error("All three location fields are required (Road, Area, City)");
      return;
    }
    const rideLocation = `${rideForm.locationRoad.trim()}, ${rideForm.locationArea.trim()}, ${rideForm.locationCity.trim()}`;
    const price = parseFloat(rideForm.pricePerDay);
    const payload = {
      title: rideForm.title,
      description: rideForm.description,
      vehicleType: rideForm.vehicleType,
      make: rideForm.make || undefined,
      model: rideForm.model || undefined,
      year: rideForm.year ? parseInt(rideForm.year) : undefined,
      numberOfSeats: rideForm.numberOfSeats
        ? parseInt(rideForm.numberOfSeats)
        : undefined,
      location: rideLocation,
      pricePerDay: price,
      minimumBookingDays: Number(rideForm.minimumBookingDays),
      weeklyDiscountPercent: rideForm.weeklyDiscountPercent
        ? parseFloat(rideForm.weeklyDiscountPercent)
        : undefined,
      monthlyDiscountPercent: rideForm.monthlyDiscountPercent
        ? parseFloat(rideForm.monthlyDiscountPercent)
        : undefined,
      withDriverAvailable: rideForm.withDriverAvailable,
      withDriverPrice:
        rideForm.withDriverAvailable && rideForm.withDriverPrice
          ? parseFloat(rideForm.withDriverPrice)
          : undefined,
      features: rideForm.selectedFeatures,
      photos: rideForm.photos,
      latitude: rideForm.lat ?? undefined,
      longitude: rideForm.lng ?? undefined,
    };
    if (editingRideId)
      updateRide.mutate({ id: editingRideId, ...payload, status: "active" } as any);
    else createRide.mutate(payload as any);
  };

  // Completing an admin-created (or any existing) draft reuses this exact
  // Add Ride form — pre-filled — instead of a separate, thinner edit form.
  const startEditRide = (r: any) => {
    const parts = String(r.location ?? "")
      .split(",")
      .map((p: string) => p.trim());
    setRideForm({
      title: r.title ?? "",
      description: r.description ?? "",
      vehicleType: r.vehicleType ?? "Small Car",
      make: r.make ?? "",
      model: r.model ?? "",
      year: r.year != null ? String(r.year) : String(new Date().getFullYear()),
      numberOfSeats: r.numberOfSeats != null ? String(r.numberOfSeats) : "",
      pricePerDay: r.pricePerDay != null ? String(r.pricePerDay) : "",
      minimumBookingDays:
        r.minimumBookingDays != null ? String(r.minimumBookingDays) : "",
      weeklyDiscountPercent: r.weeklyDiscountPercent
        ? String(r.weeklyDiscountPercent)
        : "",
      monthlyDiscountPercent: r.monthlyDiscountPercent
        ? String(r.monthlyDiscountPercent)
        : "",
      locationRoad: parts[0] ?? "",
      locationArea: parts[1] ?? "",
      locationCity: parts[2] ?? "",
      selectedFeatures: Array.isArray(r.features) ? r.features : [],
      withDriverAvailable: !!r.withDriverAvailable,
      withDriverPrice:
        r.withDriverPrice != null ? String(r.withDriverPrice) : "",
      photos: Array.isArray(r.photos) ? r.photos : [],
      lat: r.latitude != null ? Number(r.latitude) : null,
      lng: r.longitude != null ? Number(r.longitude) : null,
    } as any);
    setEditingRideId(r.id);
    setActiveTab("add-ride");
  };

  // Deep link from an email button — e.g. /host?listingId=10&listingType=ride —
  // opens that exact listing's completion form instead of the generic dashboard.
  const [handledListingDeepLink, setHandledListingDeepLink] = useState(false);
  useEffect(() => {
    if (handledListingDeepLink) return;
    const params = new URLSearchParams(window.location.search);
    const listingId = params.get("listingId");
    const listingType = params.get("listingType");
    if (!listingId || !listingType) return;
    if (listingType === "stay") {
      const match = stays.find((s: any) => s.id === Number(listingId));
      if (match) {
        startEditStay(match);
        setHandledListingDeepLink(true);
      }
    } else if (listingType === "ride") {
      const match = rides.find((r: any) => r.id === Number(listingId));
      if (match) {
        startEditRide(match);
        setHandledListingDeepLink(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stays, rides, handledListingDeepLink]);

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">
            Sign in to access your host dashboard
          </p>
          <a href="/login">
            <Button className="bg-accent text-white">Sign In</Button>
          </a>
        </div>
      </div>
    );
  }

  if (user.role !== "host" && user.role !== "admin") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="p-8 text-center max-w-md">
          <Home className="w-12 h-12 mx-auto mb-4 text-accent/40" />
          <h2 className="text-xl font-bold mb-2">Host Access Required</h2>
          <p className="text-muted-foreground mb-6">
            Switch to a host account to manage listings and bookings.
          </p>
          <a href="/settings">
            <Button className="bg-accent text-white">Upgrade to Host</Button>
          </a>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex overflow-x-hidden">
      {/* Publish Review Dialog */}
      {showPublishReviewDialog && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-background rounded-2xl p-8 max-w-md w-full text-center shadow-xl border border-accent/20">
            <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-accent" />
            </div>
            <h2 className="text-xl font-bold mb-2">Listing Submitted!</h2>
            <p className="text-muted-foreground text-sm mb-6">
              Thank you! Your listing is currently <strong>under review</strong>{" "}
              by the Affix team.
              <br />
              <br />
              It will go live once approved — you'll receive an email
              notification as soon as it's published. This usually takes less
              than 24 hours.
            </p>
            <Button
              className="w-full bg-accent text-white hover:bg-accent/90"
              onClick={() => {
                setShowPublishReviewDialog(false);
                setActiveTab("listings");
              }}
            >
              Go to My Listings
            </Button>
          </div>
        </div>
      )}
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 border-r bg-card sticky top-0 h-screen">
        <div className="p-6 border-b">
          <a href="/" className="flex items-center gap-2">
            <AffixLogoMark height={32} />
          </a>
          <div className="mt-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center overflow-hidden">
              {(user as any).profileImage ? (
                <img
                  src={(user as any).profileImage}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-bold text-accent text-sm">
                  {(user.name ?? "H")[0].toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <p className="font-semibold text-sm leading-tight">{user.name}</p>
              <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full font-semibold">
                Host
              </span>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {[
            {
              tab: "bookings",
              icon: <Calendar className="w-4 h-4" />,
              label: "Bookings",
              badge: pendingBookings.length,
            },
            {
              tab: "match",
              icon: <Sparkles className="w-4 h-4" />,
              label: "Affix Match",
              badge: (matchingRequests as any[]).length,
            },
            {
              tab: "listings",
              icon: <Home className="w-4 h-4" />,
              label: "My Listings",
            },
            {
              tab: "calendar",
              icon: <Calendar className="w-4 h-4" />,
              label: "Calendar",
            },
            {
              tab: "wallet",
              icon: <TrendingUp className="w-4 h-4" />,
              label: "Wallet",
            },
            {
              tab: "add-stay",
              icon: <Plus className="w-4 h-4" />,
              label: "Add Stay",
            },
            {
              tab: "add-ride",
              icon: <Car className="w-4 h-4" />,
              label: "Add Ride",
            },
            {
              tab: "notifications",
              icon: <Bell className="w-4 h-4" />,
              label: "Notifications",
              badge: unreadCount,
            },
          ].map(item => (
            <button
              key={item.tab}
              onClick={() => setActiveTab(item.tab)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.tab
                  ? "bg-accent text-white"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {item.icon}
              <span className="flex-1 text-left">{item.label}</span>
              {item.badge ? (
                <span
                  className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${activeTab === item.tab ? "bg-white/20 text-white" : "bg-accent text-white"}`}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}

          <div className="pt-3 border-t border-border mt-3">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold px-3 mb-2">
              Browse
            </p>
            {[
              {
                href: "/stays",
                icon: <Home className="w-4 h-4" />,
                label: "Stays",
              },
              {
                href: "/rides",
                icon: <Car className="w-4 h-4" />,
                label: "Rides",
              },
              {
                href: "/apparel",
                icon: <ShoppingBag className="w-4 h-4" />,
                label: "Royale Wear",
              },
              {
                href: "/dashboard",
                icon: <Users className="w-4 h-4" />,
                label: "My Dashboard",
              },
            ].map(link => (
              <a
                key={link.href}
                href={link.href}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                {link.icon}
                <span>{link.label}</span>
              </a>
            ))}
          </div>
        </nav>

        <div className="p-4 border-t space-y-1">
          <button
            onClick={() => setLocation("/settings")}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>
          <button
            onClick={() => {
              logout();
              setLocation("/");
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted-foreground hover:bg-muted hover:text-destructive transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        {/* Mobile top bar */}
        <div className="lg:hidden border-b bg-card px-4 py-3 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <a href="/">
              <AffixLogoMark height={28} />
            </a>
            <span className="text-xs font-semibold text-muted-foreground capitalize">
              {activeTab}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setLocation("/settings")}
            >
              <Settings className="w-4 h-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                logout();
                setLocation("/");
              }}
              className="text-muted-foreground"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Mobile browse quick-links */}
        <div className="lg:hidden flex items-center gap-2 px-4 py-2 border-b bg-muted/30 overflow-x-auto">
          <span className="text-xs text-muted-foreground flex-shrink-0 font-medium">
            Explore:
          </span>
          <a
            href="/stays"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Stays
          </a>
          <a
            href="/rides"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <Car className="w-3.5 h-3.5" />
            Rides
          </a>
          <a
            href="/apparel"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Royale Wear
          </a>
          <a
            href="/dashboard"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border text-xs font-medium hover:border-accent hover:text-accent transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            My Bookings
          </a>
        </div>

        <div className="p-4 lg:p-8 pb-24 lg:pb-8">
          {/* Stats row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {[
              {
                label: "Total Bookings",
                value: bookings.length,
                icon: <Calendar className="w-5 h-5 text-accent" />,
                tab: "bookings",
              },
              {
                label: "Pending Approval",
                value: pendingBookings.length,
                icon: <Clock className="w-5 h-5 text-yellow-500" />,
                tab: "bookings",
              },
              {
                label: "Stays Listed",
                value: stays.length,
                icon: <Home className="w-5 h-5 text-accent" />,
                tab: "listings",
              },
              {
                label: "Rides Listed",
                value: rides.length,
                icon: <Car className="w-5 h-5 text-accent" />,
                tab: "listings",
              },
            ].map(s => (
              <Card
                key={s.label}
                className="p-4 cursor-pointer hover:shadow-md hover:border-accent/40 transition-all"
                onClick={() => setActiveTab(s.tab)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="text-2xl font-bold mt-1">{s.value}</p>
                  </div>
                  {s.icon}
                </div>
              </Card>
            ))}
          </div>

          {/* Bookings */}
          {activeTab === "bookings" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">Bookings</h2>
                {responseStats && (
                  <div className="flex items-center gap-1.5 bg-card border rounded-full px-3 py-1.5">
                    <Clock className="w-3.5 h-3.5 text-accent" />
                    <span className="text-xs font-medium">
                      {responseStats.avgResponseMinutes == null
                        ? "No responses yet"
                        : responseStats.avgResponseMinutes < 60
                          ? `Avg response: ${responseStats.avgResponseMinutes}m`
                          : `Avg response: ${Math.round(responseStats.avgResponseMinutes / 60)}h`}
                    </span>
                  </div>
                )}
              </div>

              {pendingBookings.length > 0 && (
                <div className="mb-6">
                  <h3 className="text-sm font-semibold text-yellow-600 uppercase tracking-wide mb-3">
                    ⚡ Needs your action ({pendingBookings.length}) — respond
                    within 24 hours
                  </h3>
                  <div className="space-y-3">
                    {pendingBookings.map(b => (
                      <BookingCard
                        key={b.id}
                        b={b}
                        highlighted={highlightBookingId === b.id}
                        onAction={() =>
                          utils.bookings.getHostBookings.invalidate()
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                All Bookings
              </h3>
              {bookings.length === 0 ? (
                <Card className="p-12 text-center text-muted-foreground">
                  <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p>
                    No bookings yet. Create a listing to start receiving
                    bookings.
                  </p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {bookings.map(b => (
                    <BookingCard
                      key={b.id}
                      b={b}
                      highlighted={highlightBookingId === b.id}
                      onAction={() =>
                        utils.bookings.getHostBookings.invalidate()
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Affix Match */}
          {activeTab === "match" && (
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold">Affix Match</h2>
                  <p className="text-sm text-muted-foreground">
                    Client requests that match your listings
                  </p>
                </div>
              </div>

              <HostMatchSection
                matchingRequests={matchingRequests as any[]}
                myOffers={myOffers as any[]}
                hostStays={hostStaysRaw as any[]}
                hostRides={hostRidesRaw as any[]}
                onOfferSubmitted={() => {
                  refetchMatchingRequests();
                  refetchMyOffers();
                }}
              />
            </div>
          )}

          {/* Wallet */}
          {activeTab === "wallet" && (
            <div>
              <h2 className="text-2xl font-bold mb-6">Host Wallet</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                {/* Withdrawable Balance — the only amount you can actually pull out */}
                <Card
                  className={`p-5 cursor-pointer transition-all hover:shadow-md bg-gradient-to-br from-green-50 to-green-100/50 border-green-200 ${walletPanel === "withdraw" ? "ring-2 ring-green-400" : ""}`}
                  onClick={() =>
                    setWalletPanel(
                      walletPanel === "withdraw" ? "none" : "withdraw"
                    )
                  }
                >
                  <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-2">
                    Withdrawable
                  </p>
                  <p className="text-3xl font-bold text-green-800">
                    {ksh(wallet?.withdrawableBalance ?? 0)}
                  </p>
                  <p className="text-xs text-green-600 mt-2 font-medium">
                    → Click to withdraw
                  </p>
                </Card>

                {/* Pending Escrow — click to see details */}
                <Card
                  className={`p-5 cursor-pointer transition-all hover:shadow-md bg-gradient-to-br from-yellow-50 to-yellow-100/50 border-yellow-200 ${walletPanel === "escrow" ? "ring-2 ring-yellow-400" : ""}`}
                  onClick={() =>
                    setWalletPanel(walletPanel === "escrow" ? "none" : "escrow")
                  }
                >
                  <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wide mb-2">
                    Pending Escrow
                  </p>
                  <p className="text-3xl font-bold text-yellow-800">
                    {ksh(wallet?.pendingEscrow ?? 0)}
                  </p>
                  <p className="text-xs text-yellow-600 mt-2 font-medium">
                    → Click to see {heldEscrow.length} booking
                    {heldEscrow.length !== 1 ? "s" : ""}
                  </p>
                </Card>

                {/* Total Earnings — click for analytics */}
                <Card
                  className={`p-5 cursor-pointer transition-all hover:shadow-md bg-gradient-to-br from-accent/5 to-accent/10 border-accent/20 ${walletPanel === "analytics" ? "ring-2 ring-accent" : ""}`}
                  onClick={() =>
                    setWalletPanel(
                      walletPanel === "analytics" ? "none" : "analytics"
                    )
                  }
                >
                  <p className="text-xs font-semibold text-accent uppercase tracking-wide mb-2">
                    Total Earnings
                  </p>
                  <p className="text-3xl font-bold">
                    {ksh(wallet?.totalEarnings ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground mt-2 font-medium">
                    → Click for analytics
                  </p>
                </Card>
              </div>

              {/* Link Payout Account button */}
              <button
                onClick={() => {
                  if (hostProfile) {
                    setPayoutForm({
                      method:
                        (hostProfile.preferredPayoutMethod as
                          | "bank"
                          | "mpesa") ?? "mpesa",
                      mpesaPhone: hostProfile.mpesaPhone ?? "",
                      bankName: hostProfile.bankName ?? "",
                      accountName: hostProfile.accountName ?? "",
                      accountNumber: hostProfile.bankAccount ?? "",
                    });
                  }
                  setWalletPanel(
                    walletPanel === "payout-settings"
                      ? "none"
                      : "payout-settings"
                  );
                }}
                className={`w-full text-sm font-medium py-2.5 px-4 rounded-lg border-2 border-dashed transition-colors mb-4 flex items-center justify-center gap-2 ${walletPanel === "payout-settings" ? "border-accent bg-accent/5 text-accent" : "border-border text-muted-foreground hover:border-accent/50 hover:text-foreground"}`}
              >
                🔗{" "}
                {hostProfile?.mpesaPhone || hostProfile?.bankName
                  ? "Update Linked Payout Account"
                  : "Link Payout Account (M-Pesa / Bank)"}
              </button>

              {/* ── Withdrawal Panel ── */}
              {walletPanel === "withdraw" && (
                <Card className="p-6 border-green-200 bg-green-50/30 mb-4">
                  <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                    💸 Request Withdrawal
                  </h3>

                  {/* Method tabs */}
                  <div className="flex gap-2 mb-5">
                    {(["mpesa", "bank"] as const).map(m => (
                      <button
                        key={m}
                        onClick={() => setWithdrawMethod(m)}
                        className={`flex-1 py-2 rounded-lg text-sm font-semibold border-2 transition-all ${withdrawMethod === m ? "border-green-600 bg-green-600 text-white" : "border-border text-muted-foreground hover:border-green-300"}`}
                      >
                        {m === "mpesa" ? "📱 M-Pesa" : "🏦 Bank Transfer"}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <Label className="text-sm">
                        Amount (KSh){" "}
                        <span className="text-muted-foreground font-normal">
                          — min KSh 500, max{" "}
                          {ksh(wallet?.withdrawableBalance ?? 0)}
                        </span>
                      </Label>
                      <Input
                        type="number"
                        placeholder="e.g. 5000"
                        value={withdrawAmount}
                        onChange={e => setWithdrawAmount(e.target.value)}
                        className="mt-1"
                        min="500"
                        max={wallet?.withdrawableBalance ?? 0}
                      />
                    </div>

                    {withdrawMethod === "mpesa" ? (
                      <div>
                        <Label className="text-sm">M-Pesa Phone Number</Label>
                        <Input
                          placeholder="07XXXXXXXX or 01XXXXXXXX"
                          value={mpesaPhone}
                          onChange={e => setMpesaPhone(e.target.value)}
                          className="mt-1"
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          M-Pesa will be sent to this number within 24 hours.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <Label className="text-sm">Bank Name</Label>
                          <BankSelect
                            value={bankDetails.bankName}
                            onChange={v =>
                              setBankDetails(d => ({ ...d, bankName: v }))
                            }
                          />
                        </div>
                        <div>
                          <Label className="text-sm">Account Name</Label>
                          <Input
                            placeholder="Name on the account"
                            value={bankDetails.accountName}
                            onChange={e =>
                              setBankDetails(d => ({
                                ...d,
                                accountName: e.target.value,
                              }))
                            }
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label className="text-sm">Account Number</Label>
                          <Input
                            placeholder="Account number"
                            value={bankDetails.accountNumber}
                            onChange={e =>
                              setBankDetails(d => ({
                                ...d,
                                accountNumber: e.target.value,
                              }))
                            }
                            className="mt-1"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Bank transfers are processed within 24 hours.
                        </p>
                      </div>
                    )}

                    <Button
                      className="w-full bg-green-600 text-white hover:bg-green-700 mt-2"
                      disabled={
                        requestWithdrawal.isPending ||
                        !withdrawAmount ||
                        parseFloat(withdrawAmount) < 500
                      }
                      onClick={() => {
                        const amount = parseFloat(withdrawAmount);
                        if (!amount || amount < 500) {
                          toast.error("Minimum withdrawal is KSh 500");
                          return;
                        }
                        if (amount > (wallet?.withdrawableBalance ?? 0)) {
                          toast.error(
                            "Insufficient withdrawable balance — funds cleared in the last 24h are not yet withdrawable"
                          );
                          return;
                        }
                        if (withdrawMethod === "mpesa" && !mpesaPhone) {
                          toast.error("Enter M-Pesa number");
                          return;
                        }
                        if (
                          withdrawMethod === "bank" &&
                          (!bankDetails.bankName || !bankDetails.accountNumber)
                        ) {
                          toast.error("Enter bank details");
                          return;
                        }
                        requestWithdrawal.mutate({
                          amount,
                          method: withdrawMethod,
                          mpesaPhone,
                          ...bankDetails,
                        });
                      }}
                    >
                      {requestWithdrawal.isPending
                        ? "Submitting..."
                        : "Submit Withdrawal Request"}
                    </Button>
                  </div>

                  {/* Past withdrawals */}
                  {withdrawals.length > 0 && (
                    <div className="mt-5">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                        Past Requests
                      </p>
                      <div className="space-y-2">
                        {withdrawals.map((w: any) => (
                          <div
                            key={w.id}
                            className="flex items-center justify-between py-2 border-b text-sm"
                          >
                            <div>
                              <span className="font-medium">
                                {ksh(w.amount)}
                              </span>
                              <span className="text-muted-foreground ml-2">
                                {w.method === "mpesa" ? "M-Pesa" : "Bank"}
                              </span>
                            </div>
                            <div className="text-right">
                              <span
                                className={`text-xs px-2 py-0.5 rounded-full font-semibold ${w.status === "completed" ? "bg-green-100 text-green-700" : w.status === "rejected" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}
                              >
                                {w.status}
                              </span>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {new Date(w.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* ── Link Payout Account Panel ── */}
              {walletPanel === "payout-settings" && (
                <Card className="p-6 border-blue-200 bg-blue-50/20 mb-4">
                  <h3 className="font-semibold text-lg mb-1 flex items-center gap-2">
                    🔗 Link Payout Account
                  </h3>
                  <p className="text-xs text-muted-foreground mb-5">
                    Save your preferred payout method so it's pre-filled on
                    every withdrawal.
                  </p>

                  <div className="flex gap-2 mb-5">
                    {(["mpesa", "bank"] as const).map(m => (
                      <button
                        key={m}
                        onClick={() =>
                          setPayoutForm(f => ({ ...f, method: m }))
                        }
                        className={`flex-1 py-2 rounded-lg text-sm font-semibold border-2 transition-all ${payoutForm.method === m ? "border-accent bg-accent text-white" : "border-border text-muted-foreground hover:border-accent/50"}`}
                      >
                        {m === "mpesa" ? "📱 M-Pesa" : "🏦 Bank"}
                      </button>
                    ))}
                  </div>

                  {payoutForm.method === "mpesa" ? (
                    <div className="space-y-3">
                      <div>
                        <Label className="text-sm">M-Pesa Phone Number</Label>
                        <Input
                          placeholder="07XXXXXXXX or 01XXXXXXXX"
                          value={payoutForm.mpesaPhone}
                          onChange={e =>
                            setPayoutForm(f => ({
                              ...f,
                              mpesaPhone: e.target.value,
                            }))
                          }
                          className="mt-1"
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          Your M-Pesa number linked to this account.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <Label className="text-sm">Bank</Label>
                        <BankSelect
                          value={payoutForm.bankName}
                          onChange={v =>
                            setPayoutForm(f => ({ ...f, bankName: v }))
                          }
                        />
                      </div>
                      <div>
                        <Label className="text-sm">Account Name</Label>
                        <Input
                          placeholder="Name exactly as on the account"
                          value={payoutForm.accountName}
                          onChange={e =>
                            setPayoutForm(f => ({
                              ...f,
                              accountName: e.target.value,
                            }))
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label className="text-sm">Account Number</Label>
                        <Input
                          placeholder="Bank account number"
                          value={payoutForm.accountNumber}
                          onChange={e =>
                            setPayoutForm(f => ({
                              ...f,
                              accountNumber: e.target.value,
                            }))
                          }
                          className="mt-1"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2 mt-5">
                    <Button
                      className="flex-1 bg-accent text-white hover:bg-accent/90"
                      disabled={updateProfile.isPending}
                      onClick={() => {
                        if (
                          payoutForm.method === "mpesa" &&
                          !payoutForm.mpesaPhone
                        ) {
                          toast.error("Enter your M-Pesa number");
                          return;
                        }
                        if (
                          payoutForm.method === "bank" &&
                          (!payoutForm.bankName || !payoutForm.accountNumber)
                        ) {
                          toast.error("Enter bank name and account number");
                          return;
                        }
                        updateProfile.mutate({
                          preferredPayoutMethod: payoutForm.method,
                          mpesaPhone:
                            payoutForm.method === "mpesa"
                              ? payoutForm.mpesaPhone
                              : undefined,
                          bankName:
                            payoutForm.method === "bank"
                              ? payoutForm.bankName
                              : undefined,
                          accountName:
                            payoutForm.method === "bank"
                              ? payoutForm.accountName
                              : undefined,
                          bankAccount:
                            payoutForm.method === "bank"
                              ? payoutForm.accountNumber
                              : undefined,
                        });
                      }}
                    >
                      {updateProfile.isPending
                        ? "Saving…"
                        : "Save Payout Account"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setWalletPanel("none")}
                    >
                      Cancel
                    </Button>
                  </div>

                  {hostProfile &&
                    (hostProfile.mpesaPhone || hostProfile.bankName) && (
                      <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg text-xs text-green-800">
                        <p className="font-semibold mb-1">Currently linked:</p>
                        {hostProfile.preferredPayoutMethod === "mpesa" &&
                          hostProfile.mpesaPhone && (
                            <p>
                              📱 M-Pesa:{" "}
                              <strong>{hostProfile.mpesaPhone}</strong>
                            </p>
                          )}
                        {hostProfile.preferredPayoutMethod === "bank" &&
                          hostProfile.bankName && (
                            <p>
                              🏦 {hostProfile.bankName} —{" "}
                              {hostProfile.accountName} —{" "}
                              {hostProfile.bankAccount}
                            </p>
                          )}
                      </div>
                    )}
                </Card>
              )}

              {/* ── Pending Escrow Details Panel ── */}
              {walletPanel === "escrow" && (
                <Card className="p-6 border-yellow-200 bg-yellow-50/20 mb-4">
                  <h3 className="font-semibold text-lg mb-1">
                    Payments Held in Escrow
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    These payments are waiting for clients to confirm check-in.
                    After confirmation + 30-minute dispute window, they'll move
                    to your Available Balance.
                  </p>
                  {heldEscrow.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      No payments currently in escrow.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {heldEscrow.map((e: any) => {
                        const payout = parseFloat(e.amount ?? "0") * 0.9;
                        const bd = e.bookingDetails;
                        const checkinConfirmed = !!e.confirmationTime;
                        const releaseAt = checkinConfirmed
                          ? new Date(
                              new Date(e.confirmationTime).getTime() +
                                30 * 60 * 1000
                            )
                          : null;
                        const msLeft = releaseAt
                          ? Math.max(0, releaseAt.getTime() - Date.now())
                          : null;
                        return (
                          <div
                            key={e.id}
                            className="p-4 bg-white rounded-lg border border-yellow-200"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold text-sm">
                                  {bd?.type === "stay" ? "🏠" : "🚗"}{" "}
                                  {bd?.type?.toUpperCase() ?? "Booking"} #
                                  {e.bookingId}
                                </p>
                                {bd && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    {bd.startDate instanceof Date
                                      ? bd.startDate.toLocaleDateString()
                                      : String(bd.startDate).split("T")[0]}{" "}
                                    →{" "}
                                    {bd.endDate instanceof Date
                                      ? bd.endDate.toLocaleDateString()
                                      : String(bd.endDate).split("T")[0]}
                                  </p>
                                )}
                              </div>
                              <div className="text-right">
                                <p className="font-bold text-green-700">
                                  {ksh(payout)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  your payout (90%)
                                </p>
                              </div>
                            </div>
                            <div className="mt-2 text-xs">
                              {!checkinConfirmed ? (
                                <span className="text-yellow-700 bg-yellow-100 px-2 py-0.5 rounded-full">
                                  Waiting for client check-in
                                </span>
                              ) : msLeft !== null && msLeft > 0 ? (
                                <span className="text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                                  Dispute window: {Math.floor(msLeft / 60000)}:
                                  {String(
                                    Math.floor((msLeft % 60000) / 1000)
                                  ).padStart(2, "0")}{" "}
                                  left → releases{" "}
                                  {releaseAt!.toLocaleTimeString()}
                                </span>
                              ) : (
                                <span className="text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                                  Processing release...
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              )}

              {/* ── Earnings Analytics Panel ── */}
              {walletPanel === "analytics" && analytics && (
                <Card className="p-6 border-accent/20 mb-4">
                  <h3 className="font-semibold text-lg mb-4">
                    Earnings Analytics
                  </h3>

                  {/* Settled breakdown */}
                  <div className="grid grid-cols-3 gap-3 mb-5">
                    <div className="bg-muted/40 rounded-lg p-3 text-center">
                      <p className="text-xs text-muted-foreground mb-1">
                        Settled Stays
                      </p>
                      <p className="text-lg font-bold">
                        {ksh(analytics.settledStays)}
                      </p>
                      <p className="text-xs text-muted-foreground">🏠 stays</p>
                    </div>
                    <div className="bg-muted/40 rounded-lg p-3 text-center">
                      <p className="text-xs text-muted-foreground mb-1">
                        Settled Rides
                      </p>
                      <p className="text-lg font-bold">
                        {ksh(analytics.settledRides)}
                      </p>
                      <p className="text-xs text-muted-foreground">🚗 rides</p>
                    </div>
                    <div className="bg-yellow-50 rounded-lg p-3 text-center border border-yellow-100">
                      <p className="text-xs text-yellow-700 mb-1">In Escrow</p>
                      <p className="text-lg font-bold text-yellow-800">
                        {ksh(analytics.pendingTotal)}
                      </p>
                      <p className="text-xs text-yellow-600">
                        {analytics.pendingCount} booking
                        {analytics.pendingCount !== 1 ? "s" : ""}
                      </p>
                    </div>
                  </div>

                  {/* Monthly earnings */}
                  {analytics.monthlyData.length > 0 && (
                    <div className="mb-5">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                        Monthly Earnings (last 6 months)
                      </p>
                      <div className="space-y-2">
                        {analytics.monthlyData.map((m: any) => {
                          const max = Math.max(
                            ...analytics.monthlyData.map((x: any) => x.amount)
                          );
                          const pct = max > 0 ? (m.amount / max) * 100 : 0;
                          return (
                            <div
                              key={m.month}
                              className="flex items-center gap-3"
                            >
                              <span className="text-xs text-muted-foreground w-16 flex-shrink-0">
                                {m.month}
                              </span>
                              <div className="flex-1 bg-muted rounded-full h-5 relative overflow-hidden">
                                <div
                                  className="h-full bg-accent/70 rounded-full transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                                <span className="absolute right-2 top-0.5 text-xs font-medium">
                                  {ksh(m.amount)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Upcoming bookings */}
                  {analytics.upcomingBookings.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                        Upcoming Confirmed Bookings
                      </p>
                      <div className="space-y-2">
                        {analytics.upcomingBookings.map((b: any) => (
                          <div
                            key={b.id}
                            className="flex items-center justify-between py-2 border-b text-sm"
                          >
                            <div>
                              <span>
                                {b.type === "stay" ? "🏠" : "🚗"} Booking #
                                {b.id}
                              </span>
                              <span className="text-muted-foreground ml-2 text-xs">
                                {b.startDate} → {b.endDate}
                              </span>
                            </div>
                            <span className="font-semibold text-green-700">
                              {ksh(b.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {analytics.settledTotal === 0 &&
                    analytics.pendingTotal === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No earnings data yet. Get your first booking!
                      </p>
                    )}
                </Card>
              )}

              {/* How payouts work */}
              <Card className="p-4 bg-muted/30 border-dashed mb-5">
                <p className="text-sm font-semibold mb-1">How payouts work</p>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>
                    1. Client pays → funds held in <strong>escrow</strong>.
                  </p>
                  <p>
                    2. Client clicks <strong>Confirm Check-in</strong> upon
                    arrival.
                  </p>
                  <p>
                    3. After a <strong>30-minute dispute window</strong>, funds
                    move to your Available Balance.
                  </p>
                  <p>
                    4. Funds are <strong>immediately available</strong> for
                    withdrawal after escrow is released.
                  </p>
                  <p>
                    5. Platform retains a <strong>10% fee</strong> — your payout
                    is 90% of the base booking value.
                  </p>
                </div>
              </Card>

              {/* Transaction History */}
              <div>
                <h3 className="font-semibold mb-3">All Transactions</h3>
                {escrowHistory.length === 0 ? (
                  <Card className="p-8 text-center text-muted-foreground text-sm">
                    No transactions yet.
                  </Card>
                ) : (
                  <div className="space-y-2">
                    {escrowHistory.map((e: any) => (
                      <Card key={e.id} className="p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium">
                              {e.type === "booking" ? "🏠 Booking" : "📦 Order"}{" "}
                              #{e.bookingId ?? e.orderId}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(e.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold">
                              {ksh(parseFloat(e.amount) * 0.9)}
                            </p>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                                e.status === "released_to_host"
                                  ? "bg-green-100 text-green-700"
                                  : e.status === "held"
                                    ? "bg-yellow-100 text-yellow-700"
                                    : e.status === "disputed"
                                      ? "bg-red-100 text-red-700"
                                      : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {e.status.replace(/_/g, " ")}
                            </span>
                          </div>
                        </div>
                        {e.releaseTime && (
                          <p className="text-xs text-green-600 mt-1">
                            Released: {new Date(e.releaseTime).toLocaleString()}
                          </p>
                        )}
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Listings */}
          {activeTab === "listings" && (
            <div>
              <h2 className="text-2xl font-bold mb-6">My Listings</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Stays */}
                <div>
                  <h3 className="font-semibold mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Home className="w-4 h-4 text-accent" />
                      Stays ({stays.length})
                    </span>
                    {stays.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs px-2"
                        onClick={() => setActiveTab("add-stay")}
                      >
                        + Add Stay
                      </Button>
                    )}
                  </h3>
                  {stays.length === 0 ? (
                    <Card className="p-6 text-center text-muted-foreground text-sm">
                      <p>No stays yet.</p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        onClick={() => setActiveTab("add-stay")}
                      >
                        + Add Stay
                      </Button>
                    </Card>
                  ) : (
                    <div className="space-y-3">
                      {stays.map((s: any) => (
                        <Card key={s.id} className="p-4">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-lg bg-muted overflow-hidden flex-shrink-0">
                              {s.photos?.[0] ? (
                                <img
                                  src={imgProxy(s.photos[0])}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Home className="w-6 h-6 m-3 text-muted-foreground" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-sm truncate">
                                {s.title}
                              </p>
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {s.location}
                              </p>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <span className="text-sm font-semibold text-accent">
                                  {ksh(s.pricePerNight)}/night
                                </span>
                                {s.compareAtPrice && (
                                  <span className="text-xs text-muted-foreground line-through">
                                    {ksh(s.compareAtPrice)}
                                  </span>
                                )}
                                <span
                                  className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${s.status === "active" ? "bg-green-100 text-green-700" : s.status === "inactive" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}
                                >
                                  {s.status}
                                </span>
                              </div>
                              <ListingCompletion type="stay" listing={s} />
                              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-xs px-2"
                                  onClick={() => startEditStay(s)}
                                >
                                  ✏️ Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-xs px-2"
                                  onClick={() =>
                                    setCalendarOpen(prev => ({
                                      ...prev,
                                      [s.id]: !prev[s.id],
                                    }))
                                  }
                                >
                                  <Calendar className="w-3 h-3 mr-1" />
                                  {calendarOpen[s.id]
                                    ? "Hide Calendar"
                                    : "Availability"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-xs px-2"
                                  onClick={() =>
                                    setCalendarOpen(prev => ({
                                      ...prev,
                                      [`sync-${s.id}`]: !prev[`sync-${s.id}`],
                                    }))
                                  }
                                >
                                  <Globe className="w-3 h-3 mr-1" />
                                  Sync
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-xs px-2 text-destructive hover:bg-destructive hover:text-white border-destructive/30"
                                  onClick={() => {
                                    if (
                                      confirm(
                                        `Delete "${s.title}"? This cannot be undone.`
                                      )
                                    )
                                      deleteStay.mutate({ id: s.id });
                                  }}
                                >
                                  🗑 Delete
                                </Button>
                              </div>
                            </div>
                          </div>
                          {calendarOpen[s.id] && (
                            <StayCalendarPanel
                              stayId={s.id}
                              basePrice={parseFloat(s.pricePerNight)}
                            />
                          )}
                          {calendarOpen[`sync-${s.id}`] && (
                            <CalendarSyncPanel stayId={s.id} />
                          )}
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
                {/* Rides */}
                <div>
                  <h3 className="font-semibold mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Car className="w-4 h-4 text-accent" />
                      Rides ({rides.length})
                    </span>
                    {rides.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs px-2"
                        onClick={() => setActiveTab("add-ride")}
                      >
                        + Add Ride
                      </Button>
                    )}
                  </h3>
                  {rides.length === 0 ? (
                    <Card className="p-6 text-center text-muted-foreground text-sm">
                      <p>No rides yet.</p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        onClick={() => setActiveTab("add-ride")}
                      >
                        + Add Ride
                      </Button>
                    </Card>
                  ) : (
                    <div className="space-y-3">
                      {rides.map((r: any) => (
                        <Card key={r.id} className="p-4">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-lg bg-muted overflow-hidden flex-shrink-0">
                              {r.photos?.[0] ? (
                                <img
                                  src={imgProxy(r.photos[0])}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Car className="w-6 h-6 m-3 text-muted-foreground" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-sm truncate">
                                {r.title}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {r.make} {r.model} · {r.location}
                              </p>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                <span className="text-sm font-semibold text-accent">
                                  {ksh(r.pricePerDay)}/day
                                </span>
                                {r.compareAtPrice && (
                                  <span className="text-xs text-muted-foreground line-through">
                                    {ksh(r.compareAtPrice)}
                                  </span>
                                )}
                                {r.withDriverAvailable && (
                                  <span className="text-xs bg-accent/10 text-accent px-1.5 py-0.5 rounded-full font-semibold">
                                    + Driver
                                  </span>
                                )}
                                <span
                                  className={`text-xs px-1.5 py-0.5 rounded-full font-semibold ${r.status === "active" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}
                                >
                                  {r.status}
                                </span>
                              </div>
                              <ListingCompletion type="ride" listing={r} />
                              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-xs px-2"
                                  onClick={() => startEditRide(r)}
                                >
                                  ✏️ Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 text-xs px-2 text-destructive hover:bg-destructive hover:text-white border-destructive/30"
                                  onClick={() => {
                                    if (
                                      confirm(
                                        `Delete "${r.title}"? This cannot be undone.`
                                      )
                                    )
                                      deleteRide.mutate({ id: r.id });
                                  }}
                                >
                                  🗑 Delete
                                </Button>
                              </div>
                            </div>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Add Stay */}
          {activeTab === "add-stay" && (
            <div className="max-w-xl">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">
                  {editingStayId ? "Complete Stay Listing" : "Add Stay Listing"}
                </h2>
                {editingStayId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingStayId(null);
                      setActiveTab("listings");
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
              {editingStayId && (
                <p className="text-xs text-muted-foreground -mt-4 mb-5">
                  All fields below are required to publish this listing.
                </p>
              )}

              {/* Airbnb Import */}
              {!editingStayId && (
                <Card className="p-5 mb-5 border-2 border-dashed border-accent/40 bg-accent/5">
                  <div className="flex items-center gap-2 mb-3">
                    <Link className="w-4 h-4 text-accent" />
                    <span className="font-semibold text-sm">
                      Import from Airbnb
                    </span>
                    <span className="text-xs text-muted-foreground ml-auto">
                      Paste your listing URL to auto-fill the form
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="https://www.airbnb.com/rooms/12345678"
                      value={airbnbUrl}
                      onChange={e => setAirbnbUrl(e.target.value)}
                      className="text-sm"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="bg-accent text-white hover:bg-accent/90 flex-shrink-0 gap-1.5"
                      disabled={!airbnbUrl.trim() || importFromAirbnb.isPending}
                      onClick={() =>
                        importFromAirbnb.mutate({ url: airbnbUrl.trim() })
                      }
                    >
                      <Download className="w-4 h-4" />
                      {importFromAirbnb.isPending ? "Fetching…" : "Import"}
                    </Button>
                  </div>
                  {importSummary && (
                    <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2 mt-3">
                      ✓ {importSummary}
                    </p>
                  )}
                </Card>
              )}

              <Card className="p-6">
                <form onSubmit={handleCreateStay} className="space-y-4">
                  <div>
                    <Label>Title *</Label>
                    <Input
                      className="mt-1"
                      placeholder="Cozy Studio in Westlands"
                      value={stayForm.title}
                      onChange={e =>
                        setStayForm(f => ({ ...f, title: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <textarea
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                      placeholder="Describe your space…"
                      value={stayForm.description}
                      onChange={e =>
                        setStayForm(f => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Location *</Label>
                    <p className="text-xs text-muted-foreground mt-0.5 mb-2">
                      All three fields are required for accurate matching.
                    </p>
                    <div className="space-y-2">
                      <Input
                        className="mt-0"
                        placeholder="Road / Street *  e.g. Ndemi Road"
                        value={stayForm.locationRoad}
                        onChange={e =>
                          setStayForm(f => ({
                            ...f,
                            locationRoad: e.target.value,
                          }))
                        }
                        required
                      />
                      <Input
                        placeholder="Area / Neighbourhood *  e.g. Kilimani"
                        value={stayForm.locationArea}
                        onChange={e =>
                          setStayForm(f => ({
                            ...f,
                            locationArea: e.target.value,
                          }))
                        }
                        required
                      />
                      <Input
                        placeholder="City *  e.g. Nairobi"
                        value={stayForm.locationCity}
                        onChange={e =>
                          setStayForm(f => ({
                            ...f,
                            locationCity: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    {stayForm.locationRoad &&
                      stayForm.locationArea &&
                      stayForm.locationCity && (
                        <p className="text-xs text-accent mt-1">
                          📍 {stayForm.locationRoad}, {stayForm.locationArea},{" "}
                          {stayForm.locationCity}
                        </p>
                      )}
                  </div>
                  <div>
                    <Label>Payout / Night (KSh) *</Label>
                    <Input
                      className="mt-1"
                      type="number"
                      placeholder="e.g. 12000"
                      value={stayForm.pricePerNight}
                      onChange={e =>
                        setStayForm(f => ({
                          ...f,
                          pricePerNight: e.target.value,
                        }))
                      }
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      This is the payout amount. A 10% commission will be added to the client price.
                    </p>
                    <Label className="mt-2 block">
                      Minimum booking nights *
                    </Label>
                    <Input
                      required
                      aria-label="Minimum booking days"
                      type="number"
                      min="1"
                      max="365"
                      step="1"
                      value={stayForm.minimumBookingDays}
                      onChange={e =>
                        setStayForm(f => ({
                          ...f,
                          minimumBookingDays: e.target.value,
                        }))
                      }
                      placeholder="e.g. 2"
                    />
                  </div>
                  <div className="border rounded-lg p-4 space-y-3 bg-muted/20">
                    <p className="text-sm font-semibold">
                      Length-of-stay Discounts
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs">
                          Weekly Discount (7+ nights, %)
                        </Label>
                        <Input
                          className="mt-1"
                          type="number"
                          min="0"
                          max="80"
                          placeholder="e.g. 10"
                          value={stayForm.weeklyDiscountPercent}
                          onChange={e =>
                            setStayForm(f => ({
                              ...f,
                              weeklyDiscountPercent: e.target.value,
                            }))
                          }
                        />
                        {stayForm.weeklyDiscountPercent &&
                          stayForm.pricePerNight && (
                            <p className="text-xs text-accent mt-1">
                              7-night stay: KSh{" "}
                              {(
                                parseFloat(stayForm.pricePerNight) *
                                7 *
                                (1 -
                                  parseFloat(stayForm.weeklyDiscountPercent) /
                                    100)
                              ).toLocaleString()}
                            </p>
                          )}
                      </div>
                      <div>
                        <Label className="text-xs">
                          Monthly Discount (28+ nights, %)
                        </Label>
                        <Input
                          className="mt-1"
                          type="number"
                          min="0"
                          max="80"
                          placeholder="e.g. 20"
                          value={stayForm.monthlyDiscountPercent}
                          onChange={e =>
                            setStayForm(f => ({
                              ...f,
                              monthlyDiscountPercent: e.target.value,
                            }))
                          }
                        />
                        {stayForm.monthlyDiscountPercent &&
                          stayForm.pricePerNight && (
                            <p className="text-xs text-accent mt-1">
                              28-night stay: KSh{" "}
                              {(
                                parseFloat(stayForm.pricePerNight) *
                                28 *
                                (1 -
                                  parseFloat(stayForm.monthlyDiscountPercent) /
                                    100)
                              ).toLocaleString()}
                            </p>
                          )}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label>Max Guests</Label>
                      <Input
                        className="mt-1"
                        type="number"
                        value={stayForm.maxGuests}
                        onChange={e =>
                          setStayForm(f => ({
                            ...f,
                            maxGuests: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Bedrooms</Label>
                      <select
                        className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={stayForm.bedrooms}
                        onChange={e =>
                          setStayForm(f => ({ ...f, bedrooms: e.target.value }))
                        }
                      >
                        <option value="">—</option>
                        <option value="0">Studio</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                          <option key={n} value={n}>
                            {n} Bedroom{n > 1 ? "s" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Bathrooms</Label>
                      <Input
                        className="mt-1"
                        type="number"
                        min="0"
                        placeholder="e.g. 1"
                        value={stayForm.bathrooms}
                        onChange={e =>
                          setStayForm(f => ({
                            ...f,
                            bathrooms: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <Label className="mb-2 block">Amenities</Label>
                    <AmenityPicker
                      categories={AMENITY_CATEGORIES}
                      selected={stayForm.selectedAmenities}
                      onChange={v =>
                        setStayForm(f => ({ ...f, selectedAmenities: v }))
                      }
                    />
                  </div>
                  <ImageUploader
                    value={stayForm.photos}
                    onChange={photos => setStayForm(f => ({ ...f, photos }))}
                    maxImages={50}
                    label="Stay Photos"
                  />
                  <Button
                    type="submit"
                    className="w-full bg-accent text-white"
                    disabled={createStay.isPending || updateStay.isPending}
                  >
                    {createStay.isPending || updateStay.isPending
                      ? "Saving…"
                      : editingStayId
                        ? "Save & Publish"
                        : "Publish Stay"}
                  </Button>
                </form>
              </Card>
            </div>
          )}

          {/* Add Ride */}
          {activeTab === "add-ride" && (
            <div className="max-w-xl">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">
                  {editingRideId ? "Complete Ride Listing" : "Add Ride Listing"}
                </h2>
                {editingRideId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingRideId(null);
                      setActiveTab("listings");
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
              {editingRideId && (
                <p className="text-xs text-muted-foreground -mt-4 mb-5">
                  All fields below are required to publish this listing.
                </p>
              )}
              <Card className="p-6">
                <form onSubmit={handleCreateRide} className="space-y-4">
                  <div>
                    <Label>Title *</Label>
                    <Input
                      className="mt-1"
                      placeholder="Toyota RAV4 2022"
                      value={rideForm.title}
                      onChange={e =>
                        setRideForm(f => ({ ...f, title: e.target.value }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <textarea
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px]"
                      placeholder="Vehicle details…"
                      value={rideForm.description}
                      onChange={e =>
                        setRideForm(f => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label>Vehicle Type *</Label>
                    <select
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={rideForm.vehicleType}
                      onChange={e =>
                        setRideForm(f => ({
                          ...f,
                          vehicleType: e.target.value,
                        }))
                      }
                    >
                      <option value="Small Car">
                        Small Car — Demio, Vitz, Note
                      </option>
                      <option value="Sedan">
                        Sedan — Premio, Allion, Axela
                      </option>
                      <option value="Mini Van">
                        Mini Van — Hiace, Noah, Voxy
                      </option>
                      <option value="Luxury Van">
                        Luxury Van — Alphard, Vellfire
                      </option>
                      <option value="Mini SUV">
                        Mini SUV — Harrier, CX5, X-Trail, Rav4
                      </option>
                      <option value="SUV">SUV — Prado</option>
                      <option value="Luxury SUV">
                        Luxury SUV — V8, Range Rover, GLE, G-Wagon
                      </option>
                      <option value="4x4">4x4 — Ranger, Hilux, D-Max</option>
                      <option value="Bus">Bus — Rosa, Coaster</option>
                      <option value="Mini Bus">
                        Mini Bus — Matatu (14-seater)
                      </option>
                      <option value="Luxury">
                        Luxury — E-Class, S-Class, 7 Series
                      </option>
                      <option value="Tours and Safari">
                        Tours and Safari — Land Cruiser, Defender
                      </option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Make (Brand)</Label>
                      <Input
                        className="mt-1"
                        placeholder="e.g. Toyota"
                        value={rideForm.make}
                        onChange={e =>
                          setRideForm(f => ({ ...f, make: e.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Model</Label>
                      <Input
                        className="mt-1"
                        placeholder="e.g. Prado"
                        value={rideForm.model}
                        onChange={e =>
                          setRideForm(f => ({ ...f, model: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Year</Label>
                      <Input
                        className="mt-1"
                        type="number"
                        min="1990"
                        max={new Date().getFullYear() + 1}
                        placeholder="e.g. 2021"
                        value={rideForm.year}
                        onChange={e =>
                          setRideForm(f => ({ ...f, year: e.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <Label>Number of Seats</Label>
                      <Input
                        className="mt-1"
                        type="number"
                        min="1"
                        max="50"
                        placeholder="e.g. 5"
                        value={rideForm.numberOfSeats}
                        onChange={e =>
                          setRideForm(f => ({
                            ...f,
                            numberOfSeats: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Pickup Location *</Label>
                    <p className="text-xs text-muted-foreground mt-0.5 mb-2">
                      All three fields are required for accurate matching.
                    </p>
                    <div className="space-y-2">
                      <Input
                        placeholder="Road / Street *  e.g. Lumumba Drive"
                        value={rideForm.locationRoad}
                        onChange={e =>
                          setRideForm(f => ({
                            ...f,
                            locationRoad: e.target.value,
                          }))
                        }
                        required
                      />
                      <Input
                        placeholder="Area / Neighbourhood *  e.g. Roysambu"
                        value={rideForm.locationArea}
                        onChange={e =>
                          setRideForm(f => ({
                            ...f,
                            locationArea: e.target.value,
                          }))
                        }
                        required
                      />
                      <Input
                        placeholder="City *  e.g. Nairobi"
                        value={rideForm.locationCity}
                        onChange={e =>
                          setRideForm(f => ({
                            ...f,
                            locationCity: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    {rideForm.locationRoad &&
                      rideForm.locationArea &&
                      rideForm.locationCity && (
                        <p className="text-xs text-accent mt-1">
                          📍 {rideForm.locationRoad}, {rideForm.locationArea},{" "}
                          {rideForm.locationCity}
                        </p>
                      )}
                  </div>
                  <div>
                    <Label>Payout / Day (KSh) *</Label>
                    <Input
                      className="mt-1"
                      type="number"
                      placeholder="e.g. 18000"
                      value={rideForm.pricePerDay}
                      onChange={e =>
                        setRideForm(f => ({
                          ...f,
                          pricePerDay: e.target.value,
                        }))
                      }
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      This is the payout amount. A 10% commission will be added to the client price.
                    </p>
                    <Label className="mt-2 block">Minimum booking days *</Label>
                    <Input
                      required
                      aria-label="Minimum booking days"
                      type="number"
                      min="1"
                      max="365"
                      step="1"
                      value={rideForm.minimumBookingDays}
                      onChange={e =>
                        setRideForm(f => ({
                          ...f,
                          minimumBookingDays: e.target.value,
                        }))
                      }
                      placeholder="e.g. 2"
                    />
                  </div>
                  <div className="border rounded-lg p-4 space-y-3 bg-muted/20">
                    <p className="text-sm font-semibold">
                      Length-of-rental Discounts
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs">
                          Weekly Discount (7+ days, %)
                        </Label>
                        <Input
                          className="mt-1"
                          type="number"
                          min="0"
                          max="80"
                          placeholder="e.g. 10"
                          value={rideForm.weeklyDiscountPercent}
                          onChange={e =>
                            setRideForm(f => ({
                              ...f,
                              weeklyDiscountPercent: e.target.value,
                            }))
                          }
                        />
                        {rideForm.weeklyDiscountPercent &&
                          rideForm.pricePerDay && (
                            <p className="text-xs text-accent mt-1">
                              7-day rental: KSh{" "}
                              {(
                                parseFloat(rideForm.pricePerDay) *
                                7 *
                                (1 -
                                  parseFloat(rideForm.weeklyDiscountPercent) /
                                    100)
                              ).toLocaleString()}
                            </p>
                          )}
                      </div>
                      <div>
                        <Label className="text-xs">
                          Monthly Discount (28+ days, %)
                        </Label>
                        <Input
                          className="mt-1"
                          type="number"
                          min="0"
                          max="80"
                          placeholder="e.g. 20"
                          value={rideForm.monthlyDiscountPercent}
                          onChange={e =>
                            setRideForm(f => ({
                              ...f,
                              monthlyDiscountPercent: e.target.value,
                            }))
                          }
                        />
                        {rideForm.monthlyDiscountPercent &&
                          rideForm.pricePerDay && (
                            <p className="text-xs text-accent mt-1">
                              28-day rental: KSh{" "}
                              {(
                                parseFloat(rideForm.pricePerDay) *
                                28 *
                                (1 -
                                  parseFloat(rideForm.monthlyDiscountPercent) /
                                    100)
                              ).toLocaleString()}
                            </p>
                          )}
                      </div>
                    </div>
                  </div>
                  {/* Driver availability */}
                  <div className="border rounded-lg p-4 space-y-3 bg-muted/30">
                    <div className="flex items-center justify-between">
                      <div>
                        <Label className="font-semibold">
                          Driver Available
                        </Label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Can customers rent this vehicle with a driver?
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setRideForm(f => ({
                            ...f,
                            withDriverAvailable: !f.withDriverAvailable,
                            withDriverPrice: "",
                          }))
                        }
                        className={`relative w-11 h-6 rounded-full transition-colors ${rideForm.withDriverAvailable ? "bg-accent" : "bg-muted-foreground/30"}`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${rideForm.withDriverAvailable ? "translate-x-5" : ""}`}
                        />
                      </button>
                    </div>
                    {rideForm.withDriverAvailable && (
                      <div>
                        <Label>Extra Price with Driver (KSh/day)</Label>
                        <Input
                          className="mt-1"
                          type="number"
                          placeholder="e.g. 5000"
                          value={rideForm.withDriverPrice}
                          onChange={e =>
                            setRideForm(f => ({
                              ...f,
                              withDriverPrice: e.target.value,
                            }))
                          }
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <Label className="mb-2 block">Vehicle Features</Label>
                    <AmenityPicker
                      categories={VEHICLE_FEATURE_CATEGORIES}
                      selected={rideForm.selectedFeatures}
                      onChange={v =>
                        setRideForm(f => ({ ...f, selectedFeatures: v }))
                      }
                    />
                  </div>
                  <ImageUploader
                    value={rideForm.photos}
                    onChange={photos => setRideForm(f => ({ ...f, photos }))}
                    maxImages={50}
                    label="Vehicle Photos"
                  />
                  <Button
                    type="submit"
                    className="w-full bg-accent text-white"
                    disabled={createRide.isPending || updateRide.isPending}
                  >
                    {createRide.isPending || updateRide.isPending
                      ? "Saving…"
                      : editingRideId
                        ? "Save & Publish"
                        : "Publish Ride"}
                  </Button>
                </form>
              </Card>
            </div>
          )}

          {/* Calendar */}
          {activeTab === "calendar" && (
            <div>
              <h2 className="text-2xl font-bold mb-2">Availability Calendar</h2>
              <p className="text-sm text-muted-foreground mb-6">
                Manage blocked and available dates for each of your listings.
              </p>
              {stays.length === 0 ? (
                <Card className="p-12 text-center">
                  <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p className="text-muted-foreground text-sm">
                    No stays listed yet. Add a listing first.
                  </p>
                  <Button
                    className="mt-4 bg-accent text-white"
                    onClick={() => setActiveTab("add-stay")}
                  >
                    Add a Stay
                  </Button>
                </Card>
              ) : (
                <div className="space-y-4">
                  {stays.map((s: any) => (
                    <Card key={s.id} className="overflow-hidden">
                      <div className="p-4 border-b flex items-center gap-3">
                        {s.photos?.[0] ? (
                          <img
                            src={s.photos[0]}
                            alt=""
                            className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                            <Home className="w-5 h-5 text-muted-foreground" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{s.title}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {s.location}
                          </p>
                        </div>
                        <span
                          className={`ml-auto text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${s.status === "active" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <div className="p-4">
                        <StayCalendarPanel
                          stayId={s.id}
                          basePrice={parseFloat(s.pricePerNight)}
                        />
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Notifications */}
          {activeTab === "notifications" && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">Notifications</h2>
                {unreadCount > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => markAllRead.mutate()}
                  >
                    Mark all as read
                  </Button>
                )}
              </div>
              {notifs.length === 0 ? (
                <Card className="p-12 text-center text-muted-foreground">
                  <Bell className="w-10 h-10 mx-auto mb-3 opacity-30" />
                  <p>No notifications yet.</p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {notifs.map((n: any) => {
                    const navTarget =
                      n.type === "match_request"
                        ? "match"
                        : [
                              "booking_request",
                              "stay_booking_new",
                              "ride_booking_new",
                              "booking_confirmed",
                              "booking_cancelled",
                              "booking_completed",
                            ].includes(n.type)
                          ? "bookings"
                          : [
                                "payment_received",
                                "commission_cleared",
                                "withdrawal_request",
                              ].includes(n.type)
                            ? "wallet"
                            : null;
                    return (
                      <Card
                        key={n.id}
                        className={`p-4 cursor-pointer transition-colors ${!n.isRead ? "border-accent/30 bg-accent/5" : ""} hover:shadow-md`}
                        onClick={() => {
                          if (!n.isRead)
                            markRead.mutate({ notificationId: n.id });
                          if (navTarget) setActiveTab(navTarget);
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${!n.isRead ? "bg-accent" : "bg-transparent"}`}
                          />
                          <div className="flex-1">
                            <p className="font-semibold text-sm">{n.title}</p>
                            {n.message && (
                              <p className="text-sm text-muted-foreground mt-0.5">
                                {n.message}
                              </p>
                            )}
                            <div className="flex items-center gap-2 mt-1">
                              <p className="text-xs text-muted-foreground">
                                {new Date(n.createdAt).toLocaleString()}
                              </p>
                              {navTarget && (
                                <span className="text-xs text-accent font-medium">
                                  →{" "}
                                  {navTarget === "match"
                                    ? "View Requests"
                                    : navTarget === "bookings"
                                      ? "View Bookings"
                                      : "View Wallet"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile Bottom Navigation ── */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-card border-t border-border flex items-stretch h-16 shadow-lg">
        {[
          {
            tab: "bookings",
            icon: <Calendar className="w-5 h-5" />,
            label: "Bookings",
            badge: pendingBookings.length,
          },
          {
            tab: "listings",
            icon: <Home className="w-5 h-5" />,
            label: "Listings",
          },
          {
            tab: "match",
            icon: <Sparkles className="w-5 h-5" />,
            label: "Match",
            badge: (matchingRequests as any[]).length,
          },
          {
            tab: "wallet",
            icon: <TrendingUp className="w-5 h-5" />,
            label: "Wallet",
          },
          {
            tab: "notifications",
            icon: <Bell className="w-5 h-5" />,
            label: "Alerts",
            badge: unreadCount,
          },
        ].map(item => (
          <button
            key={item.tab}
            onClick={() => setActiveTab(item.tab)}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 relative transition-colors ${
              activeTab === item.tab ? "text-accent" : "text-muted-foreground"
            }`}
          >
            <span className="relative">
              {item.icon}
              {(item.badge ?? 0) > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-accent text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
