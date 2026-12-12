import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import PremiumHeader from "@/components/PremiumHeader";
import { AffixLoader } from "@/components/AffixLogoMark";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Heart,
  Share2,
  ShoppingCart,
  Check,
  Ruler,
  X,
  Sparkles,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh, discountPct, imgProxy, imageVariant } from "@/lib/currency";
import { useSeo } from "@/lib/seo";
import { useAuth } from "@/_core/hooks/useAuth";
import { useFavorites } from "@/hooks/useFavorites";
import { isPosPickingActive, submitPosPickedItem } from "@/lib/posPicker";

const GLOBAL_SIZES_ADULT = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const GLOBAL_SIZES_KIDS = ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y", "12-13Y"];

const STANDARD_COLORS = [
  { name: "Black", hex: "#0A0A0A", light: false },
  { name: "White", hex: "#F5F5F5", light: true },
  { name: "Navy", hex: "#1B2A4A", light: false },
  { name: "Grey", hex: "#757575", light: false },
  { name: "Beige", hex: "#D4B896", light: true },
  { name: "Olive", hex: "#6B7C3F", light: false },
  { name: "Burgundy", hex: "#7C1F2E", light: false },
  { name: "Camel", hex: "#C19A6B", light: true },
  { name: "Red", hex: "#C0392B", light: false },
  { name: "Blue", hex: "#2980B9", light: false },
  { name: "Green", hex: "#27AE60", light: false },
  { name: "Pink", hex: "#E91E8C", light: false },
];

const WEIGHTS = [
  { value: "heavy", label: "Heavy", desc: "Standard weight fabric" },
  { value: "extra-heavy", label: "Extra Heavy", desc: "Premium thick fabric" },
] as const;
type Weight = (typeof WEIGHTS)[number]["value"];

