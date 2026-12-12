import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import {
  ListingCardSkeleton,
  ProductCardSkeleton,
  ListingsGridSkeleton,
  ProductsGridSkeleton,
  BookingCardSkeleton,
  BookingsListSkeleton,
  CartItemSkeleton,
  CartListSkeleton,
} from "./SkeletonLoaders";

describe("Skeleton Loading Components", () => {
  describe("ListingCardSkeleton", () => {
    it("renders a single listing card skeleton", () => {
      const { container } = render(<ListingCardSkeleton />);
      expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
      expect(container.querySelectorAll(".h-")).length > 0;
    });
  });

  describe("ProductCardSkeleton", () => {
    it("renders a single product card skeleton", () => {
      const { container } = render(<ProductCardSkeleton />);
      expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    });
  });

  describe("ListingsGridSkeleton", () => {
    it("renders multiple listing skeletons with default count", () => {
      const { container } = render(<ListingsGridSkeleton />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(6);
    });

    it("renders custom number of listing skeletons", () => {
      const { container } = render(<ListingsGridSkeleton count={3} />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(3);
    });
  });

  describe("ProductsGridSkeleton", () => {
    it("renders multiple product skeletons with default count", () => {
      const { container } = render(<ProductsGridSkeleton />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(8);
    });

    it("renders custom number of product skeletons", () => {
      const { container } = render(<ProductsGridSkeleton count={4} />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(4);
    });
  });

  describe("BookingCardSkeleton", () => {
    it("renders a single booking card skeleton", () => {
      const { container } = render(<BookingCardSkeleton />);
      expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    });
  });

  describe("BookingsListSkeleton", () => {
    it("renders multiple booking skeletons with default count", () => {
      const { container } = render(<BookingsListSkeleton />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(3);
    });

    it("renders custom number of booking skeletons", () => {
      const { container } = render(<BookingsListSkeleton count={5} />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(5);
    });
  });

  describe("CartItemSkeleton", () => {
    it("renders a single cart item skeleton", () => {
      const { container } = render(<CartItemSkeleton />);
      expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    });
  });

  describe("CartListSkeleton", () => {
    it("renders multiple cart item skeletons with default count", () => {
      const { container } = render(<CartListSkeleton />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(3);
    });

    it("renders custom number of cart item skeletons", () => {
      const { container } = render(<CartListSkeleton count={2} />);
      const skeletons = container.querySelectorAll(".animate-pulse");
      expect(skeletons.length).toBe(2);
    });
  });
});
