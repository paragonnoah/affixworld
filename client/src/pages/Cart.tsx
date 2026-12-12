import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Trash2, Plus, Minus, ArrowRight, ShoppingBag, ChevronLeft } from "lucide-react";
import PremiumHeader from "@/components/PremiumHeader";
import { trpc } from "@/lib/trpc";
import { CartListSkeleton } from "@/components/SkeletonLoaders";
import { toast } from "sonner";
import { imageVariant, ksh } from "@/lib/currency";

type CartItem = { productId: number; quantity: number; size?: string; color?: string; price: number; name: string; photos?: string[] | string; customMeasurements?: string; notes?: string };

export default function Cart() {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.cart.getItems.useQuery(undefined, { staleTime: 60_000 });
  const cartItems = (data ?? []) as CartItem[];

  const removeItemMutation = trpc.cart.removeItem.useMutation({
    onSuccess: () => utils.cart.getItems.invalidate(),
  });

  const updateQuantityMutation = trpc.cart.updateQuantity.useMutation({
    onSuccess: () => utils.cart.getItems.invalidate(),
  });

  const handleRemove = (productId: number, size?: string, color?: string) => {
    removeItemMutation.mutate({ productId, size, color });
  };

  const handleUpdateQuantity = (
    productId: number,
    quantity: number,
    size?: string,
    color?: string
  ) => {
    if (quantity > 0) {
      updateQuantityMutation.mutate({ productId, quantity, size, color });
    } else {
      removeItemMutation.mutate({ productId, size, color });
    }
  };

  // Cart items only have productId/quantity/size/color from the in-memory store
  const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = (cartItems as any[]).reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const cartOriginal = (cartItems as any[]).reduce((sum, item) => sum + ((item.basePrice ?? item.price) * item.quantity), 0);
  const cartSavings = cartOriginal - cartSubtotal;

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />

      {/* Breadcrumb */}
      <div className="border-b bg-background">
        <div className="container flex items-center justify-between h-12">
          <a href="/apparel" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronLeft className="w-4 h-4" />
            <span>Continue Shopping</span>
          </a>
          <span className="text-sm font-semibold">{itemCount > 0 ? `${itemCount} item${itemCount > 1 ? "s" : ""}` : "Shopping Cart"}</span>
        </div>
      </div>

      <div className="container py-8">
        {isLoading ? (
          <CartListSkeleton count={3} />
        ) : cartItems.length === 0 ? (
          <div className="text-center py-12">
            <ShoppingBag className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
            <h2 className="text-2xl font-display font-semibold mb-2">
              Your cart is empty
            </h2>
            <p className="text-muted-foreground mb-6">
              Start shopping to add items to your cart
            </p>
            <Link href="/apparel">
              <Button size="lg">
                Continue Shopping <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-3 gap-8">
            {/* Cart Items */}
            <div className="lg:col-span-2">
              <div className="space-y-4">
                {cartItems.map((item, idx) => (
                  <Card
                    key={`${item.productId}-${item.size ?? ""}-${item.color ?? ""}`}
                    className="card-premium p-6"
                  >
                    <div className="flex gap-6">
                      {/* Product image */}
                      <div className="flex-shrink-0 w-24 h-24 bg-muted rounded-lg overflow-hidden flex items-center justify-center">
                        {(() => {
                          const photos = Array.isArray(item.photos)
                            ? item.photos
                            : typeof item.photos === "string"
                              ? (() => { try { return JSON.parse(item.photos) as string[]; } catch { return []; } })()
                              : [];
                          const photo = photos[0];
                          return photo ? (
                            <img
                              src={imageVariant(photo, "sm")}
                              alt={item.name || "Cart item"}
                              className="h-full w-full object-cover"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : <ShoppingBag className="h-8 w-8 text-muted-foreground" />;
                        })()}
                      </div>

                      {/* Product Details */}
                      <div className="flex-1">
                        <h3 className="font-display font-semibold text-lg mb-1">
                          {item.name || `Product #${item.productId}`}
                        </h3>
                        <div className="space-y-0.5 mb-3">
                          <p className="text-sm text-muted-foreground">
                            {item.size ? `Size: ${item.size}` : ""}
                            {item.size && item.color ? " • " : ""}
                            {item.color ? `Colour: ${item.color}` : ""}
                          </p>
                          {"customMeasurements" in item && (item as any).customMeasurements && (
                            <p className="text-xs text-muted-foreground">
                              Measurements: {(item as any).customMeasurements}
                            </p>
                          )}
                          {"notes" in item && (item as any).notes && (
                            <p className="text-xs text-accent italic">
                              Note: {(item as any).notes}
                            </p>
                          )}
                          {"price" in item && (
                            <div className="space-y-0.5">
                              <p className="text-sm font-bold text-foreground">
                                {ksh((item as any).price * item.quantity)}
                              </p>
                              {(item as any).discountPercent > 0 && (item as any).basePrice && (
                                <p className="text-xs text-muted-foreground line-through">
                                  {ksh((item as any).basePrice * item.quantity)}
                                </p>
                              )}
                              {(item as any).discountPercent > 0 && (
                                <p className="text-xs text-green-600 font-semibold">
                                  {Math.round((item as any).discountPercent)}% OFF
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Quantity Control */}
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              handleUpdateQuantity(
                                item.productId,
                                item.quantity - 1,
                                item.size,
                                item.color
                              )
                            }
                            className="p-1 hover:bg-muted rounded transition-colors"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-8 text-center font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() =>
                              handleUpdateQuantity(
                                item.productId,
                                item.quantity + 1,
                                item.size,
                                item.color
                              )
                            }
                            className="p-1 hover:bg-muted rounded transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Remove */}
                      <div className="flex flex-col items-end justify-between">
                        <div className="text-right">
                          <div className="text-sm text-muted-foreground">
                            Qty: {item.quantity}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            handleRemove(item.productId, item.size, item.color)
                          }
                          className="p-2 hover:bg-destructive/10 text-destructive rounded transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-1">
              <Card className="card-premium p-6 sticky top-24">
                <h3 className="text-xl font-display font-semibold mb-6">
                  Order Summary
                </h3>

                <div className="space-y-4 mb-6">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Items ({itemCount})</span>
                    <div className="text-right">
                      {cartSavings > 0 && <p className="text-xs text-muted-foreground line-through">{ksh(cartOriginal)}</p>}
                      <span className="font-semibold">{ksh(cartSubtotal)}</span>
                    </div>
                  </div>
                  {cartSavings > 0 && (
                    <div className="flex justify-between text-green-600 bg-green-50 rounded-lg px-3 py-2">
                      <span className="text-sm font-semibold">You save</span>
                      <span className="text-sm font-bold">{ksh(cartSavings)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Shipping</span>
                    <span className="text-green-600 font-semibold">Calculated at checkout</span>
                  </div>
                  <div className="border-t pt-4 flex justify-between font-display font-bold text-lg">
                    <span>Subtotal</span>
                    <span>{ksh(cartSubtotal)}</span>
                  </div>
                </div>

                <Link href="/checkout">
                  <Button className="w-full mb-3" size="lg">
                    Proceed to Checkout <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                </Link>

                <Link href="/apparel">
                  <Button variant="outline" className="w-full" size="lg">
                    Continue Shopping
                  </Button>
                </Link>

                {/* Trust Badges */}
                <div className="mt-8 pt-6 border-t space-y-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-green-500" />
                    <span>Secure checkout</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-green-500" />
                    <span>Free returns within 30 days</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-full bg-green-500" />
                    <span>Premium packaging</span>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