export default function ApparelDetail() {
  const [, params] = useRoute("/apparel/:id");
  const productId = params?.id ? parseInt(params.id) : null;
  const trpcUtils = trpc.useUtils();

  const { isAuthenticated } = useAuth();
  const { data: codeData } = trpc.referral.getMyCode.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const { isFavorited, toggle: toggleFav } = useFavorites();
  const toggleFavorite = () => productId && toggleFav(productId);

  const handleShare = async () => {
    if (!productId) return;
    const base = `https://affixworld.com/apparel/${productId}`;
    const url = codeData?.code ? `${base}?ref=${codeData.code}` : base;
    const title =
      (product as any)?.name ?? "Check out this item on Royale Wear";
    const text = `${title} — Shop at Affix Royale Wear`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
      } catch {}
    } else {
      navigator.clipboard.writeText(url);
      toast.success("Link copied to clipboard!");
    }
  };

  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const [useCustomMeasurements, setUseCustomMeasurements] = useState(false);
  const [chest, setChest] = useState("");
  const [waist, setWaist] = useState("");
  const [hips, setHips] = useState("");
  const [length, setLength] = useState("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [customColor, setCustomColor] = useState("");
  const [weight, setWeight] = useState<Weight>("heavy");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [isAdded, setIsAdded] = useState(false);
  const [selectedComponentIds, setSelectedComponentIds] = useState<
    number[] | null
  >(null);

  const { data: product, isLoading } = trpc.apparel.getById.useQuery(
    { id: productId! },
    { enabled: !!productId, staleTime: 5 * 60 * 1000 }
  );

  const productPhotos = product
    ? Array.isArray((product as any).photos)
      ? ((product as any).photos as string[])
      : []
    : [];
  useSeo({
    title: product ? `${(product as any).name} — Royale Wear` : "Royale Wear",
    description: product
      ? `Shop ${(product as any).name} by Royale Wear. ${((product as any).description ?? "").slice(0, 120)} From ${ksh((product as any).price)}.`
      : undefined,
    keywords: product
      ? `${(product as any).name} Kenya, ${(product as any).category} Kenya, Royale Wear ${(product as any).category}, buy ${(product as any).name} online`
      : undefined,
    image: productPhotos[0] ? imgProxy(productPhotos[0]) : undefined,
    path: `/apparel/${productId}`,
    type: "product",
    schema: product
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: (product as any).name,
          description: (product as any).description ?? "",
          image: productPhotos[0] ? imgProxy(productPhotos[0]) : undefined,
          url: `https://affixworld.com/apparel/${productId}`,
          brand: { "@type": "Brand", name: "Royale Wear" },
          category: (product as any).category,
          offers: {
            "@type": "Offer",
            price: parseFloat(String((product as any).price)),
            priceCurrency: "KES",
            availability:
              ((product as any).inventory ?? 1) > 0
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock",
            seller: { "@type": "Organization", name: "Affix" },
          },
        }
      : null,
  });

  const { data: setComponents = [] } =
    trpc.apparel.getProductComponents.useQuery(
      { productId: productId! },
      { enabled: !!productId && !isLoading && (product as any)?.type === "set" }
    );

  const [, setLocation] = useLocation();

  const addToCartMutation = trpc.cart.addItem.useMutation({
    onMutate: () => {
      setIsAdded(true);
      toast.success("Added to cart!");
    },
    onSuccess: () => {
      void trpcUtils.cart.getItems.invalidate();
      setTimeout(() => setIsAdded(false), 2000);
    },
    onError: () => {
      setIsAdded(false);
      toast.error("Could not add this item. Please try again.");
    },
  });

  const buyNowMutation = trpc.cart.addItem.useMutation({
    onSuccess: () => setLocation("/checkout"),
    onError: () => toast.error("Could not process. Please try again."),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <AffixLoader label="Loading product…" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-display font-semibold mb-2">
            Product not found
          </h2>
          <p className="text-muted-foreground mb-6">
            The product you're looking for doesn't exist.
          </p>
          <a href="/apparel">
            <Button>Back to Royale Wear</Button>
          </a>
        </div>
      </div>
    );
  }

  const photos = Array.isArray(product.photos)
    ? (product.photos as string[])
    : [];
  const currentPhoto = photos[currentImageIndex] ?? "";
  const productSizes = Array.isArray(product.sizes)
    ? (product.sizes as string[])
    : [];
  const productColors = Array.isArray(product.colors)
    ? (product.colors as string[])
    : [];
  const isKids = (product as any).gender === "kids";
  const displaySizes =
    productSizes.length > 0
      ? productSizes
      : isKids
        ? GLOBAL_SIZES_KIDS
        : GLOBAL_SIZES_ADULT;
  const displayColors: { name: string; hex: string; light: boolean }[] =
    productColors.length > 0
      ? productColors.map(c => ({ name: c, hex: c, light: false }))
      : STANDARD_COLORS;
  const rawPrice = parseFloat(String(product.price));
  const discPctVal = (product as any).discountPercent
    ? parseFloat(String((product as any).discountPercent))
    : 0;
  const price = discPctVal > 0 ? rawPrice * (1 - discPctVal / 100) : rawPrice;

  const isSet = (product as any).type === "set";
  const allCompIds = (setComponents as any[]).map((c: any) => c.id);
  // selectedComponentIds=null means "all" (full set price), or an array of selected IDs
  const effectiveCompIds = selectedComponentIds ?? allCompIds;
  const allSelected = effectiveCompIds.length === allCompIds.length;
  const selectedComps = (setComponents as any[]).filter((c: any) =>
    effectiveCompIds.includes(c.id)
  );
  // Price: if full set selected use product price, else sum individual component prices
  const componentPrice = (() => {
    if (!isSet || allCompIds.length === 0) return price;
    if (allSelected) return price;
    const sum = selectedComps.reduce((acc: number, c: any) => {
      if (c.price == null) return acc;
      const disc = c.discountPercent
        ? parseFloat(String(c.discountPercent))
        : 0;
      return acc + parseFloat(String(c.price)) * (1 - disc / 100);
    }, 0);
    return sum > 0 ? sum : price;
  })();
  const displayPrice = isSet ? componentPrice : price;

  const buildCustomMeasurements = () => {
    const parts = [];
    if (chest) parts.push(`Chest: ${chest}cm`);
    if (waist) parts.push(`Waist: ${waist}cm`);
    if (hips) parts.push(`Hips: ${hips}cm`);
    if (length) parts.push(`Length: ${length}cm`);
    return parts.join(", ");
  };

  const buildCartPayload = () => {
    if (isSet && effectiveCompIds.length === 0) {
      toast.error("Please select at least one component");
      return null;
    }
    if (!useCustomMeasurements && !selectedSize) {
      toast.error("Please select a size or enter custom measurements");
      return null;
    }
    if (useCustomMeasurements && !chest && !waist && !hips && !length) {
      toast.error("Please enter at least one measurement");
      return null;
    }
    const effectiveColor = customColor.trim() || selectedColor;
    if (!effectiveColor) {
      toast.error("Please select or specify a colour");
      return null;
    }
    const customMeasurements = useCustomMeasurements
      ? buildCustomMeasurements()
      : undefined;
    const sizeValue = useCustomMeasurements ? "Custom" : selectedSize;
    const noteWithWeight = [
      `Weight: ${WEIGHTS.find(w => w.value === weight)?.label}`,
      notes.trim(),
    ]
      .filter(Boolean)
      .join(" | ");
    const compIds =
      isSet && allCompIds.length > 0 ? effectiveCompIds : undefined;
    const compLabel =
      isSet && allCompIds.length > 0
        ? allSelected
          ? "Full Set"
          : selectedComps.map((c: any) => c.name).join(" + ")
        : undefined;
    return {
      productId: product!.id,
      quantity,
      size: sizeValue,
      color: effectiveColor,
      price: displayPrice,
      name: product!.name,
      customMeasurements,
      notes: noteWithWeight || undefined,
      selectedComponentIds: compIds,
      selectedComponentsLabel: compLabel,
    };
  };

  const handleAddToCart = () => {
    const payload = buildCartPayload();
    if (!payload) return;
    addToCartMutation.mutate(payload);
  };

  const handleBuyNow = () => {
    const payload = buildCartPayload();
    if (!payload) return;
    buyNowMutation.mutate(payload);
  };

  const posPicking = isPosPickingActive();
  const handleAddItemToOfflineOrder = () => {
    const payload = buildCartPayload();
    if (!payload) return;
    submitPosPickedItem({
      productId: payload.productId,
      name: payload.selectedComponentsLabel
        ? `${payload.name} — ${payload.selectedComponentsLabel}`
        : payload.name,
      quantity: payload.quantity,
      size: payload.size,
      color: payload.color,
      price: payload.price,
    });
    toast.success(`${payload.name} added to the offline order`);
    setLocation("/admin");
  };

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />

      {/* Breadcrumb / back strip */}
      <div className="border-b bg-background">
        <div className="container flex items-center justify-between h-12">
          <a
            href="/apparel"
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Royale Wear</span>
          </a>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleFavorite}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title={
                productId && isFavorited(productId)
                  ? "Remove from favourites"
                  : "Save to favourites"
              }
            >
              <Heart
                className={`w-4 h-4 transition-colors ${productId && isFavorited(productId) ? "fill-red-500 text-red-500" : ""}`}
              />
            </button>
            <button
              onClick={handleShare}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Share"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="container py-8">
        <div className="grid lg:grid-cols-2 gap-10">
          {/* Images */}
          <div>
            <div className="relative bg-muted rounded-2xl overflow-hidden mb-4 h-[480px]">
              {currentPhoto ? (
                <img
                  src={imageVariant(currentPhoto, "lg")}
                  srcSet={`${imageVariant(currentPhoto, "md")} 800w, ${imageVariant(currentPhoto, "lg")} 1600w`}
                  sizes="(max-width: 1023px) 100vw, 50vw"
                  alt={product.name}
                  decoding="async"
                  fetchPriority="high"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                  <div className="w-20 h-20 rounded-full bg-accent/20 flex items-center justify-center">
                    <span className="text-4xl">👗</span>
                  </div>
                  <span className="text-sm text-muted-foreground font-medium uppercase tracking-wide">
                    {product.category}
                  </span>
                </div>
              )}

              {photos.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      setCurrentImageIndex(p =>
                        p === 0 ? photos.length - 1 : p - 1
                      )
                    }
                    className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-all"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() =>
                      setCurrentImageIndex(p => (p + 1) % photos.length)
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow transition-all"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/50 text-white px-3 py-1 rounded-full text-sm">
                    {currentImageIndex + 1} / {photos.length}
                  </div>
                </>
              )}
            </div>

            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-2">
                {photos.map((photo, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentImageIndex(idx)}
                    className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-colors ${
                      idx === currentImageIndex
                        ? "border-accent"
                        : "border-border"
                    }`}
                  >
                    <img
                      src={imageVariant(photo, "sm")}
                      alt={`${product.name} ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info & Purchase */}
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs text-accent font-bold uppercase tracking-widest">
                  {product.category}
                </span>
                {(product as any).type === "set" && (
                  <span className="flex items-center gap-1 bg-accent/10 text-accent text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
                    <Sparkles className="w-3 h-3" /> Complete Outfit
                  </span>
                )}
              </div>
              <h1 className="text-3xl font-display font-bold mt-1 mb-2">
                {product.name}
              </h1>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map(s => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${s <= 4 ? "fill-yellow-400 text-yellow-400" : "fill-muted text-muted"}`}
                    />
                  ))}
                  <span className="text-sm font-semibold ml-1">4.8</span>
                </div>
                <span className="text-sm text-muted-foreground">
                  (342 reviews)
                </span>
              </div>
            </div>

            <p className="text-muted-foreground leading-relaxed">
              {product.description}
            </p>

            {/* Build Your Selection — interactive for set products */}
            {isSet && (setComponents as any[]).length > 0 && (
              <div className="bg-accent/5 border border-accent/20 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-accent flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Build Your Selection
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedComponentIds(null)}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full transition-colors ${allSelected ? "bg-accent text-white" : "bg-muted text-muted-foreground hover:bg-accent/10"}`}
                  >
                    Full Set — {ksh(price)}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Select the pieces you want. Uncheck what you don't need.
                </p>
                <div className="space-y-2">
                  {(setComponents as any[]).map((comp: any) => {
                    const compRaw =
                      comp.price != null
                        ? parseFloat(String(comp.price))
                        : null;
                    const compDisc = comp.discountPercent
                      ? parseFloat(String(comp.discountPercent))
                      : 0;
                    const compFinal =
                      compRaw != null ? compRaw * (1 - compDisc / 100) : null;
                    const checked = effectiveCompIds.includes(comp.id);
                    return (
                      <label
                        key={comp.id}
                        className={`flex items-start gap-3 rounded-lg p-2.5 cursor-pointer transition-colors ${checked ? "bg-accent/10 border border-accent/30" : "bg-background border border-transparent hover:bg-muted/50"}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const current = effectiveCompIds;
                            const next = checked
                              ? current.filter(id => id !== comp.id)
                              : [...current, comp.id];
                            setSelectedComponentIds(
                              next.length === allCompIds.length ? null : next
                            );
                          }}
                          className="mt-0.5 accent-accent w-4 h-4 flex-shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">{comp.name}</p>
                            {compFinal != null && (
                              <span className="text-sm font-bold text-accent flex-shrink-0">
                                {ksh(compFinal)}
                              </span>
                            )}
                          </div>
                          {comp.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">
                              {comp.description}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {[comp.category, comp.gender, `×${comp.quantity}`]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
                {!allSelected && effectiveCompIds.length > 0 && (
                  <p className="text-xs font-medium text-accent">
                    Selected:{" "}
                    {selectedComps.map((c: any) => c.name).join(" + ")} —{" "}
                    {ksh(componentPrice)}
                  </p>
                )}
                {effectiveCompIds.length === 0 && (
                  <p className="text-xs text-destructive font-medium">
                    Please select at least one component.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1">
              {!isSet && (discPctVal > 0 || product.compareAtPrice) && (
                <div className="flex items-center gap-3">
                  <span className="line-through text-muted-foreground text-xl font-medium">
                    {ksh(rawPrice)}
                  </span>
                  <span className="bg-red-500 text-white text-sm px-2.5 py-0.5 rounded-full font-bold">
                    {discPctVal > 0
                      ? `${Math.round(discPctVal)}% OFF`
                      : `${discountPct(product.price, product.compareAtPrice)}% OFF`}
                  </span>
                </div>
              )}
              <div className="text-3xl font-display font-bold text-foreground">
                {ksh(displayPrice)}
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  incl. tax
                </span>
              </div>
              {isSet && !allSelected && effectiveCompIds.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Full set: {ksh(price)}
                </p>
              )}
            </div>

            {/* Colour Selector */}
            <div>
              <Label className="text-sm font-semibold mb-3 block">
                Colour
                {(customColor.trim() || selectedColor) && (
                  <span className="text-accent font-normal ml-1">
                    — {customColor.trim() || selectedColor}
                  </span>
                )}
              </Label>
              {/* Swatches */}
              <div className="flex gap-2 flex-wrap mb-3">
                {displayColors.map((c, ci) => (
                  <button
                    key={c.name}
                    onClick={() => {
                      setSelectedColor(c.name);
                      setCustomColor("");
                      if (photos.length > 1)
                        setCurrentImageIndex(Math.min(ci, photos.length - 1));
                    }}
                    title={c.name}
                    className={`relative w-9 h-9 rounded-full transition-all shadow-sm ${
                      selectedColor === c.name && !customColor.trim()
                        ? "ring-2 ring-accent ring-offset-2 scale-110"
                        : "ring-1 ring-border hover:scale-105"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {selectedColor === c.name && !customColor.trim() && (
                      <Check
                        className="w-3.5 h-3.5 absolute inset-0 m-auto"
                        style={{ color: c.light ? "#0A0A0A" : "#FFFFFF" }}
                      />
                    )}
                  </button>
                ))}
              </div>
              {/* Colour name label row */}
              <div className="flex gap-2 flex-wrap mb-3">
                {displayColors.map((c, ci) => (
                  <span
                    key={c.name}
                    className={`text-xs px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                      selectedColor === c.name && !customColor.trim()
                        ? "bg-accent text-white"
                        : "bg-muted text-muted-foreground hover:bg-accent/10"
                    }`}
                    onClick={() => {
                      setSelectedColor(c.name);
                      setCustomColor("");
                      if (photos.length > 1)
                        setCurrentImageIndex(Math.min(ci, photos.length - 1));
                    }}
                  >
                    {c.name}
                  </span>
                ))}
              </div>
              {/* Custom colour input */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder="Or type a custom colour (e.g. Teal, Rose Gold…)"
                    value={customColor}
                    onChange={e => {
                      setCustomColor(e.target.value);
                      if (e.target.value) setSelectedColor("");
                    }}
                    className="w-full h-9 px-3 text-sm border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                {customColor && (
                  <button
                    onClick={() => setCustomColor("")}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Size Selector */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <Label className="text-sm font-semibold">
                  Size{" "}
                  {selectedSize && !useCustomMeasurements && (
                    <span className="text-accent font-normal">
                      — {selectedSize}
                    </span>
                  )}
                  {useCustomMeasurements && (
                    <span className="text-accent font-normal">— Custom</span>
                  )}
                </Label>
                <button
                  onClick={() => {
                    setUseCustomMeasurements(!useCustomMeasurements);
                    setSelectedSize("");
                  }}
                  className="flex items-center gap-1.5 text-xs text-accent font-semibold hover:underline"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  {useCustomMeasurements
                    ? "Use standard sizes"
                    : "Custom measurements"}
                </button>
              </div>

              {!useCustomMeasurements ? (
                <div className="flex gap-2 flex-wrap">
                  {displaySizes.map(size => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`px-4 py-2 rounded-xl border-2 text-sm font-semibold transition-all ${
                        selectedSize === size
                          ? "border-accent bg-accent text-white"
                          : "border-border hover:border-accent text-foreground"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              ) : (
                <Card className="p-4 bg-muted/30 border-dashed">
                  <p className="text-xs text-muted-foreground mb-3">
                    Enter your measurements in centimetres (cm)
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs mb-1 block">Chest</Label>
                      <Input
                        placeholder="e.g. 95"
                        value={chest}
                        onChange={e => setChest(e.target.value)}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Waist</Label>
                      <Input
                        placeholder="e.g. 80"
                        value={waist}
                        onChange={e => setWaist(e.target.value)}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Hips</Label>
                      <Input
                        placeholder="e.g. 100"
                        value={hips}
                        onChange={e => setHips(e.target.value)}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">Length</Label>
                      <Input
                        placeholder="e.g. 70"
                        value={length}
                        onChange={e => setLength(e.target.value)}
                        className="h-9 text-sm"
                      />
                    </div>
                  </div>
                </Card>
              )}
            </div>

            {/* Weight Selector */}
            <div>
              <Label className="text-sm font-semibold mb-3 block">
                Fabric Weight{" "}
                <span className="text-accent font-normal">
                  — {WEIGHTS.find(w => w.value === weight)?.label}
                </span>
              </Label>
              <div className="grid grid-cols-2 gap-3">
                {WEIGHTS.map(w => (
                  <button
                    key={w.value}
                    onClick={() => setWeight(w.value)}
                    className={`p-3 rounded-xl border-2 text-left transition-all ${
                      weight === w.value
                        ? "border-accent bg-accent/5"
                        : "border-border hover:border-accent/50"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      {weight === w.value && (
                        <Check className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                      )}
                      <span
                        className={`text-sm font-semibold ${weight === w.value ? "text-accent" : ""}`}
                      >
                        {w.label}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{w.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity */}
            <div>
              <Label className="text-sm font-semibold mb-3 block">
                Quantity
              </Label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="w-9 h-9 rounded-lg border-2 border-border hover:border-accent flex items-center justify-center font-bold transition-colors"
                >
                  −
                </button>
                <span className="text-lg font-semibold w-8 text-center">
                  {quantity}
                </span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  className="w-9 h-9 rounded-lg border-2 border-border hover:border-accent flex items-center justify-center font-bold transition-colors"
                >
                  +
                </button>
              </div>
            </div>

            {/* Order Notes */}
            <div>
              <Label className="text-sm font-semibold mb-2 block">
                Order Notes{" "}
                <span className="text-muted-foreground font-normal">
                  (optional)
                </span>
              </Label>
              <Textarea
                placeholder="Any special requests, personalisation details, or instructions for your order..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={3}
                className="resize-none text-sm"
              />
            </div>

            {/* Add to Cart / Offline-order picking */}
            <div className="space-y-3 pt-2">
              {posPicking ? (
                <Button
                  onClick={handleAddItemToOfflineOrder}
                  className="w-full bg-accent hover:bg-accent/90 text-white"
                  size="lg"
                >
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  Add Item — {ksh(displayPrice * quantity)}
                </Button>
              ) : (
                <>
                  <Button
                    onClick={handleAddToCart}
                    disabled={addToCartMutation.isPending || isAdded}
                    className="w-full bg-accent hover:bg-accent/90 text-white"
                    size="lg"
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-5 h-5 mr-2" />
                        Added to Cart
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-5 h-5 mr-2" />
                        Add to Cart — {ksh(displayPrice * quantity)}
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full border-2 border-accent text-accent hover:bg-accent hover:text-white transition-colors"
                    size="lg"
                    onClick={handleBuyNow}
                    disabled={buyNowMutation.isPending}
                  >
                    {buyNowMutation.isPending
                      ? "Going to checkout…"
                      : "Buy Now"}
                  </Button>
                </>
              )}
            </div>

            {/* Product Details */}
            <Card className="p-5 bg-muted/20">
              <h3 className="font-semibold mb-3 text-sm">Product Details</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Category</span>
                  <span className="font-semibold">{product.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Material</span>
                  <span className="font-semibold">Premium Cotton Blend</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Care</span>
                  <span className="font-semibold">Machine Wash Cold</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="font-semibold text-green-600">
                    Free on orders KSh 21,000+
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
