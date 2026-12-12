import React, { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "wouter";
import {
  MapPin,
  Calendar,
  Users,
  ChevronDown,
  Heart,
  ArrowRight,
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

export default function Stays() {
  const utils = trpc.useUtils();
  useSeo({
    title: "Book Furnished Stays in Kenya",
    description:
      "Browse premium furnished apartments, holiday homes, and short-stay rentals across Kenya. Instant booking, verified hosts, secure payments.",
    keywords:
      "furnished stays Kenya, holiday homes Nairobi, short stay apartments Kenya, book furnished apartment, Airbnb Kenya alternative, serviced apartments Nairobi",
    path: "/stays",
  });
  const [filters, setFilters] = useState({
    location: "",
    minPrice: 0,
    maxPrice: 1000000,
    maxGuests: 0,
    bedrooms: -1,
  });

  const [showFilters, setShowFilters] = useState(false);
  const [favorites, setFavorites] = useState<Set<number>>(new Set());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const {
    data: dbStays = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = trpc.stays.search.useQuery(
    {
      ...filters,
      bedrooms: filters.bedrooms >= 0 ? filters.bedrooms : undefined,
      limit: visibleCount,
      offset: 0,
    },
    { staleTime: 2 * 60 * 1000, placeholderData: previous => previous }
  );

  useEffect(() => setVisibleCount(PAGE_SIZE), [filters]);

  const canLoadMore = dbStays.length >= visibleCount && dbStays.length > 0;
  const loadMoreRef = useIncrementalLoad({
    hasMore: canLoadMore,
    isLoading: isFetching,
    onLoadMore: () => setVisibleCount(count => count + PAGE_SIZE),
  });

  const warmStay = (id: number) => {
    void import("./StayDetail");
    void utils.stays.getById.prefetch({ id }, { staleTime: 5 * 60 * 1000 });
  };

  const filteredStays = useMemo(() => {
    const source = dbStays;
    return source.filter(s => {
      if (
        filters.location &&
        !s.location.toLowerCase().includes(filters.location.toLowerCase())
      )
        return false;
      const price = parseFloat(String(s.pricePerNight));
      if (price < filters.minPrice || price > filters.maxPrice) return false;
      if (filters.maxGuests > 0 && s.maxGuests < filters.maxGuests)
        return false;
      if (filters.bedrooms >= 0 && s.bedrooms !== filters.bedrooms)
        return false;
      return true;
    });
  }, [dbStays, filters]);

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
        title="Luxury Furnished Stays"
        subtitle="Discover premium apartments and homes in exceptional locations. Experience comfort and elegance in every stay."
        showHero
      />

      <div className="container py-8">
        {isPosPickingActive() && (
          <div className="mb-6 rounded-lg border border-accent bg-accent/10 px-4 py-3 text-sm font-medium text-accent">
            Picking a listing for an offline booking — open a stay and use "Add
            Listing" instead of Request to Book.
          </div>
        )}
        <AffixMatchBanner defaultType="stay" />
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
                {/* Location Filter */}
                <div>
                  <Label className="form-label">Location</Label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input
                      type="text"
                      placeholder="Search location..."
                      value={filters.location}
                      onChange={e =>
                        setFilters({ ...filters, location: e.target.value })
                      }
                      className="pl-10"
                    />
                  </div>
                </div>

                {/* Price Range Filter */}
                <div>
                  <Label className="form-label">Price Range (KSh/night)</Label>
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
                        filters.maxPrice >= 1000000
                          ? ""
                          : filters.maxPrice || ""
                      }
                      onChange={e =>
                        setFilters({
                          ...filters,
                          maxPrice: parseInt(e.target.value) || 1000000,
                        })
                      }
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <input
                      type="range"
                      min="0"
                      max="1000000"
                      step="1000"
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
                      max="1000000"
                      step="1000"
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
                      {filters.maxPrice >= 1000000
                        ? "KSh 1,000,000+"
                        : `KSh ${filters.maxPrice.toLocaleString()}`}
                    </span>
                  </div>
                </div>

                {/* Guests Filter */}
                <div>
                  <Label className="form-label">Guests</Label>
                  <div className="relative">
                    <Users className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                    <Input
                      type="number"
                      placeholder="Number of guests"
                      value={filters.maxGuests || ""}
                      onChange={e =>
                        setFilters({
                          ...filters,
                          maxGuests: parseInt(e.target.value) || 0,
                        })
                      }
                      className="pl-10"
                    />
                  </div>
                </div>

                {/* Bedrooms Filter */}
                <div>
                  <Label className="form-label">Bedrooms</Label>
                  <select
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground mt-1"
                    style={{ colorScheme: "light" } as React.CSSProperties}
                    value={filters.bedrooms}
                    onChange={e =>
                      setFilters({
                        ...filters,
                        bedrooms: parseInt(e.target.value),
                      })
                    }
                  >
                    <option value={-1}>Any</option>
                    <option value={0}>Studio</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                      <option key={n} value={n}>
                        {n} Bedroom{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() =>
                    setFilters({
                      location: "",
                      minPrice: 0,
                      maxPrice: 1000000,
                      maxGuests: 0,
                      bedrooms: -1,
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
                <p>Unable to load stays. Please try again.</p>
                <Button variant="outline" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            ) : isLoading ? (
              <AffixLoader label="Loading stays…" />
            ) : filteredStays.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-6">
                  <MapPin className="w-10 h-10 text-accent/50" />
                </div>
                <h3 className="text-2xl font-semibold mb-2">No stays found</h3>
                <p className="text-muted-foreground mb-6 max-w-sm">
                  Try widening your search — adjust the location, price range,
                  or guest count.
                </p>
                <Button
                  variant="outline"
                  className="border-accent text-accent hover:bg-accent/5"
                  onClick={() =>
                    setFilters({
                      location: "",
                      minPrice: 0,
                      maxPrice: 1000000,
                      maxGuests: 0,
                      bedrooms: -1,
                    })
                  }
                >
                  Clear all filters
                </Button>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted-foreground mb-6">
                  Showing {filteredStays.length}{" "}
                  {filteredStays.length === 1 ? "property" : "properties"}{" "}
                  available
                </p>
                <div className="grid md:grid-cols-2 gap-6">
                  {filteredStays.map(stay => (
                    <Link
                      key={stay.id}
                      href={`/stays/${stay.id}`}
                      onMouseEnter={() => warmStay(stay.id)}
                      onTouchStart={() => warmStay(stay.id)}
                      onFocus={() => warmStay(stay.id)}
                      className="listing-card-window"
                    >
                      <Card className="card-premium-lg hover-lift overflow-hidden cursor-pointer h-full flex flex-col group">
                        {/* Image */}
                        <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                          {Array.isArray(stay.photos) &&
                          stay.photos.length > 0 ? (
                            <img
                              src={imageVariant(
                                (stay.photos as string[])[0],
                                "md"
                              )}
                              srcSet={`${imageVariant((stay.photos as string[])[0], "sm")} 300w, ${imageVariant((stay.photos as string[])[0], "md")} 800w`}
                              sizes="(max-width: 767px) calc(100vw - 32px), 50vw"
                              alt={stay.title}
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
                                Array.isArray(stay.photos) &&
                                stay.photos.length > 0
                                  ? "none"
                                  : "flex",
                            }}
                            className="w-full h-full flex-col items-center justify-center bg-gradient-to-br from-accent/20 via-accent/10 to-background gap-3"
                          >
                            <div className="w-16 h-16 rounded-full bg-accent/20 flex items-center justify-center">
                              <MapPin className="w-8 h-8 text-accent/60" />
                            </div>
                            <span className="text-xs text-accent/60 font-medium">
                              {stay.location}
                            </span>
                          </div>
                          <button
                            onClick={e => {
                              e.preventDefault();
                              toggleFavorite(stay.id);
                            }}
                            className="absolute top-4 right-4 p-2 bg-white/90 rounded-full hover:bg-white transition-colors shadow-sm"
                          >
                            <Heart
                              className={`w-4 h-4 ${
                                favorites.has(stay.id)
                                  ? "fill-red-500 text-red-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                          </button>
                          <div className="absolute bottom-4 left-4 flex flex-col items-start gap-1">
                            {"compareAtPrice" in stay &&
                              (stay as any).compareAtPrice && (
                                <div className="flex items-center gap-1.5">
                                  <span className="line-through text-white/70 text-xs font-medium">
                                    {ksh((stay as any).compareAtPrice)}
                                  </span>
                                  <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                                    {discountPct(
                                      stay.pricePerNight,
                                      (stay as any).compareAtPrice
                                    )}
                                    % OFF
                                  </span>
                                </div>
                              )}
                            <div className="bg-accent text-white px-3 py-1 rounded-full text-sm font-semibold shadow-md">
                              {ksh(stay.pricePerNight)}
                              <span className="font-normal opacity-80">
                                /night
                              </span>
                            </div>
                          </div>
                          {stay.bedrooms != null && (
                            <div className="absolute bottom-4 right-4 bg-black/60 text-white px-2 py-1 rounded-lg text-xs font-medium">
                              {stay.bedrooms === 0
                                ? "Studio"
                                : `${stay.bedrooms} bed${stay.bedrooms !== 1 ? "s" : ""}`}
                            </div>
                          )}
                        </div>

                        {/* Content */}
                        <div className="p-6 flex-1 flex flex-col">
                          <h3 className="text-base font-semibold text-foreground mb-1 line-clamp-2 leading-snug">
                            {stay.title}
                          </h3>

                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-3">
                            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate">{stay.location}</span>
                          </div>

                          <p className="text-sm text-muted-foreground mb-3 line-clamp-2 flex-1 leading-relaxed">
                            {stay.description}
                          </p>

                          {/* Price block */}
                          <div className="mb-4">
                            {"compareAtPrice" in stay &&
                              (stay as any).compareAtPrice && (
                                <div className="flex items-center gap-2 mb-0.5">
                                  <span className="line-through text-muted-foreground text-sm">
                                    {ksh((stay as any).compareAtPrice)}/night
                                  </span>
                                  <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold">
                                    {discountPct(
                                      stay.pricePerNight,
                                      (stay as any).compareAtPrice
                                    )}
                                    % OFF
                                  </span>
                                </div>
                              )}
                            <span className="text-lg font-bold text-accent">
                              {ksh(stay.pricePerNight)}
                              <span className="text-sm font-normal text-muted-foreground">
                                /night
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
                    {isFetching ? <AffixLoader label="Loading more stays…" /> : <span className="sr-only">More stays load as you scroll</span>}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
        <div className="container">
          <AffixMatchBanner defaultType="stay" />
        </div>
      </div>
    </div>
  );
}
