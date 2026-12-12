import { useRoute, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  CheckCircle2,
  Circle,
  Clock,
  MapPin,
  Package,
  Truck,
  ArrowLeft,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { ksh } from "@/lib/currency";
import PremiumHeader from "@/components/PremiumHeader";
import { AffixLoader } from "@/components/AffixLogoMark";

const STATUS_STEPS = [
  {
    key: "awaiting_payment",
    label: "Awaiting Payment",
    desc: "Complete your payment to confirm the order.",
  },
  {
    key: "pending",
    label: "Order Placed",
    desc: "Payment received. Your order has been confirmed.",
  },
  {
    key: "processing",
    label: "Processing & Customizing",
    desc: "Our team is preparing and customizing your order (3–7 days).",
  },
  { key: "ready_for_delivery", label: "Ready", desc: "" },
  {
    key: "shipped",
    label: "Out for Delivery",
    desc: "Your order is on its way.",
  },
  {
    key: "delivered",
    label: "Delivered",
    desc: "Your order has been delivered.",
  },
];

const PICKUP_STEPS = [
  {
    key: "awaiting_payment",
    label: "Awaiting Payment",
    desc: "Complete your payment to confirm the order.",
  },
  {
    key: "pending",
    label: "Order Placed",
    desc: "Payment received. Your order has been confirmed.",
  },
  {
    key: "processing",
    label: "Processing & Customizing",
    desc: "Our team is preparing and customizing your order (3–7 days).",
  },
  {
    key: "ready_for_delivery",
    label: "Ready for Collection",
    desc: "Your order is ready! Visit us during working hours. Mon–Sat, 9am–6pm.",
  },
  { key: "delivered", label: "Collected", desc: "Order collected. Thank you!" },
];

function stepIndex(
  status: string | null | undefined,
  steps: { key: string }[]
) {
  const idx = steps.findIndex(s => s.key === status);
  return idx === -1 ? 0 : idx;
}

export default function OrderTracking() {
  const [, params] = useRoute("/orders/:id");
  const [, setLocation] = useLocation();
  const orderId = params?.id ? parseInt(params.id) : null;

  const { data: order, isLoading } = trpc.orders.getById.useQuery(
    { id: orderId! },
    { enabled: !!orderId }
  );
  const { data: items = [] } = trpc.orders.getItems.useQuery(
    { orderId: orderId! },
    { enabled: !!orderId }
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <PremiumHeader />
        <div className="py-20">
          <AffixLoader label="Loading order…" />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-background">
        <PremiumHeader />
        <div className="flex items-center justify-center py-32">
          <div className="text-center">
            <h2 className="text-2xl font-semibold mb-2">Order not found</h2>
            <Button onClick={() => setLocation("/dashboard")}>
              Go to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const isPickup =
    order.shippingMethod === "In Store Pick Up" ||
    order.shippingAddress === "In Store Pick Up";
  const steps = isPickup ? PICKUP_STEPS : STATUS_STEPS;
  const current = stepIndex(order.status, steps);
  const isCancelled = order.status === "cancelled";

  return (
    <div className="min-h-screen bg-background">
      <PremiumHeader />

      <div className="border-b bg-muted/30">
        <div className="container py-8">
          <button
            onClick={() => setLocation("/dashboard")}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4"
          >
            <ArrowLeft className="w-5 h-5" />
            My Orders
          </button>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl md:text-4xl font-display font-bold">
                Order Status
              </h1>
              <p className="text-muted-foreground mt-1">{order.orderNumber}</p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                isCancelled
                  ? "bg-red-100 text-red-700"
                  : order.status === "delivered"
                    ? "bg-purple-100 text-purple-700"
                    : order.status === "ready_for_delivery"
                      ? "bg-green-100 text-green-700"
                      : order.status === "awaiting_payment"
                        ? "bg-yellow-100 text-yellow-700"
                        : "bg-blue-100 text-blue-700"
              }`}
            >
              {isCancelled
                ? "Cancelled"
                : order.status === "awaiting_payment"
                  ? "Awaiting Payment"
                  : order.status?.replace(/_/g, " ")}
            </span>
          </div>
        </div>
      </div>

      <div className="container py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Status timeline */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="p-6">
              <h2 className="text-lg font-semibold mb-6">Order Progress</h2>

              {order.status === "awaiting_payment" && (
                <div className="mb-5 p-4 bg-yellow-50 border border-yellow-200 rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-yellow-800">
                      Payment required
                    </p>
                    <p className="text-xs text-yellow-700 mt-0.5">
                      Complete your payment to confirm this order.
                    </p>
                  </div>
                  <a href={`/checkout?orderId=${order.id}`}>
                    <Button
                      size="sm"
                      className="bg-accent text-white flex-shrink-0"
                    >
                      Pay Now
                    </Button>
                  </a>
                </div>
              )}
              {isCancelled ? (
                <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
                  <Circle className="w-5 h-5 text-red-500" />
                  <p className="text-sm text-red-700 font-medium">
                    This order has been cancelled.
                  </p>
                </div>
              ) : (
                <div className="relative">
                  {steps.map((step, idx) => {
                    const done = idx < current;
                    const active = idx === current;
                    const upcoming = idx > current;
                    return (
                      <div key={step.key} className="flex gap-4 mb-6 last:mb-0">
                        {/* Line + icon */}
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                              done
                                ? "bg-accent text-white"
                                : active
                                  ? "bg-accent/20 border-2 border-accent"
                                  : "bg-muted border-2 border-border"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="w-5 h-5" />
                            ) : active ? (
                              <Clock className="w-4 h-4 text-accent" />
                            ) : (
                              <Circle className="w-4 h-4 text-muted-foreground" />
                            )}
                          </div>
                          {idx < steps.length - 1 && (
                            <div
                              className={`w-0.5 flex-1 mt-1 min-h-[24px] ${done ? "bg-accent" : "bg-border"}`}
                            />
                          )}
                        </div>
                        {/* Content */}
                        <div className="pb-6">
                          <p
                            className={`font-semibold ${upcoming ? "text-muted-foreground" : "text-foreground"}`}
                          >
                            {step.label}
                            {active && step.key === "processing" && (
                              <span className="ml-2 text-xs font-normal text-accent">
                                (In progress)
                              </span>
                            )}
                          </p>
                          {(done || active) && step.desc && (
                            <p className="text-sm text-muted-foreground mt-0.5">
                              {step.desc}
                            </p>
                          )}
                          {done && idx === 0 && (
                            <p className="text-xs text-muted-foreground mt-1">
                              {new Date(order.createdAt).toLocaleString(
                                "en-KE",
                                { dateStyle: "medium", timeStyle: "short" }
                              )}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Shipping info */}
            <Card className="p-6">
              <h2 className="text-lg font-semibold mb-4">
                {isPickup ? "Pick Up Details" : "Delivery Details"}
              </h2>
              {isPickup ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Pickup Location</p>
                      <p className="text-sm text-muted-foreground">
                        Affix Store, Nairobi
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Working Hours</p>
                      <p className="text-sm text-muted-foreground">
                        Monday – Saturday, 9am – 6pm
                      </p>
                    </div>
                  </div>
                  {order.status === "ready_for_delivery" && (
                    <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-xl">
                      <p className="text-sm font-semibold text-green-800">
                        Your order is ready for collection!
                      </p>
                      <p className="text-xs text-green-700 mt-1">
                        Please bring your order number ({order.orderNumber})
                        when you come to collect.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <Truck className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Shipping Zone</p>
                      <p className="text-sm text-muted-foreground">
                        {order.shippingMethod}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium text-sm">Delivery Address</p>
                      <p className="text-sm text-muted-foreground">
                        {order.shippingAddress}
                      </p>
                    </div>
                  </div>
                  {order.trackingNumber && (
                    <div className="flex items-start gap-3">
                      <Package className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-sm">Tracking Number</p>
                        <p className="text-sm text-muted-foreground font-mono">
                          {order.trackingNumber}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          {/* Order summary */}
          <div className="lg:col-span-1">
            <Card className="p-6 sticky top-24">
              <h2 className="text-lg font-semibold mb-4">Order Summary</h2>
              <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
                {items.map(item => (
                  <div key={item.id} className="flex justify-between text-sm">
                    <div>
                      <p className="font-medium">Item #{item.productId}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.size && `Size: ${item.size}`}
                        {item.size && item.color ? " · " : ""}
                        {item.color && `Color: ${item.color}`}
                        {` × ${item.quantity}`}
                      </p>
                    </div>
                    <p className="font-semibold">
                      {ksh(
                        parseFloat(String(item.pricePerUnit)) * item.quantity
                      )}
                    </p>
                  </div>
                ))}
              </div>
              <div className="border-t pt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{ksh(order.subtotal)}</span>
                </div>
                {parseFloat(String(order.shippingCost ?? 0)) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Shipping</span>
                    <span>{ksh(order.shippingCost!)}</span>
                  </div>
                )}
                <div className="border-t pt-2 flex justify-between font-bold text-lg">
                  <span>Total</span>
                  <span>{ksh(order.total)}</span>
                </div>
              </div>

              <div className="mt-6">
                <p className="text-xs text-muted-foreground">
                  Placed on{" "}
                  {new Date(order.createdAt).toLocaleDateString("en-KE", {
                    dateStyle: "medium",
                  })}
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
