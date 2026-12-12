import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import PremiumHeader from "@/components/PremiumHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronLeft, ShoppingCart, Package, Tag, Sparkles, Star } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh, imgProxy } from "@/lib/currency";

function discountedPrice(price: string | number, discPct?: string | number | null) {
  const p = parseFloat(String(price));
  if (!discPct) return p;
  const d = parseFloat(String(discPct));
  return d > 0 ? p * (1 - d / 100) : p;
}

function ProductCard({ product, onAddToCart }: { product: any; onAddToCart: (p: any) => void }) {
  const photos = (product.photos as string[] | null) ?? [];
  const sizes = (product.sizes as string[] | null) ?? [];
  const [sel, setSel] = useState<string>(sizes[0] ?? "");
  const finalPrice = discountedPrice(product.price, product.discountPercent);
  const hasDiscount = product.discountPercent && parseFloat(String(product.discountPercent)) > 0;

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow">
      <div
        className="h-52 bg-muted relative cursor-pointer overflow-hidden"
        onClick={() => window.location.href = `/apparel/${product.id}`}
      >
        {photos[0] ? (
          <img src={imgProxy(photos[0])} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl">👗</div>
        )}
        {product.type === "set" && (
          <div className="absolute top-2 left-2 bg-accent text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> FULL SET
          </div>
        )}
        {hasDiscount && (
          <div className="absolute top-2 right-2 bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
            -{Math.round(parseFloat(String(product.discountPercent)))}%
          </div>
        )}
      </div>
      <div className="p-4">
        <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{product.category}</p>
        <h3
          className="font-semibold text-sm mb-2 cursor-pointer hover:text-accent transition-colors"
          onClick={() => window.location.href = `/apparel/${product.id}`}
        >
          {product.name}
        </h3>

        {/* Components list for set products */}
        {product.type === "set" && product.components?.length > 0 && (
          <div className="mb-3 space-y-1">
            {product.components.map((c: any) => (
              <div key={c.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="w-3 h-3 flex-shrink-0" />
                <span>{c.product?.name ?? "Item"} ×{c.quantity}</span>
              </div>
            ))}
          </div>
        )}

        {/* Size picker */}
        {sizes.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {sizes.map(s => (
              <button
                key={s}
                onClick={() => setSel(s)}
                className={`text-[10px] font-semibold px-2 py-0.5 rounded border transition-colors ${
                  sel === s ? "bg-accent text-white border-accent" : "border-border hover:border-accent/40"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mt-auto">
          <div>
            <p className="font-bold text-foreground">{ksh(finalPrice)}</p>
            {hasDiscount && (
              <p className="text-xs text-muted-foreground line-through">{ksh(parseFloat(String(product.price)))}</p>
            )}
          </div>
          <Button
            size="sm"
            onClick={() => onAddToCart({ ...product, selectedSize: sel })}
            className="bg-accent text-white hover:bg-accent/90 h-8 px-3 text-xs"
          >
            <ShoppingCart className="w-3.5 h-3.5 mr-1" /> Add
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function CollectionDetail() {
  const [, params] = useRoute("/collections/:id");
  const [, setLocation] = useLocation();
  const collectionId = params?.id ? parseInt(params.id) : null;

  const utils = trpc.useUtils();
  const { data: collection, isLoading } = trpc.apparel.getCollectionById.useQuery(
    { id: collectionId! },
    { enabled: !!collectionId }
  );

  const addToCart = trpc.cart.addItem.useMutation({
    onSuccess: () => { toast.success("Added to cart"); utils.cart.getItems.invalidate(); },
    onError: e => toast.error(e.message),
  });

  const handleAdd = (product: any) => {
    addToCart.mutate({
      productId: product.id,
      quantity: 1,
      size: product.selectedSize || undefined,
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PremiumHeader />
        <div className="flex items-center justify-center py-32 text-muted-foreground text-sm">Loading collection…</div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="min-h-screen bg-background">
        <PremiumHeader />
        <div className="flex items-center justify-center py-32 text-muted-foreground text-sm">Collection not found.</div>
      </div>
    );
  }

  const products = (collection.products as any[]) ?? [];
  const setProduct = products.find(p => p.type === "set");
  const itemProducts = products.filter(p => p.type !== "set");
  const coverImages = (collection.coverImages as string[] | null) ?? [];

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />

      {/* Breadcrumb */}
      <div className="border-b bg-background">
        <div className="container flex items-center h-12">
          <button
            onClick={() => setLocation("/apparel")}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Royale Wear</span>
          </button>
        </div>
      </div>

      {/* Collection Hero */}
      <section className="border-b bg-gradient-to-br from-background to-muted/30">
        <div className="container py-12 grid md:grid-cols-2 gap-8 items-center">
          <div>
            <div className="inline-flex items-center gap-2 bg-accent/10 text-accent text-xs font-bold px-3 py-1 rounded-full mb-4 uppercase tracking-wide">
              <Tag className="w-3.5 h-3.5" /> Affix Royale Collection
            </div>
            <h1 className="text-4xl font-display font-black mb-4">{collection.name as string}</h1>
            {collection.description && (
              <p className="text-muted-foreground leading-relaxed mb-6">{collection.description as string}</p>
            )}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Star className="w-4 h-4 text-amber-500" />
              <span>{products.length} piece{products.length !== 1 ? "s" : ""} in this collection</span>
            </div>
          </div>

          {/* Cover photo grid */}
          {coverImages.length > 0 && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl overflow-hidden h-64">
              {coverImages.slice(0, 4).map((img, i) => (
                <div key={i} className="overflow-hidden bg-muted">
                  <img src={imgProxy(img)} alt="" className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="container py-10 space-y-12">
        {/* Full Set Product */}
        {setProduct && (
          <section>
            <div className="flex items-center gap-2 mb-6">
              <Sparkles className="w-5 h-5 text-accent" />
              <h2 className="text-2xl font-display font-bold">Buy the Full Look</h2>
              <span className="text-xs bg-accent/10 text-accent font-semibold px-3 py-1 rounded-full ml-2">Best Value</span>
            </div>

            <Card className="overflow-hidden">
              <div className="grid md:grid-cols-2">
                {/* Image */}
                <div className="h-72 md:h-auto bg-muted relative overflow-hidden">
                  {((setProduct.photos as string[] | null) ?? [])[0] ? (
                    <img
                      src={imgProxy(((setProduct.photos as string[]) ?? [])[0])}
                      alt={setProduct.name}
                      className="w-full h-full object-cover"
                    />
                  ) : coverImages[0] ? (
                    <img src={imgProxy(coverImages[0])} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-6xl">👗</div>
                  )}
                  <div className="absolute top-3 left-3 bg-accent text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> COMPLETE OUTFIT
                  </div>
                </div>
                {/* Info */}
                <div className="p-8 flex flex-col justify-between">
                  <div>
                    <h3 className="text-2xl font-display font-bold mb-2">{setProduct.name}</h3>
                    {setProduct.description && (
                      <p className="text-muted-foreground text-sm mb-4">{setProduct.description}</p>
                    )}
                    {/* Included items */}
                    {setProduct.components?.length > 0 && (
                      <div className="mb-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Includes:</p>
                        <div className="space-y-1.5">
                          {setProduct.components.map((c: any) => (
                            <div key={c.id} className="flex items-center gap-2 text-sm">
                              <Package className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                              <span className="font-medium">{c.product?.name ?? "Item"}</span>
                              {c.quantity > 1 && <span className="text-muted-foreground">×{c.quantity}</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Size picker */}
                    {((setProduct.sizes as string[] | null) ?? []).length > 0 && (
                      <div className="mb-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Size</p>
                        <div className="flex flex-wrap gap-2">
                          {((setProduct.sizes as string[]) ?? []).map(s => (
                            <button key={s} className="px-3 py-1 border-2 border-border hover:border-accent rounded-lg text-sm font-semibold transition-colors">
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-3xl font-bold">{ksh(discountedPrice(setProduct.price, setProduct.discountPercent))}</p>
                      {setProduct.discountPercent && parseFloat(String(setProduct.discountPercent)) > 0 && (
                        <p className="text-sm text-muted-foreground line-through">{ksh(parseFloat(String(setProduct.price)))}</p>
                      )}
                    </div>
                    <Button
                      size="lg"
                      onClick={() => handleAdd(setProduct)}
                      className="bg-accent text-white hover:bg-accent/90"
                    >
                      <ShoppingCart className="w-4 h-4 mr-2" /> Buy Full Set
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </section>
        )}

        {/* Individual Pieces */}
        {itemProducts.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-6">
              <Package className="w-5 h-5 text-muted-foreground" />
              <h2 className="text-2xl font-display font-bold">Individual Pieces</h2>
              <span className="text-xs text-muted-foreground ml-2">Buy separately</span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {itemProducts.map(product => (
                <ProductCard key={product.id} product={product} onAddToCart={handleAdd} />
              ))}
            </div>
          </section>
        )}

        {products.length === 0 && (
          <div className="py-24 text-center text-muted-foreground">No products in this collection yet.</div>
        )}
      </div>
    </div>
  );
}
