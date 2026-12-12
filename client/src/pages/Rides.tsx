import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "wouter";
import {
  Zap,
  ChevronDown,
  Heart,
  ArrowRight,
  Gauge,
  Users,
  Filter,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { AffixLoader } from "@/components/AffixLogoMark";
import PremiumHeader from "@/components/PremiumHeader";
import AffixMatchBanner from "@/components/AffixMatchBanner";
import { ksh, discountPct, imageVariant } from "@/lib/currency";
import { useSeo } from "@/lib/seo";
import { isPosPickingActive } from "@/lib/posPicker";
import { useIncrementalLoad } from "@/hooks/useIncrementalLoad";

const PAGE_SIZE = 3;

export default function Rides() {
  const utils = trpc.useUtils();
  useSeo({
    title: "Self-Drive Car Hire in Kenya",
    description:
      "Hire cars across Kenya — sedans, SUVs, crossovers and more. Affordable daily rates with or without driver. Instant booking, verified vehicles.",
    keywords:
      "car hire Kenya, self-drive rental Nairobi, rent a car Kenya, vehicle hire Nairobi, sedan hire Kenya, SUV rental Nairobi, affordable car rental Kenya",
    path: "/rides",
  });
  const [filters, setFilters] = useState({
    make: "",
    model: "",
    minPrice: 0,
    maxPrice: 150000,
  });

  const [showFilters, setShowFilters] = useState(false);
  const [favorites, setFavorites] = useState<Set<number>>(new Set());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const {
    data: dbRides = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = trpc.rides.search.useQuery(
    { ...filters, limit: visibleCount, offset: 0 },
    { staleTime: 2 * 60 * 1000, placeholderData: previous => previous }
  );

  useEffect(() => setVisibleCount(PAGE_SIZE), [filters]);

  const canLoadMore = dbRides.length >= visibleCount && dbRides.length > 0;
  const loadMoreRef = useIncrementalLoad({
    hasMore: canLoadMore,
    isLoading: isFetching,
    onLoadMore: () => setVisibleCount(count => count + PAGE_SIZE),
  });

  const warmRide = (id: number) => {
    void import("./RideDetail");
    void utils.rides.getById.prefetch({ id }, { staleTime: 5 * 60 * 1000 });
  };

  const filteredRides = useMemo(() => {
    const source = dbRides;
    return source.filter(r => {
      if (
        filters.make &&
        !r.make.toLowerCase().includes(filters.make.toLowerCase())
      )
        return false;
      if (
        filters.model &&
        !r.model.toLowerCase().includes(filters.model.toLowerCase())
      )
        return false;
      const price = parseFloat(String(r.pricePerDay));
      if (price < filters.minPrice || price > filters.maxPrice) return false;
      return true;
    });
  }, [dbRides, filters]);

  const toggleFavorite = (id: number) => {
    const newFavorites = new Set(favorites);
    if (newFavorites.has(id)) {
      newFavorites.delete(id);
    } else {
      newFavorites.add(id);
    }
    setFavorites(newFavorites);
  };

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader
        title="Premium Car Rentals"
        subtitle="Discover luxury vehicles for your journey. From sleek sedans to powerful SUVs, find your perfect ride."
        showHero
      />

      <div className="container py-8">
        {isPosPickingActive() && (
          <div className="mb-6 rounded-lg border border-accent bg-accent/10 px-4 py-3 text-sm font-medium text-accent">
            Picking a listing for an offline booking — open a ride and use "Add
            Listing" instead of Request to Rent.
          </div>
        )}
        <AffixMatchBanner defaultType="ride" />
      </div>

      <div className="container pb-12">
        <div className="grid lg:grid-cols-4 gap-8">
          {/* Filters Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-32 space-y-6">
              <div className="flex items-center justify-between lg:hidden mb-4">
                <h3 className="font-semibold text-lg">Filters</h3>
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className="p-2 hover:bg-muted rounded-lg transition-colors"
                >
                  {showFilters ? (
                    <X className="w-5 h-5" />
                  ) : (
                    <Filter className="w-5 h-5" />
                  )}
                </button>
              </div>

              <div
                className={`space-y-6 bg-card rounded-2xl p-6 border border-border ${showFilters ? "block" : "hidden lg:block"}`}
              >
                {/* Make Filter */}
                <div>
                  <Label className="form-label">Vehicle Make</Label>
                  <Input
                    type="text"
                    placeholder="e.g., BMW, Mercedes"
                    value={filters.make}
                    onChange={e =>
                      setFilters({ ...filters, make: e.target.value })
                    }
                  />
                </div>

                {/* Model Filter */}
                <div>
                  <Label className="form-label">Model</Label>
                  <Input
                    type="text"
                    placeholder="e.g., X5, E-Class"
                    value={filters.model}
                    onChange={e =>
                      setFilters({ ...filters, model: e.target.value })
                    }
                  />
                </div>

                {/* Price Range Filter */}
                <div>
                  <Label className="form-label">Price Range (KSh/day)</Label>
                  <div className="flex gap-2 mb-2">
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
                        filters.maxPrice >= 150000 ? "" : filters.maxPrice || ""
                      }
                      onChange={e =>
                        setFilters({
                          ...filters,
                          maxPrice: parseInt(e.target.value) || 150000,
                        })
                      }
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <input
                      type="range"
                      min="0"
                      max="150000"
                      step="500"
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
                      max="150000"
                      step="500"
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
                      {filters.maxPrice >= 150000
                        ? "KSh 150,000+"
                        : `KSh ${filters.maxPrice.toLocaleString()}`}
                    </span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() =>
                    setFilters({
                      make: "",
                      model: "",
                      minPrice: 0,
                      maxPrice: 150000,
                    })
                  }
                >
                  Clear Filters
                </Button>
              </div>
            </div>
          </div>

          {/* Listings Grid */}
          <div className="lg:col-span-3">
            {isError ? (
              <div role="alert" className="py-12 text-center">
                <p>Unable to load rides. Please try again.</p>
                <Button variant="outline" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            ) : isLoading ? (
              <AffixLoader label="Loading rides…" />
            ) : filteredRides.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-6">
                  <Gauge className="w-10 h-10 text-accent/50" />
                </div>
                <h3 className="text-2xl font-semibold mb-2">
                  No vehicles found
                </h3>
                <p className="text-muted-foreground mb-6 max-w-sm">
                  Try broadening your search — clear the make, model, or price
                  filters.
                </p>
                <Button
                  variant="outline"
                  className="border-accent text-accent hover:bg-accent/5"
                  onClick={() =>
                    setFilters({
                      make: "",
                      model: "",
                      minPrice: 0,
                      maxPrice: 150000,
                    })
                  }
                >
                  Clear all filters
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-6">
                  Showing {filteredRides.length}{" "}
                  {filteredRides.length === 1 ? "vehicle" : "vehicles"}{" "}
                  available
                </p>
                <div className="grid md:grid-cols-2 gap-6">
                  {filteredRides.map(ride => (
                    <Link
                      key={ride.id}
                      href={`/rides/${ride.id}`}
                      onMouseEnter={() => warmRide(ride.id)}
                      onTouchStart={() => warmRide(ride.id)}
                      onFocus={() => warmRide(ride.id)}
                      className="listing-card-window"
                    >
                      <Card className="card-premium-lg hover-lift overflow-hidden cursor-pointer h-full flex flex-col group">
                        {/* Image */}
                        <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                          {Array.isArray(ride.photos) &&
                          ride.photos.length > 0 ? (
                            <img
                              src={imageVariant(
                                (ride.photos as string[])[0],
                                "md"
                              )}
                              srcSet={`${imageVariant((ride.photos as string[])[0], "sm")} 300w, ${imageVariant((ride.photos as string[])[0], "md")} 800w`}
                              sizes="(max-width: 767px) calc(100vw - 32px), 50vw"
                              alt={ride.title}
                              loading="lazy"
                              decoding="async"
                              onError={e => {
                                const img = e.currentTarget;
                                img.style.display = "none";
                                const ph =
                                  img.nextElementSibling as HTMLElement | null;
                                if (ph) ph.style.display = "flex";
                              }}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                            />
                          ) : null}
                          <div
                            style={{
                              display:
                                Array.isArray(ride.photos) &&
                                ride.photos.length > 0
                                  ? "none"
                                  : "flex",
                            }}
                            className="w-full h-full flex-col items-center justify-center bg-gradient-to-br from-accent/20 via-accent/10 to-background gap-3"
                          >
                            <div className="w-16 h-16 rounded-full bg-accent/20 flex items-center justify-center">
                              <Gauge className="w-8 h-8 text-accent/60" />
                            </div>
                            <span className="text-xs text-accent/60 font-medium">
                              {ride.make} · {ride.year}
                            </span>
                          </div>
                          <button
                            onClick={e => {
                              e.preventDefault();
                              toggleFavorite(ride.id);
                            }}
                            className="absolute top-4 right-4 p-2 bg-white/90 rounded-full hover:bg-white transition-colors shadow-sm"
                          >
                            <Heart
                              className={`w-4 h-4 ${
                                favorites.has(ride.id)
                                  ? "fill-red-500 text-red-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                          </button>
                          <div className="absolute bottom-4 left-4 flex flex-col items-start gap-1">
                            {"compareAtPrice" in ride &&
                              (ride as any).compareAtPrice && (
                                <div className="flex items-center gap-1.5">
                                  <span className="line-through text-white/70 text-xs font-medium">
                                    {ksh((ride as any).compareAtPrice)}
                                  </span>
                                  <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                                    {discountPct(
                                      ride.pricePerDay,
                                      (ride as any).compareAtPrice
                                    )}
                                    % OFF
                                  </span>
                                </div>
                              )}
                            <div className="bg-accent text-white px-3 py-1 rounded-full text-sm font-semibold shadow-md">
                              {ksh(ride.pricePerDay)}
                              <span className="font-normal opacity-80">
                                /day
                              </span>
                            </div>
                          </div>
                          <div className="absolute bottom-4 right-4 bg-black/60 text-white px-2 py-1 rounded-lg text-xs font-medium">
                            {ride.year}
                          </div>
                          {"withDriverAvailable" in ride &&
                            (ride as any).withDriverAvailable && (
                              <div className="absolute top-4 left-4 bg-accent text-white px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1">
                                🧑‍✈️ Driver Available
                              </div>
                            )}
                        </div>

                        {/* Content */}
                        <div className="p-6 flex-1 flex flex-col">
                          <h3 className="text-base font-semibold text-foreground mb-1 leading-snug">
                            {ride.title}
                          </h3>

                          <div className="flex items-center gap-4 text-sm text-muted-foreground mb-3">
                            <div className="flex items-center gap-1">
                              <Gauge className="w-3.5 h-3.5" />
                              <span>{ride.make}</span>
                            </div>
                            {"seats" in ride && (ride as any).seats && (
                              <div className="flex items-center gap-1">
                                <Users className="w-3.5 h-3.5" />
                                <span>{(ride as any).seats} seats</span>
                              </div>
                            )}
                          </div>

                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2 flex-1 leading-relaxed">
                            {ride.description}
                          </p>

                          {/* Price block */}
                          <div className="mb-4">
                            {"compareAtPrice" in ride &&
                              (ride as any).compareAtPrice && (
                                <div className="flex items-center gap-2 mb-0.5">
                                  <span className="line-through text-muted-foreground text-sm">
                                    {ksh((ride as any).compareAtPrice)}/day
                                  </span>
                                  <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                                    {discountPct(
                                      ride.pricePerDay,
                                      (ride as any).compareAtPrice
                                    )}
                                    % OFF
                                  </span>
                                </div>
                              )}
                            <span className="text-lg font-bold text-accent">
                              {ksh(ride.pricePerDay)}
                              <span className="text-sm font-normal text-muted-foreground">
                                /day
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center justify-end pt-4 border-t border-border">
                            <div className="flex items-center gap-1.5 text-accent text-sm font-medium group-hover:gap-2.5 transition-all">
                              View <ArrowRight className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
                {canLoadMore ? (
                  <div ref={loadMoreRef} className="flex h-20 items-center justify-center" aria-live="polite">
                    {isFetching ? <AffixLoader label="Loading more rides…" /> : <span className="sr-only">More rides load as you scroll</span>}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
        <div className="container">
          <AffixMatchBanner defaultType="ride" />
        </div>
      </div>
    </div>
  );
}
