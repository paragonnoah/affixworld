import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Home,
  Car,
  ShoppingBag,
  Plus,
  Edit,
  BarChart3,
  DollarSign,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { ksh } from "@/lib/currency";

export default function VendorDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("stays");

  // Add Stay form state
  const [showAddStayForm, setShowAddStayForm] = useState(false);
  const [stayTitle, setStayTitle] = useState("");
  const [stayLocation, setStayLocation] = useState("");
  const [stayMinimum, setStayMinimum] = useState("");
  const [stayPrice, setStayPrice] = useState("");
  const [stayMaxGuests, setStayMaxGuests] = useState("");
  const [stayDescription, setStayDescription] = useState("");

  // Add Ride form state
  const [showAddRideForm, setShowAddRideForm] = useState(false);
  const [rideMake, setRideMake] = useState("");
  const [rideModel, setRideModel] = useState("");
  const [rideYear, setRideYear] = useState("");
  const [rideMinimum, setRideMinimum] = useState("");
  const [ridePrice, setRidePrice] = useState("");
  const [rideDescription, setRideDescription] = useState("");

  // Add Product form state (admin only)
  const [showAddProductForm, setShowAddProductForm] = useState(false);
  const [productName, setProductName] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productGender, setProductGender] = useState<"male" | "female" | "kids" | "unisex">("unisex");
  const [productPrice, setProductPrice] = useState("");
  const [productDescription, setProductDescription] = useState("");

  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();

  const { data: myStays = [] } = trpc.stays.getHostStays.useQuery();
  const { data: myRides = [] } = trpc.rides.getHostRides.useQuery();
  const { data: myProducts = [] } = trpc.apparel.getVendorProducts.useQuery(
    undefined,
    { enabled: isAdmin }
  );

  const createStayMutation = trpc.stays.create.useMutation({
    onSuccess: () => {
      toast.success("Stay listing created! It is pending admin approval.");
      setShowAddStayForm(false);
      setStayTitle("");
      setStayLocation("");
      setStayPrice("");
      setStayMinimum("");
      setStayMaxGuests("");
      setStayDescription("");
      utils.stays.getHostStays.invalidate();
    },
    onError: (err) => {
      toast.error(err.message ?? "Failed to create stay listing");
    },
  });

  const createRideMutation = trpc.rides.create.useMutation({
    onSuccess: () => {
      toast.success("Ride listing created! It is pending admin approval.");
      setShowAddRideForm(false);
      setRideMake("");
      setRideModel("");
      setRideYear("");
      setRidePrice("");
      setRideMinimum("");
      setRideDescription("");
      utils.rides.getHostRides.invalidate();
    },
    onError: (err) => {
      toast.error(err.message ?? "Failed to create ride listing");
    },
  });

  const createProductMutation = trpc.apparel.create.useMutation({
    onSuccess: () => {
      toast.success("Product created! It is pending admin approval.");
      setShowAddProductForm(false);
      setProductName("");
      setProductCategory("");
      setProductGender("unisex");
      setProductPrice("");
      setProductDescription("");
      utils.apparel.getVendorProducts.invalidate();
    },
    onError: (err) => {
      toast.error(err.message ?? "Failed to create product");
    },
  });

  const handleCreateStay = () => {
    if (!stayTitle || !stayLocation || !stayPrice || !stayMaxGuests || !Number.isInteger(Number(stayMinimum)) || Number(stayMinimum) < 1) {
      toast.error("Please fill in all required fields");
      return;
    }
    createStayMutation.mutate({
      title: stayTitle,
      location: stayLocation,
      pricePerNight: parseFloat(stayPrice),
      minimumBookingDays: Number(stayMinimum),
      maxGuests: parseInt(stayMaxGuests),
      description: stayDescription || undefined,
    });
  };

  const handleCreateRide = () => {
    if (!rideMake || !rideModel || !rideYear || !ridePrice || !Number.isInteger(Number(rideMinimum)) || Number(rideMinimum) < 1) {
      toast.error("Please fill in all required fields");
      return;
    }
    createRideMutation.mutate({
      title: `${rideYear} ${rideMake} ${rideModel}`,
      make: rideMake,
      model: rideModel,
      year: parseInt(rideYear),
      pricePerDay: parseFloat(ridePrice),
      minimumBookingDays: Number(rideMinimum),
      description: rideDescription || undefined,
    });
  };

  const handleCreateProduct = () => {
    if (!productName || !productCategory || !productPrice) {
      toast.error("Please fill in all required fields");
      return;
    }
    createProductMutation.mutate({
      name: productName,
      category: productCategory,
      gender: productGender,
      price: parseFloat(productPrice),
      description: productDescription || undefined,
    });
  };

  if (!user || (user.role !== "host" && user.role !== "admin")) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">
            You don't have access to the host dashboard. Become a host from your dashboard first.
          </p>
          <a href="/dashboard">
            <Button>Go to Dashboard</Button>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-muted/30">
        <div className="container py-8">
          <h1 className="text-4xl font-display font-bold mb-2">
            Host Dashboard
          </h1>
          <p className="text-lg text-muted-foreground">
            Manage your listings and track performance
          </p>
        </div>
      </div>

      <div className="container py-8">
        {/* Stats */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <Card className="card-premium p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  Total Listings
                </p>
                <p className="text-3xl font-display font-bold">
                  {myStays.length + myRides.length + (isAdmin ? myProducts.length : 0)}
                </p>
              </div>
              <BarChart3 className="w-8 h-8 text-accent" />
            </div>
          </Card>

          <Card className="card-premium p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  Stay Listings
                </p>
                <p className="text-3xl font-display font-bold">{myStays.length}</p>
              </div>
              <Home className="w-8 h-8 text-accent" />
            </div>
          </Card>

          <Card className="card-premium p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">
                  Ride Listings
                </p>
                <p className="text-3xl font-display font-bold">{myRides.length}</p>
              </div>
              <Car className="w-8 h-8 text-accent" />
            </div>
          </Card>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className={`grid w-full mb-8 ${isAdmin ? "grid-cols-3" : "grid-cols-2"}`}>
            <TabsTrigger value="stays" className="gap-2">
              <Home className="w-4 h-4" />
              <span>Stays ({myStays.length})</span>
            </TabsTrigger>
            <TabsTrigger value="rides" className="gap-2">
              <Car className="w-4 h-4" />
              <span>Rides ({myRides.length})</span>
            </TabsTrigger>
            {isAdmin && (
              <TabsTrigger value="apparel" className="gap-2">
                <ShoppingBag className="w-4 h-4" />
                <span>Royale Wear ({myProducts.length})</span>
              </TabsTrigger>
            )}
          </TabsList>

          {/* Stays Tab */}
          <TabsContent value="stays">
            <div className="mb-6">
              <Button
                onClick={() => setShowAddStayForm(!showAddStayForm)}
                className="gap-2"
              >
                <Plus className="w-4 h-4" />
                Add New Stay
              </Button>
            </div>

            {showAddStayForm && (
              <Card className="card-premium p-6 mb-8">
                <h3 className="text-xl font-display font-semibold mb-4">
                  Add New Stay Listing
                </h3>
                <div className="space-y-4">
                  <div>
                    <Label>Title *</Label>
                    <Input
                      placeholder="Luxury Apartment in Downtown"
                      value={stayTitle}
                      onChange={(e) => setStayTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Location *</Label>
                    <Input
                      placeholder="New York, NY"
                      value={stayLocation}
                      onChange={(e) => setStayLocation(e.target.value)}
                    />
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <Label>Payout per Night *</Label>
                      <Input
                        type="number"
                        placeholder="150"
                        value={stayPrice}
                        onChange={(e) => setStayPrice(e.target.value)}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">
                        This is the payout amount. A 10% commission will be added to the client price.
                      </p>
                    </div>
                    <div>
                      <Label>Max Guests *</Label>
                      <Input
                        type="number"
                        placeholder="4"
                        value={stayMaxGuests}
                        onChange={(e) => setStayMaxGuests(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="stay-minimum">Minimum booking days *</Label>
                    <Input id="stay-minimum" type="number" min="1" max="365" step="1" required value={stayMinimum} onChange={e => setStayMinimum(e.target.value)} />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      placeholder="Describe your property..."
                      value={stayDescription}
                      onChange={(e) => setStayDescription(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleCreateStay}
                      disabled={createStayMutation.isPending}
                    >
                      {createStayMutation.isPending ? "Creating..." : "Create Listing"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowAddStayForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            <div className="space-y-4">
              {myStays.length === 0 ? (
                <Card className="card-premium p-12 text-center">
                  <Home className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-semibold mb-2">
                    No stay listings yet
                  </h3>
                  <p className="text-muted-foreground">
                    Create your first listing to get started
                  </p>
                </Card>
              ) : (
                myStays.map((stay) => (
                  <Card key={stay.id} className="card-premium p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-lg font-display font-semibold mb-2">
                          {stay.title}
                        </h3>
                        <p className="text-muted-foreground mb-3">
                          {stay.location}
                        </p>
                        <div className="flex gap-4 text-sm">
                          <span>{ksh(stay.pricePerNight)}/night</span>
                          <span>{stay.bedrooms === 0 ? "Studio" : `${stay.bedrooms ?? 0} bedroom${(stay.bedrooms ?? 0) !== 1 ? "s" : ""}`}</span>
                          <span>{stay.maxGuests} guests</span>
                          <span className="px-2 py-0.5 rounded-full text-xs bg-muted capitalize">
                            {stay.status}
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline">
                          <Edit className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          {/* Rides Tab */}
          <TabsContent value="rides">
            <div className="mb-6">
              <Button
                onClick={() => setShowAddRideForm(!showAddRideForm)}
                className="gap-2"
              >
                <Plus className="w-4 h-4" />
                Add New Vehicle
              </Button>
            </div>

            {showAddRideForm && (
              <Card className="card-premium p-6 mb-8">
                <h3 className="text-xl font-display font-semibold mb-4">
                  Add New Vehicle Listing
                </h3>
                <div className="space-y-4">
                  <div className="grid md:grid-cols-3 gap-4">
                    <div>
                      <Label>Make *</Label>
                      <Input
                        placeholder="Toyota"
                        value={rideMake}
                        onChange={(e) => setRideMake(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Model *</Label>
                      <Input
                        placeholder="Camry"
                        value={rideModel}
                        onChange={(e) => setRideModel(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Year *</Label>
                      <Input
                        type="number"
                        placeholder="2022"
                        value={rideYear}
                        onChange={(e) => setRideYear(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Payout per Day *</Label>
                    <Input
                      type="number"
                      placeholder="85"
                      value={ridePrice}
                      onChange={(e) => setRidePrice(e.target.value)}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      This is the payout amount. A 10% commission will be added to the client price.
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="ride-minimum">Minimum booking days *</Label>
                    <Input id="ride-minimum" type="number" min="1" max="365" step="1" required value={rideMinimum} onChange={e => setRideMinimum(e.target.value)} />
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      placeholder="Describe your vehicle..."
                      value={rideDescription}
                      onChange={(e) => setRideDescription(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleCreateRide}
                      disabled={createRideMutation.isPending}
                    >
                      {createRideMutation.isPending ? "Creating..." : "Create Listing"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowAddRideForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            <div className="space-y-4">
              {myRides.length === 0 ? (
                <Card className="card-premium p-12 text-center">
                  <Car className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-semibold mb-2">
                    No vehicle listings yet
                  </h3>
                  <p className="text-muted-foreground">
                    Add your first vehicle to start renting
                  </p>
                </Card>
              ) : (
                myRides.map((ride) => (
                  <Card key={ride.id} className="card-premium p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-lg font-display font-semibold mb-2">
                          {ride.make} {ride.model}
                        </h3>
                        <p className="text-muted-foreground mb-3">
                          {ride.year}
                        </p>
                        <div className="flex gap-4 text-sm">
                          <span>{ksh(ride.pricePerDay)}/day</span>
                          <span className="px-2 py-0.5 rounded-full text-xs bg-muted capitalize">
                            {ride.status}
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline">
                          <Edit className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          {/* Apparel Tab — admin only */}
          {isAdmin && <TabsContent value="apparel">
            <div className="mb-6">
              <Button
                onClick={() => setShowAddProductForm(!showAddProductForm)}
                className="gap-2"
              >
                <Plus className="w-4 h-4" />
                Add New Product
              </Button>
            </div>

            {showAddProductForm && (
              <Card className="card-premium p-6 mb-8">
                <h3 className="text-xl font-display font-semibold mb-4">
                  Add Royale Wear Product
                </h3>
                <div className="space-y-4">
                  <div>
                    <Label>Product Name *</Label>
                    <Input
                      placeholder="Affix Classic Tee"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                    />
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <Label>Category *</Label>
                      <Input
                        placeholder="Tops"
                        value={productCategory}
                        onChange={(e) => setProductCategory(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Price *</Label>
                      <Input
                        type="number"
                        placeholder="49.99"
                        value={productPrice}
                        onChange={(e) => setProductPrice(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>For</Label>
                    <div className="flex gap-2 mt-2">
                      {(["unisex", "male", "female", "kids"] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setProductGender(g)}
                          className={`px-4 py-2 rounded-lg border-2 text-sm font-semibold capitalize transition-all ${
                            productGender === g
                              ? "border-accent bg-accent text-white"
                              : "border-border hover:border-accent"
                          }`}
                        >
                          {g === "male" ? "Men" : g === "female" ? "Women" : g === "kids" ? "Kids" : "Unisex"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label>Description</Label>
                    <Textarea
                      placeholder="Describe your product..."
                      value={productDescription}
                      onChange={(e) => setProductDescription(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleCreateProduct}
                      disabled={createProductMutation.isPending}
                    >
                      {createProductMutation.isPending ? "Creating..." : "Create Product"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setShowAddProductForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            <div className="space-y-4">
              {myProducts.length === 0 ? (
                <Card className="card-premium p-12 text-center">
                  <ShoppingBag className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-semibold mb-2">
                    No products yet
                  </h3>
                  <p className="text-muted-foreground">
                    Add the first Royale Wear product to the store
                  </p>
                </Card>
              ) : (
                myProducts.map((product) => (
                  <Card key={product.id} className="card-premium p-6">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="text-lg font-display font-semibold mb-2">
                          {product.name}
                        </h3>
                        <p className="text-muted-foreground mb-3">
                          {product.category}
                        </p>
                        <div className="flex gap-4 text-sm">
                          <span>{ksh(product.price)}</span>
                          <span>In Stock: {product.inventory ?? 0}</span>
                          <span className="px-2 py-0.5 rounded-full text-xs bg-muted capitalize">
                            {product.status}
                          </span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline">
                          <Edit className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>}
        </Tabs>
      </div>
    </div>
  );
}
