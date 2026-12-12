import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "wouter";
import {
  ShoppingBag,
  Heart,
  ArrowRight,
  Filter,
  X,
  Star,
  User,
  Users,
  Sparkles,
  Package,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { AffixLoader } from "@/components/AffixLogoMark";
import PremiumHeader from "@/components/PremiumHeader";
import { ksh, discountPct, imgProxy, imageVariant } from "@/lib/currency";
import { useSeo } from "@/lib/seo";
import { useFavorites } from "@/hooks/useFavorites";
import { isPosPickingActive } from "@/lib/posPicker";
import { useIncrementalLoad } from "@/hooks/useIncrementalLoad";

const SAVED_FILTER = "__favorites__";

const PAGE_SIZE = 3;

type Gender = "all" | "male" | "female" | "kids";

const GENDER_TABS: { value: Gender; label: string; icon: React.ReactNode }[] = [
  { value: "all", label: "All", icon: <Users className="w-4 h-4" /> },
  { value: "male", label: "Men", icon: <User className="w-4 h-4" /> },
  { value: "female", label: "Women", icon: <User className="w-4 h-4" /> },
  { value: "kids", label: "Kids", icon: <User className="w-4 h-4" /> },
];

export default function Apparel() {
  const utils = trpc.useUtils();
  useSeo({
    title: "Royale Wear — Premium Fashion & Apparel Kenya",
    description:
      "Shop Royale Wear by Affix — premium hoodies, tops, outerwear, accessories and more. Delivered across Kenya. Free shipping on orders over KSh 21,000.",
    keywords:
      "Royale Wear Kenya, fashion apparel Nairobi, hoodies Kenya, streetwear Nairobi, premium clothing Kenya, Affix Royale Wear, buy clothes online Kenya",
    path: "/apparel",
  });
  const [gender, setGender] = useState<Gender>("all");
  const [filters, setFilters] = useState({
    category: "",
    minPrice: 0,
    maxPrice: 100000,
  });

  const [showFilters, setShowFilters] = useState(false);
  const { favorites, isFavorited, toggle: toggleFavorite } = useFavorites();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const isSavedFilter = filters.category === SAVED_FILTER;
  const genderParam =
    gender === "all" ? undefined : (gender as "male" | "female" | "kids");

  const {
    data: dbProducts = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = trpc.apparel.search.useQuery(
    {
      gender: genderParam,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      // When showing saved items, skip server-side category so we get all products to filter locally
      category: isSavedFilter ? undefined : filters.category || undefined,
      limit: isSavedFilter ? 500 : visibleCount,
    },
    { staleTime: 2 * 60 * 1000, placeholderData: previous => previous }
  );
  // Sourced from active standalone/set products AND active sets' inline components, so a
  // category only used inside a set (e.g. the "Bottoms" half of a "Hoodie + Joggers" set)
  // still shows up — but only categories with something active behind them are listed.
  const { data: dbCategories = [] } = trpc.apparel.getCategories.useQuery(
    undefined,
    {
      staleTime: 5 * 60 * 1000,
    }
  );
  const { data: collections = [] } = trpc.apparel.listCollections.useQuery(
    undefined,
    {
      staleTime: 5 * 60 * 1000,
    }
  );

  const warmProduct = (id: number) => {
    void import("./ApparelDetail");
    void utils.apparel.getById.prefetch({ id }, { staleTime: 5 * 60 * 1000 });
  };

  const categories: string[] = dbCategories as string[];

  // Reset pagination back to the first page whenever the active filters change,
  // so "See more" always starts fresh for the new result set.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [gender, filters.category, filters.minPrice, filters.maxPrice]);

  const filteredProducts = useMemo(() => {
    const source = dbProducts;
    return source.filter(p => {
      if (isSavedFilter) return favorites.includes(p.id);
      const price = parseFloat(String(p.price));
      if (price < filters.minPrice || price > filters.maxPrice) return false;
      return true;
    });
  }, [dbProducts, filters, gender, isSavedFilter, favorites]);

  const displayedProducts = isSavedFilter
    ? filteredProducts.slice(0, visibleCount)
    : filteredProducts;
  const canLoadMore = isSavedFilter
    ? filteredProducts.length > visibleCount
    : dbProducts.length >= visibleCount && dbProducts.length > 0;
  const loadMoreRef = useIncrementalLoad({
    hasMore: canLoadMore,
    isLoading: isFetching,
    onLoadMore: () => setVisibleCount(count => count + PAGE_SIZE),
  });

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader
        title="Affix Royale Wear"
        subtitle="Exclusive fashion collection for the discerning lifestyle. Curated pieces that define elegance and refinement."
        showHero
      />

      <div className="container py-12">
        {isPosPickingActive() && (
          <div className="mb-6 rounded-lg border border-accent bg-accent/10 px-4 py-3 text-sm font-medium text-accent">
            Picking an item for an offline order — open a product and use "Add
            Item" instead of Add to Cart.
          </div>
        )}
        {/* Collections Strip */}
        {(collections as any[]).length > 0 && (
          <section className="mb-10">
            <div className="flex items-center gap-2 mb-5">
              <Sparkles className="w-5 h-5 text-accent" />
              <h2 className="text-xl font-display font-bold">
                Shop Collections
              </h2>
              <span className="text-xs text-muted-foreground">
                – curated outfits, one click
              </span>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
              {(collections as any[]).map((col: any) => {
                const covers = (col.coverImages as string[] | null) ?? [];
                return (
                  <Link key={col.id} href={`/collections/${col.id}`}>
                    <div className="snap-start flex-shrink-0 w-48 cursor-pointer group">
                      <div className="h-36 rounded-2xl overflow-hidden bg-muted relative mb-2">
                        {covers[0] ? (
                          <img
                            src={imgProxy(covers[0])}
                            alt={col.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Package className="w-8 h-8 text-muted-foreground/40" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                        <div className="absolute bottom-2 left-2 right-2">
                          <span className="text-white text-xs font-bold line-clamp-2 drop-shadow">
                            {col.name}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground text-center">
                        Shop the look →
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Gender Tabs */}
        <div className="grid grid-cols-4 gap-0 sm:gap-2 mb-8 border-b border-border pb-0">
          {GENDER_TABS.map(tab => (
            <button
              key={tab.value}
              onClick={() => {
                setGender(tab.value);
                setFilters({ category: "", minPrice: 0, maxPrice: 100000 });
              }}
              className={`min-w-0 justify-center flex items-center gap-1 sm:gap-2 px-1 sm:px-6 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-all -mb-px ${
                gender === tab.value
                  ? "border-accent text-accent"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-4 gap-8">
          {/* Filters Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-32 space-y-6">
              <div className="flex items-center justify-between lg:hidden mb-4">
                <h3 className="font-semibold text-lg">Filters</h3>
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className="flex items-center gap-2 px-4 py-2 hover:bg-muted rounded-lg border border-border transition-colors text-sm font-medium"
                >
                  {showFilters ? (
                    <X className="w-4 h-4" />
                  ) : (
                    <Filter className="w-4 h-4" />
                  )}
                  {showFilters ? "Hide filters" : "Filter your search"}
                </button>
              </div>

              <div
                className={`space-y-6 bg-card rounded-2xl p-6 border border-border ${showFilters ? "block" : "hidden lg:block"}`}
              >
                {/* Category Filter */}
                <div>
                  <Label className="form-label">Category</Label>
                  <div className="space-y-1.5 mt-2">
                    <button
                      onClick={() => setFilters({ ...filters, category: "" })}
                      className={`w-full text-left px-4 py-2 rounded-lg text-sm transition-colors ${
                        filters.category === ""
                          ? "bg-accent text-white"
                          : "hover:bg-muted text-foreground"
                      }`}
                    >
                      All Categories
                    </button>
                    {/* Saved / Favourites filter */}
                    <button
                      onClick={() =>
                        setFilters({
                          ...filters,
                          category: isSavedFilter ? "" : SAVED_FILTER,
                        })
                      }
                      className={`w-full flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-colors ${
                        isSavedFilter
                          ? "bg-accent text-white"
                          : "hover:bg-muted text-foreground"
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 flex-shrink-0 ${isSavedFilter ? "fill-white" : "fill-red-500 text-red-500"}`}
                      />
                      Saved
                      {favorites.length > 0 && (
                        <span
                          className={`ml-auto text-xs font-bold ${isSavedFilter ? "text-white/80" : "text-accent"}`}
                        >
                          {favorites.length}
                        </span>
                      )}
                    </button>
                    {categories.map(category => (
                      <button
                        key={category}
                        onClick={() =>
                          setFilters({
                            ...filters,
                            category:
                              filters.category === category ? "" : category,
                          })
                        }
                        className={`w-full text-left px-4 py-2 rounded-lg text-sm transition-colors ${
                          filters.category === category
                            ? "bg-accent text-white"
                            : "hover:bg-muted text-foreground"
                        }`}
                      >
                        {category}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Price Range */}
                <div>
                  <Label className="form-label">Price Range (KSh)</Label>
                  <div className="flex gap-2 mb-2 mt-2">
                    <Input
                      type="number"
                      placeholder="Min"
                      value={filters.minPrice || ""}
                      onChange={e =>
                        setFilters({
                          ...filters,
                          minPrice: parseInt(e.target.value) || 0,
                        })
                      }
                      className="h-8 text-sm"
                    />
                    <span className="flex items-center text-muted-foreground text-sm">
                      –
                    </span>
                    <Input
                      type="number"
                      placeholder="Max"
                      value={
                        filters.maxPrice >= 100000 ? "" : filters.maxPrice || ""
                      }
                      onChange={e =>
                        setFilters({
                          ...filters,
                          maxPrice: parseInt(e.target.value) || 100000,
                        })
                      }
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <input
                      type="range"
                      min="0"
                      max="100000"
                      step="100"
                      value={filters.minPrice}
                      onChange={e =>
                        setFilters({
                          ...filters,
                          minPrice: parseInt(e.target.value),
                        })
                      }
                      className="w-full accent-accent"
                    />
                    <input
                      type="range"
                      min="0"
                      max="100000"
                      step="100"
                      value={filters.maxPrice}
                      onChange={e =>
                        setFilters({
                          ...filters,
                          maxPrice: parseInt(e.target.value),
                        })
                      }
                      className="w-full accent-accent"
                    />
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground mt-1">
                    <span>KSh {filters.minPrice.toLocaleString()}</span>
                    <span>
                      {filters.maxPrice >= 100000
                        ? "KSh 100,000+"
                        : `KSh ${filters.maxPrice.toLocaleString()}`}
                    </span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() =>
                    setFilters({ category: "", minPrice: 0, maxPrice: 100000 })
                  }
                >
                  Clear Filters
                </Button>
              </div>
            </div>
          </div>

          {/* Products Grid */}
          <div className="lg:col-span-3">
            {isError ? (
              <div role="alert" className="py-12 text-center">
                <p>Unable to load apparel. Please try again.</p>
                <Button variant="outline" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            ) : isLoading ? (
              <AffixLoader label="Loading Royale Wear…" />
            ) : filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-6">
                  {isSavedFilter ? (
                    <Heart className="w-10 h-10 text-accent/50" />
                  ) : (
                    <ShoppingBag className="w-10 h-10 text-accent/50" />
                  )}
                </div>
                <h3 className="text-2xl font-semibold mb-2">
                  {isSavedFilter ? "No saved items yet" : "No products found"}
                </h3>
                <p className="text-muted-foreground mb-6 max-w-sm">
                  {isSavedFilter
                    ? "Tap the heart on any product to save it here for later."
                    : "Try a different category or broaden your price range."}
                </p>
                <Button
                  variant="outline"
                  className="border-accent text-accent hover:bg-accent/5"
                  onClick={() =>
                    setFilters({ category: "", minPrice: 0, maxPrice: 100000 })
                  }
                >
                  {isSavedFilter ? "Browse all items" : "Clear all filters"}
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-6">
                  {filteredProducts.length}{" "}
                  {filteredProducts.length === 1 ? "item" : "items"}
                  {isSavedFilter
                    ? " saved"
                    : filters.category
                      ? ` in ${filters.category}`
                      : ""}
                  {gender !== "all"
                    ? ` · ${GENDER_TABS.find(t => t.value === gender)?.label}`
                    : ""}
                </p>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {displayedProducts.map(product => (
                    <Link
                      key={product.id}
                      href={`/apparel/${product.id}`}
                      onMouseEnter={() => warmProduct(product.id)}
                      onTouchStart={() => warmProduct(product.id)}
                      onFocus={() => warmProduct(product.id)}
                      className="listing-card-window"
                    >
                      <Card className="card-premium-lg hover-lift overflow-hidden cursor-pointer h-full flex flex-col group">
                        {/* Image */}
                        <div className="relative aspect-square bg-muted overflow-hidden">
                          {Array.isArray(product.photos) &&
                          product.photos.length > 0 ? (
                            <img
                              src={imageVariant(
                                (product.photos as string[])[0],
                                "md"
                              )}
                              srcSet={`${imageVariant((product.photos as string[])[0], "sm")} 300w, ${imageVariant((product.photos as string[])[0], "md")} 800w`}
                              sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) 50vw, 25vw"
                              alt={product.name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-accent/20 via-accent/10 to-background gap-3">
                              <div className="w-16 h-16 rounded-full bg-accent/20 flex items-center justify-center">
                                <ShoppingBag className="w-8 h-8 text-accent/60" />
                              </div>
                              <span className="text-xs text-accent/60 font-medium uppercase tracking-wide">
                                {product.category}
                              </span>
                            </div>
                          )}
                          <button
                            onClick={e => {
                              e.preventDefault();
                              toggleFavorite(product.id);
                            }}
                            className="absolute top-4 right-4 p-2 bg-white/90 rounded-full hover:bg-white transition-colors shadow-sm"
                          >
                            <Heart
                              className={`w-4 h-4 ${
                                isFavorited(product.id)
                                  ? "fill-red-500 text-red-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                          </button>
                          <div className="absolute bottom-4 left-4 flex flex-col items-start gap-1">
                            {(() => {
                              const baseP = parseFloat(String(product.price));
                              const discPct = (product as any).discountPercent
                                ? parseFloat(
                                    String((product as any).discountPercent)
                                  )
                                : 0;
                              const compareAt = (product as any).compareAtPrice
                                ? parseFloat(
                                    String((product as any).compareAtPrice)
                                  )
                                : null;
                              let sellingPrice = baseP;
                              let originalPrice: number | null = null;
                              let offPct = 0;
                              if (discPct > 0) {
                                sellingPrice = baseP * (1 - discPct / 100);
                                originalPrice = baseP;
                                offPct = Math.round(discPct);
                              } else if (
                                compareAt != null &&
                                compareAt > baseP
                              ) {
                                sellingPrice = baseP;
                                originalPrice = compareAt;
                                offPct = discountPct(baseP, compareAt);
                              }
                              return (
                                <>
                                  {originalPrice != null && (
                                    <div className="flex items-center gap-1.5">
                                      <span className="line-through text-white/70 text-xs font-medium">
                                        {ksh(originalPrice)}
                                      </span>
                                      <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                                        {offPct}% OFF
                                      </span>
                                    </div>
                                  )}
                                  <div className="bg-accent text-white px-3 py-1 rounded-full text-sm font-semibold shadow-md">
                                    {ksh(sellingPrice)}
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                          {/* Gender badge */}
                          {"gender" in product &&
                            (product as any).gender &&
                            (product as any).gender !== "unisex" && (
                              <div className="absolute top-4 left-4 bg-black/70 text-white px-2 py-1 rounded-lg text-xs font-semibold capitalize">
                                {(product as any).gender === "kids"
                                  ? "Kids"
                                  : (product as any).gender === "male"
                                    ? "Men"
                                    : "Women"}
                              </div>
                            )}
                          {"inventory" in product &&
                            (product as any).inventory <= 20 &&
                            (product as any).inventory > 0 && (
                              <div className="absolute top-4 left-4 bg-orange-500 text-white px-2 py-1 rounded-lg text-xs font-semibold">
                                Only {(product as any).inventory} left
                              </div>
                            )}
                        </div>

                        {/* Content */}
                        <div className="p-5 flex-1 flex flex-col">
                          <span className="text-xs text-accent font-semibold uppercase tracking-wide mb-1">
                            {product.category}
                          </span>
                          <h3 className="text-base font-semibold text-foreground mb-2 leading-snug">
                            {product.name}
                          </h3>

                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2 flex-1 leading-relaxed">
                            {product.description}
                          </p>

                          {/* Price block */}
                          <div className="mb-3">
                            {(() => {
                              const baseP = parseFloat(String(product.price));
                              const discPct = (product as any).discountPercent
                                ? parseFloat(
                                    String((product as any).discountPercent)
                                  )
                                : 0;
                              const compareAt = (product as any).compareAtPrice
                                ? parseFloat(
                                    String((product as any).compareAtPrice)
                                  )
                                : null;
                              let sellingPrice = baseP;
                              let originalPrice: number | null = null;
                              let offPct = 0;
                              if (discPct > 0) {
                                sellingPrice = baseP * (1 - discPct / 100);
                                originalPrice = baseP;
                                offPct = Math.round(discPct);
                              } else if (
                                compareAt != null &&
                                compareAt > baseP
                              ) {
                                sellingPrice = baseP;
                                originalPrice = compareAt;
                                offPct = discountPct(baseP, compareAt);
                              }
                              return (
                                <>
                                  {originalPrice != null && (
                                    <div className="flex items-center gap-2 mb-0.5">
                                      <span className="line-through text-muted-foreground text-sm">
                                        {ksh(originalPrice)}
                                      </span>
                                      <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                                        {offPct}% OFF
                                      </span>
                                    </div>
                                  )}
                                  <span className="text-lg font-bold text-accent">
                                    {ksh(sellingPrice)}
                                  </span>
                                </>
                              );
                            })()}
                          </div>

                          {"sizes" in product &&
                            (product as any).sizes?.length > 0 &&
                            !(product as any).components?.length && (
                              <div className="flex flex-wrap gap-1 mb-3">
                                {(product as any).sizes
                                  .slice(0, 5)
                                  .map((size: string) => (
                                    <span
                                      key={size}
                                      className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded"
                                    >
                                      {size}
                                    </span>
                                  ))}
                              </div>
                            )}
                          {/* Set components preview */}
                          {(product as any).components?.length > 0 && (
                            <div className="mb-3 space-y-0.5">
                              {(product as any).components
                                .slice(0, 4)
                                .map((comp: any) => {
                                  const compPrice =
                                    comp.price != null
                                      ? parseFloat(String(comp.price))
                                      : null;
                                  const disc = comp.discountPercent
                                    ? parseFloat(String(comp.discountPercent))
                                    : 0;
                                  const selling =
                                    compPrice != null
                                      ? compPrice * (1 - disc / 100)
                                      : null;
                                  return (
                                    <p
                                      key={comp.id}
                                      className="text-[11px] text-muted-foreground flex justify-between"
                                    >
                                      <span>{comp.name} alone</span>
                                      {selling != null && (
                                        <span className="font-medium text-foreground">
                                          KSh {selling.toLocaleString()}
                                        </span>
                                      )}
                                    </p>
                                  );
                                })}
                              {(product as any).components.length > 4 && (
                                <p className="text-[11px] text-muted-foreground">
                                  +{(product as any).components.length - 4} more
                                </p>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-4 border-t border-border">
                            <div className="flex items-center gap-1">
                              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                              <span className="text-sm font-semibold">4.7</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-accent text-sm font-medium group-hover:gap-2.5 transition-all">
                              Shop <ArrowRight className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
                {canLoadMore && (
                  <div ref={loadMoreRef} className="flex h-20 items-center justify-center" aria-live="polite">
                    {isFetching ? <AffixLoader label="Loading more products…" /> : <span className="sr-only">More products load as you scroll</span>}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
