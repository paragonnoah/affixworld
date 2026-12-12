import { Skeleton } from "@/components/ui/skeleton";

/**
 * Skeleton loader for a single stay/ride listing card
 */
export function ListingCardSkeleton() {
  return (
    <div className="rounded-lg overflow-hidden border bg-card animate-pulse">
      {/* Image skeleton */}
      <Skeleton className="w-full h-48" />
      
      {/* Content skeleton */}
      <div className="p-4 space-y-3">
        {/* Title */}
        <Skeleton className="h-6 w-3/4" />
        
        {/* Location/Description */}
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
        
        {/* Price and details */}
        <div className="flex justify-between items-end pt-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton loader for apparel product card
 */
export function ProductCardSkeleton() {
  return (
    <div className="rounded-lg overflow-hidden border bg-card animate-pulse">
      {/* Image skeleton */}
      <Skeleton className="w-full h-64" />
      
      {/* Content skeleton */}
      <div className="p-4 space-y-3">
        {/* Product name */}
        <Skeleton className="h-5 w-3/4" />
        
        {/* Category */}
        <Skeleton className="h-4 w-1/2" />
        
        {/* Price */}
        <div className="flex justify-between items-end pt-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-4 w-12" />
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton loader for detail page hero section
 */
export function DetailHeroSkeleton() {
  return (
    <div className="w-full h-96 bg-muted rounded-lg overflow-hidden animate-pulse">
      <Skeleton className="w-full h-full" />
    </div>
  );
}

/**
 * Skeleton loader for detail page content
 */
export function DetailContentSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Title and rating */}
      <div className="space-y-3">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
      </div>

      {/* Description */}
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>

      {/* Amenities/Features */}
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>

      {/* Booking form */}
      <div className="space-y-3 border-t pt-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

/**
 * Skeleton loader for listings grid
 */
export function ListingsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <ListingCardSkeleton key={i} />
      ))}
    </div>
  );
}

/**
 * Skeleton loader for products grid
 */
export function ProductsGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}

/**
 * Skeleton loader for search filters
 */
export function FiltersSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton loader for dashboard booking card
 */
export function BookingCardSkeleton() {
  return (
    <div className="border rounded-lg p-6 space-y-4 animate-pulse">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div className="space-y-2 flex-1">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-6 w-20" />
      </div>

      {/* Details */}
      <div className="space-y-2 border-t pt-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>

      {/* Action button */}
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

/**
 * Skeleton loader for dashboard bookings list
 */
export function BookingsListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <BookingCardSkeleton key={i} />
      ))}
    </div>
  );
}

/**
 * Skeleton loader for cart items
 */
export function CartItemSkeleton() {
  return (
    <div className="flex gap-4 p-4 border rounded-lg animate-pulse">
      {/* Image */}
      <Skeleton className="w-24 h-24 rounded" />
      
      {/* Content */}
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-1/4" />
      </div>

      {/* Price and actions */}
      <div className="text-right space-y-2">
        <Skeleton className="h-5 w-16 ml-auto" />
        <Skeleton className="h-8 w-12 ml-auto" />
      </div>
    </div>
  );
}

/**
 * Skeleton loader for cart items list
 */
export function CartListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <CartItemSkeleton key={i} />
      ))}
    </div>
  );
}

/**
 * Skeleton loader for table rows
 */
export function TableRowSkeleton({ columns = 5 }: { columns?: number }) {
  return (
    <tr className="border-b hover:bg-muted/50 animate-pulse">
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} className="px-6 py-4">
          <Skeleton className="h-4 w-full" />
        </td>
      ))}
    </tr>
  );
}

/**
 * Skeleton loader for table
 */
export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <tbody>
            {Array.from({ length: rows }).map((_, i) => (
              <TableRowSkeleton key={i} columns={columns} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
