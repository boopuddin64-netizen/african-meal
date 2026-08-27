import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { 
  Meal, 
  Restaurant, 
  SavedLocation, 
  UserProfile, 
  KitchenStaffProfile,
  CourierProfile,
  ScoredRecommendation, 
  CartItem, 
  Order, 
  MealPeriod, 
  CustomizationOption, 
  Allergen, 
  CountryCuisine, 
  SpiceLevel, 
  DietaryFlag,
  UserRole,
  OrderStatus,
  ThemeMode,
  CourierMessage
} from '../types';
import { 
  MEALS, 
  RESTAURANTS, 
  INITIAL_SAVED_LOCATIONS, 
  INITIAL_USER_PROFILE 
} from '../data/mockData';
import { 
  computeRecommendations, 
  getCurrentMealPeriod 
} from '../services/recommendationEngine';

interface AppContextType {
  // Navigation & Views
  currentView: 'home' | 'discovery' | 'merchant' | 'courier' | 'profile' | 'prd';
  setCurrentView: (view: 'home' | 'discovery' | 'merchant' | 'courier' | 'profile' | 'prd') => void;
  
  // Locations
  savedLocations: SavedLocation[];
  currentLocation: SavedLocation;
  selectLocation: (locationId: string) => void;
  addSavedLocation: (location: Omit<SavedLocation, 'id'>) => void;
  deleteSavedLocation: (locationId: string) => void;
  setDefaultLocation: (locationId: string) => void;
  searchRadiusKm: number;
  setSearchRadiusKm: (km: number) => void;

  // Time & Meal Period
  mealPeriod: MealPeriod;
  setMealPeriod: (period: MealPeriod) => void;
  isSimulatedTime: boolean;
  setIsSimulatedTime: (val: boolean) => void;

  // Recommendations
  recommendations: ScoredRecommendation[];
  skipCount: number;
  showNextRecommendations: () => void;
  rejectMeal: (mealId: string, reason: string) => void;
  weakMatchWarning?: string;
  totalEligibleRecommendations: number;

  // Profile & Preferences & Roles
  userProfile: UserProfile;
  setUserRole: (role: UserRole, options?: { navigate?: boolean }) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  updateUserProfile: (profile: Partial<UserProfile>) => void;
  updateKitchenStaffProfile: (profile: Partial<KitchenStaffProfile>) => void;
  updateCourierProfile: (profile: Partial<CourierProfile>) => void;
  updatePreferences: (newPrefs: Partial<UserProfile['preferences']>) => void;
  toggleAllergen: (allergen: Allergen) => void;
  toggleCuisine: (cuisine: CountryCuisine) => void;
  setSpicePreference: (spice: SpiceLevel) => void;
  addDislikedIngredient: (ingredient: string) => void;
  removeDislikedIngredient: (ingredient: string) => void;
  toggleDietaryFlag: (flag: DietaryFlag) => void;
  updateSafetyNotes: (notes: string) => void;
  resetPreferencesToDefault: () => void;
  sendCourierMessage: (orderId: string, text: string) => void;

  // Modals & UI States
  selectedMeal: Meal | null;
  setSelectedMeal: (meal: Meal | null) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isCheckoutOpen: boolean;
  setIsCheckoutOpen: (open: boolean) => void;
  isPreferenceModalOpen: boolean;
  setIsPreferenceModalOpen: (open: boolean) => void;
  isSafetyModalOpen: boolean;
  setIsSafetyModalOpen: (open: boolean) => void;
  isRestaurantDetailsModalOpen: boolean;
  selectedRestaurantForDetails: Restaurant | null;
  openRestaurantDetails: (restaurant: Restaurant) => void;
  closeRestaurantDetails: () => void;

  // Cart
  cartItems: CartItem[];
  addToCart: (meal: Meal, customizations?: CustomizationOption[], instructions?: string) => void;
  removeFromCart: (cartItemId: string) => void;
  updateCartQuantity: (cartItemId: string, delta: number) => void;
  clearCart: () => void;
  cartSubtotal: number;
  cartDeliveryFee: number;
  cartServiceFee: number;
  cartTotal: number;

  // Orders & Active Delivery
  orders: Order[];
  activeOrder: Order | null;
  setActiveOrder: (order: Order | null) => void;
  placeOrder: (fulfillmentMethod: 'delivery' | 'pickup') => Order;
  submitOrderRating: (orderId: string, foodRating: number, restaurantRating: number, deliveryRating: number, feedbackTags: string[]) => void;
  cancelActiveOrder: (orderId: string) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;

  // Merchant Portal State & Stock Management
  activeMerchantRestaurantId: string;
  setActiveMerchantRestaurantId: (id: string) => void;
  merchantRestaurants: Restaurant[];
  toggleMealAvailability: (mealId: string) => void;
  updateMealStock: (mealId: string, countOrDelta: number, isAbsolute?: boolean) => void;
  batchStockUpMeals: (restaurantId: string, defaultCount?: number) => void;
  toggleRestaurantOpenStatus: (restaurantId: string) => void;
  toggleOrderAcceptanceMode: (restaurantId: string) => void;
  updateRestaurantDetails: (restaurantId: string, updates: Partial<Restaurant>) => void;

  // Tap Efficiency Counter (≤21 taps UX target)
  tapCount: number;
  recordTap: (actionDescription?: string) => void;
  resetTapCount: () => void;
  recentTapLogs: string[];

  // Helpers
  allMeals: Meal[];
  allRestaurants: Restaurant[];
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Navigation
  const [currentView, setCurrentView] = useState<'home' | 'discovery' | 'merchant' | 'profile' | 'prd'>('home');

  // Location
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>(INITIAL_SAVED_LOCATIONS);
  const [currentLocationId, setCurrentLocationId] = useState<string>('loc_ph_1');
  const [searchRadiusKm, setSearchRadiusKm] = useState<number>(10);

  // Time & Meal Period
  const [mealPeriod, setMealPeriod] = useState<MealPeriod>(() => getCurrentMealPeriod());
  const [isSimulatedTime, setIsSimulatedTime] = useState<boolean>(false);

  // User Profile
  const [userProfile, setUserProfile] = useState<UserProfile>(INITIAL_USER_PROFILE);

  // Restaurants & Meals state
  const [allRestaurants, setAllRestaurants] = useState<Restaurant[]>(RESTAURANTS);
  const [allMeals, setAllMeals] = useState<Meal[]>(MEALS);

  // Recommendation skip
  const [skipCount, setSkipCount] = useState<number>(0);

  // Modals
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [isPreferenceModalOpen, setIsPreferenceModalOpen] = useState<boolean>(false);
  const [isSafetyModalOpen, setIsSafetyModalOpen] = useState<boolean>(false);
  const [isRestaurantDetailsModalOpen, setIsRestaurantDetailsModalOpen] = useState<boolean>(false);
  const [selectedRestaurantForDetails, setSelectedRestaurantForDetails] = useState<Restaurant | null>(null);

  const openRestaurantDetails = (restaurant: Restaurant) => {
    recordTap(`Opened restaurant details for ${restaurant.name}`);
    setSelectedRestaurantForDetails(restaurant);
    setIsRestaurantDetailsModalOpen(true);
  };

  const closeRestaurantDetails = () => {
    setIsRestaurantDetailsModalOpen(false);
  };

  // Cart
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  // Orders
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  // Merchant portal
  const [activeMerchantRestaurantId, setActiveMerchantRestaurantId] = useState<string>('rest_ph_1');

  // Tap tracking
  const [tapCount, setTapCount] = useState<number>(1); // Started at 1 on initial load
  const [recentTapLogs, setRecentTapLogs] = useState<string[]>(['Opened App']);

  // Role & Theme
  const [theme, setTheme] = useState<ThemeMode>(() => userProfile.theme || 'light');

  // Apply theme class to document root
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => {
      const next = prev === 'light' ? 'dark' : 'light';
      setUserProfile(u => ({ ...u, theme: next }));
      return next;
    });
    recordTap('Toggled dark/light theme');
  };

  const setUserRole = (newRole: UserRole, options?: { navigate?: boolean }) => {
    recordTap(`Switched user role to ${newRole}`);
    setUserProfile(prev => ({ ...prev, role: newRole }));
    if (options?.navigate !== false) {
      if (newRole === 'restaurant_staff') {
        setCurrentView('merchant');
      } else if (newRole === 'courier') {
        setCurrentView('courier');
      } else if (newRole === 'customer') {
        if (currentView === 'merchant' || currentView === 'courier') {
          setCurrentView('home');
        }
      }
    }
  };

  const sendCourierMessage = (orderId: string, text: string) => {
    if (!text.trim()) return;
    recordTap('Sent message to courier');
    const newMsg: CourierMessage = {
      id: `msg_${Date.now()}`,
      sender: 'customer',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setOrders(prev => prev.map(ord => {
      if (ord.id === orderId) {
        return {
          ...ord,
          courierMessages: [...(ord.courierMessages || []), newMsg]
        };
      }
      return ord;
    }));

    if (activeOrder && activeOrder.id === orderId) {
      setActiveOrder(prev => prev ? {
        ...prev,
        courierMessages: [...(prev.courierMessages || []), newMsg]
      } : null);

      // Automated simulated courier response after 1.8s
      setTimeout(() => {
        const replies = [
          "Got it! I am just approaching the estate gate now.",
          "Noted, thanks for letting me know! Will keep food upright and hot.",
          "Understood! Calling you upon arrival in 3 minutes.",
          "Confirmed! Food is safe in the thermal delivery pack."
        ];
        const randomReply = replies[Math.floor(Math.random() * replies.length)];
        const courierReply: CourierMessage = {
          id: `msg_courier_${Date.now()}`,
          sender: 'courier',
          text: randomReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        setActiveOrder(curr => curr ? {
          ...curr,
          courierMessages: [...(curr.courierMessages || []), courierReply]
        } : null);

        setOrders(currOrders => currOrders.map(o => o.id === orderId ? {
          ...o,
          courierMessages: [...(o.courierMessages || []), courierReply]
        } : o));
      }, 1800);
    }
  };

  const currentLocation = useMemo(() => {
    return savedLocations.find(l => l.id === currentLocationId) || savedLocations[0];
  }, [savedLocations, currentLocationId]);

  const recordTap = (actionDescription?: string) => {
    setTapCount(prev => prev + 1);
    if (actionDescription) {
      setRecentTapLogs(prev => [actionDescription, ...prev.slice(0, 14)]);
    }
  };

  const resetTapCount = () => {
    setTapCount(1);
    setRecentTapLogs(['Opened App']);
  };

  const selectLocation = (locationId: string) => {
    recordTap(`Changed location to ${locationId}`);
    setCurrentLocationId(locationId);
    setSkipCount(0); // Reset recommendations for new location
  };

  const addSavedLocation = (location: Omit<SavedLocation, 'id'>) => {
    const newLoc: SavedLocation = {
      ...location,
      id: `loc_${Date.now()}`
    };
    setSavedLocations(prev => [...prev, newLoc]);
    setCurrentLocationId(newLoc.id);
  };

  const deleteSavedLocation = (locationId: string) => {
    recordTap('Deleted saved location');
    setSavedLocations(prev => prev.filter(l => l.id !== locationId));
    if (currentLocationId === locationId) {
      const remaining = savedLocations.filter(l => l.id !== locationId);
      if (remaining.length > 0) {
        setCurrentLocationId(remaining[0].id);
      }
    }
  };

  const setDefaultLocation = (locationId: string) => {
    recordTap('Set default location');
    setSavedLocations(prev => prev.map(l => ({
      ...l,
      isDefault: l.id === locationId
    })));
    setCurrentLocationId(locationId);
  };

  const updateUserProfile = (profile: Partial<UserProfile>) => {
    recordTap('Updated user profile details');
    setUserProfile(prev => ({
      ...prev,
      ...profile
    }));
  };

  const updateKitchenStaffProfile = (profile: Partial<KitchenStaffProfile>) => {
    recordTap('Updated kitchen staff profile details');
    setUserProfile(prev => ({
      ...prev,
      kitchenStaff: prev.kitchenStaff ? { ...prev.kitchenStaff, ...profile } : undefined
    }));
  };

  const updateCourierProfile = (profile: Partial<CourierProfile>) => {
    recordTap('Updated courier rider profile details');
    setUserProfile(prev => ({
      ...prev,
      courier: prev.courier ? { ...prev.courier, ...profile } : undefined
    }));
  };

  const addDislikedIngredient = (ingredient: string) => {
    const trimmed = ingredient.trim();
    if (!trimmed) return;
    recordTap(`Added avoided ingredient: ${trimmed}`);
    setUserProfile(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        dislikedIngredients: Array.from(new Set([...prev.preferences.dislikedIngredients, trimmed]))
      }
    }));
  };

  const removeDislikedIngredient = (ingredient: string) => {
    recordTap(`Removed avoided ingredient: ${ingredient}`);
    setUserProfile(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        dislikedIngredients: prev.preferences.dislikedIngredients.filter(i => i.toLowerCase() !== ingredient.toLowerCase())
      }
    }));
  };

  const toggleDietaryFlag = (flag: DietaryFlag) => {
    recordTap(`Toggled dietary flag: ${flag}`);
    setUserProfile(prev => {
      const exists = prev.preferences.dietaryFlags.includes(flag);
      const updated = exists 
        ? prev.preferences.dietaryFlags.filter(f => f !== flag)
        : [...prev.preferences.dietaryFlags, flag];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          dietaryFlags: updated
        }
      };
    });
  };

  const updateSafetyNotes = (notes: string) => {
    setUserProfile(prev => ({
      ...prev,
      safety: {
        ...prev.safety,
        notes
      }
    }));
  };

  // Recommendations computation
  const { recommendations, totalEligible: totalEligibleRecommendations, weakMatchWarning } = useMemo(() => {
    return computeRecommendations({
      meals: allMeals,
      restaurants: allRestaurants,
      userProfile,
      currentLocation,
      activeMealPeriod: mealPeriod,
      maxDistanceKm: searchRadiusKm,
      skipCount,
      count: 3
    });
  }, [allMeals, allRestaurants, userProfile, currentLocation, mealPeriod, searchRadiusKm, skipCount]);

  const showNextRecommendations = () => {
    recordTap('Show me something else');
    setSkipCount(prev => prev + 3);
  };

  const rejectMeal = (mealId: string, reason: string) => {
    recordTap(`Not interested in meal (${reason})`);
    setUserProfile(prev => ({
      ...prev,
      behavior: {
        ...prev.behavior,
        rejectedMealIds: [
          ...prev.behavior.rejectedMealIds,
          { mealId, reason, timestamp: new Date().toISOString() }
        ]
      }
    }));
  };

  // Profile preferences modifications
  const updatePreferences = (newPrefs: Partial<UserProfile['preferences']>) => {
    setUserProfile(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ...newPrefs
      }
    }));
  };

  const toggleAllergen = (allergen: Allergen) => {
    recordTap(`Toggled allergen: ${allergen}`);
    setUserProfile(prev => {
      const exists = prev.safety.allergies.includes(allergen);
      const updatedAllergies = exists
        ? prev.safety.allergies.filter(a => a !== allergen)
        : [...prev.safety.allergies, allergen];
      return {
        ...prev,
        safety: {
          ...prev.safety,
          allergies: updatedAllergies
        }
      };
    });
  };

  const toggleCuisine = (cuisine: CountryCuisine) => {
    recordTap(`Toggled cuisine preference: ${cuisine}`);
    setUserProfile(prev => {
      const exists = prev.preferences.explicitCuisines.includes(cuisine);
      const updated = exists
        ? prev.preferences.explicitCuisines.filter(c => c !== cuisine)
        : [...prev.preferences.explicitCuisines, cuisine];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          explicitCuisines: updated
        }
      };
    });
  };

  const setSpicePreference = (spice: SpiceLevel) => {
    recordTap(`Changed spice preference to ${spice}`);
    setUserProfile(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        preferredSpiceLevel: spice
      }
    }));
  };

  const resetPreferencesToDefault = () => {
    setUserProfile(INITIAL_USER_PROFILE);
    setSkipCount(0);
  };

  // Cart operations
  const addToCart = (meal: Meal, customizations: CustomizationOption[] = [], instructions?: string) => {
    recordTap(`Added ${meal.name} to cart`);
    const restaurant = allRestaurants.find(r => r.id === meal.restaurantId) || allRestaurants[0];
    const basePrice = currentLocation.currency === 'NGN' ? meal.priceNGN : meal.priceGBP;
    const customDelta = customizations.reduce((acc, c) => acc + (currentLocation.currency === 'NGN' ? c.priceDelta : (c.priceDelta > 20 ? c.priceDelta / 400 : c.priceDelta)), 0);
    const itemPrice = basePrice + customDelta;

    const newItem: CartItem = {
      id: `cart_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      meal,
      restaurant,
      quantity: 1,
      selectedCustomizations: customizations,
      itemPrice,
      specialInstructions: instructions
    };

    setCartItems(prev => [...prev, newItem]);
    setIsCartOpen(true);
  };

  const removeFromCart = (cartItemId: string) => {
    recordTap('Removed item from cart');
    setCartItems(prev => prev.filter(item => item.id !== cartItemId));
  };

  const updateCartQuantity = (cartItemId: string, delta: number) => {
    recordTap('Updated cart quantity');
    setCartItems(prev => {
      return prev.map(item => {
        if (item.id === cartItemId) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : null;
        }
        return item;
      }).filter(Boolean) as CartItem[];
    });
  };

  const clearCart = () => {
    setCartItems([]);
  };

  const cartSubtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + (item.itemPrice * item.quantity), 0);
  }, [cartItems]);

  const cartDeliveryFee = useMemo(() => {
    if (cartItems.length === 0) return 0;
    const primaryRest = cartItems[0].restaurant;
    return currentLocation.currency === 'NGN' ? primaryRest.deliveryFeeNGN : primaryRest.deliveryFeeGBP;
  }, [cartItems, currentLocation]);

  const cartServiceFee = useMemo(() => {
    if (cartItems.length === 0) return 0;
    return currentLocation.currency === 'NGN' ? 250 : 0.99;
  }, [cartItems, currentLocation]);

  const cartTotal = useMemo(() => {
    if (cartItems.length === 0) return 0;
    return cartSubtotal + cartDeliveryFee + cartServiceFee;
  }, [cartSubtotal, cartDeliveryFee, cartServiceFee]);

  // Order Placement
  const placeOrder = (fulfillmentMethod: 'delivery' | 'pickup'): Order => {
    recordTap(`Placed Order (${fulfillmentMethod})`);
    const primaryRest = cartItems[0]?.restaurant || allRestaurants[0];
    const orderNumber = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder: Order = {
      id: `order_${Date.now()}`,
      orderNumber,
      items: [...cartItems],
      restaurantId: primaryRest.id,
      restaurantName: primaryRest.name,
      fulfillmentMethod,
      deliveryAddress: currentLocation,
      subtotal: cartSubtotal,
      deliveryFee: fulfillmentMethod === 'delivery' ? cartDeliveryFee : 0,
      serviceFee: cartServiceFee,
      total: cartSubtotal + (fulfillmentMethod === 'delivery' ? cartDeliveryFee : 0) + cartServiceFee,
      currency: currentLocation.currency,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
      estimatedDeliveryTime: `${primaryRest.estimatedDeliveryMin}–${primaryRest.estimatedDeliveryMax} mins`,
      driverName: 'Emmanuel O.',
      driverPhone: '+234 802 443 1928'
    };

    // Update behavioral signals: record ordered meal IDs
    cartItems.forEach(item => {
      setUserProfile(prev => {
        const existingIdx = prev.behavior.orderedMealIds.findIndex(o => o.mealId === item.meal.id);
        const updatedList = [...prev.behavior.orderedMealIds];
        if (existingIdx >= 0) {
          updatedList[existingIdx].count += item.quantity;
          updatedList[existingIdx].lastOrderedAt = new Date().toISOString();
        } else {
          updatedList.push({
            mealId: item.meal.id,
            count: item.quantity,
            lastOrderedAt: new Date().toISOString()
          });
        }
        return {
          ...prev,
          behavior: {
            ...prev.behavior,
            orderedMealIds: updatedList
          }
        };
      });
    });

    setOrders(prev => [newOrder, ...prev]);
    setActiveOrder(newOrder);
    setCartItems([]);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);

    return newOrder;
  };

  const submitOrderRating = (
    orderId: string, 
    foodRating: number, 
    restaurantRating: number, 
    deliveryRating: number, 
    feedbackTags: string[]
  ) => {
    recordTap('Submitted feedback rating');
    setOrders(prev => prev.map(ord => {
      if (ord.id === orderId) {
        return {
          ...ord,
          ratingSubmitted: {
            foodRating,
            restaurantRating,
            deliveryRating,
            feedbackTags,
            timestamp: new Date().toISOString()
          }
        };
      }
      return ord;
    }));

    if (activeOrder && activeOrder.id === orderId) {
      setActiveOrder(prev => prev ? {
        ...prev,
        ratingSubmitted: {
          foodRating,
          restaurantRating,
          deliveryRating,
          feedbackTags,
          timestamp: new Date().toISOString()
        }
      } : null);

      // Apply rating signal to behavioral model
      activeOrder.items.forEach(item => {
        setUserProfile(prev => ({
          ...prev,
          behavior: {
            ...prev.behavior,
            ratedMeals: [
              ...prev.behavior.ratedMeals.filter(r => r.mealId !== item.meal.id),
              {
                mealId: item.meal.id,
                rating: foodRating,
                feedback: feedbackTags,
                timestamp: new Date().toISOString()
              }
            ]
          }
        }));
      });
    }
  };

  const cancelActiveOrder = (orderId: string) => {
    recordTap('Cancelled active order');
    setActiveOrder(null);
    setOrders(prev => prev.filter(o => o.id !== orderId));
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    recordTap(`Updated Order Status to ${status}`);
    setOrders(prev => prev.map(ord => {
      if (ord.id === orderId) {
        return { ...ord, status };
      }
      return ord;
    }));
    if (activeOrder && activeOrder.id === orderId) {
      setActiveOrder(prev => prev ? { ...prev, status } : null);
    }
  };

  // Merchant Portal Handlers & Stock Management
  const toggleMealAvailability = (mealId: string) => {
    recordTap(`Toggled meal availability`);
    setAllMeals(prev => prev.map(m => {
      if (m.id === mealId) {
        const nextState = !m.isAvailable;
        return { 
          ...m, 
          isAvailable: nextState,
          // If making available from 0 stock, give standard 20 portions
          stockCount: nextState && (!m.stockCount || m.stockCount <= 0) ? 20 : m.stockCount
        };
      }
      return m;
    }));
  };

  const updateMealStock = (mealId: string, countOrDelta: number, isAbsolute: boolean = false) => {
    recordTap(`Updated stock for dish`);
    setAllMeals(prev => prev.map(m => {
      if (m.id === mealId) {
        const currentStock = m.stockCount ?? 20;
        const newStock = Math.max(0, isAbsolute ? countOrDelta : currentStock + countOrDelta);
        return {
          ...m,
          stockCount: newStock,
          isAvailable: newStock > 0
        };
      }
      return m;
    }));
  };

  const batchStockUpMeals = (restaurantId: string, defaultCount: number = 30) => {
    recordTap(`Batch stocked up all dishes for restaurant`);
    setAllMeals(prev => prev.map(m => {
      if (m.restaurantId === restaurantId) {
        return {
          ...m,
          stockCount: defaultCount,
          isAvailable: true
        };
      }
      return m;
    }));
  };

  const toggleRestaurantOpenStatus = (restaurantId: string) => {
    recordTap(`Toggled restaurant open/close status`);
    setAllRestaurants(prev => prev.map(r => {
      if (r.id === restaurantId) {
        return { ...r, isOpen: !r.isOpen };
      }
      return r;
    }));
  };

  const toggleOrderAcceptanceMode = (restaurantId: string) => {
    recordTap(`Toggled auto/manual acceptance mode`);
    setAllRestaurants(prev => prev.map(r => {
      if (r.id === restaurantId) {
        return { 
          ...r, 
          orderAcceptanceMode: r.orderAcceptanceMode === 'auto' ? 'manual' : 'auto' 
        };
      }
      return r;
    }));
  };

  const updateRestaurantDetails = (restaurantId: string, updates: Partial<Restaurant>) => {
    recordTap(`Updated restaurant details`);
    setAllRestaurants(prev => prev.map(r => {
      if (r.id === restaurantId) {
        return { ...r, ...updates };
      }
      return r;
    }));
  };

  return (
    <AppContext.Provider
      value={{
        currentView,
        setCurrentView,
        savedLocations,
        currentLocation,
        selectLocation,
        addSavedLocation,
        searchRadiusKm,
        setSearchRadiusKm,
        mealPeriod,
        setMealPeriod,
        isSimulatedTime,
        setIsSimulatedTime,
        recommendations,
        skipCount,
        showNextRecommendations,
        rejectMeal,
        weakMatchWarning,
        totalEligibleRecommendations,
        userProfile,
        setUserRole,
        theme,
        toggleTheme,
        updateUserProfile,
        updateKitchenStaffProfile,
        updateCourierProfile,
        updatePreferences,
        toggleAllergen,
        toggleCuisine,
        setSpicePreference,
        addDislikedIngredient,
        removeDislikedIngredient,
        toggleDietaryFlag,
        updateSafetyNotes,
        resetPreferencesToDefault,
        sendCourierMessage,
        deleteSavedLocation,
        setDefaultLocation,
        selectedMeal,
        setSelectedMeal,
        isCartOpen,
        setIsCartOpen,
        isCheckoutOpen,
        setIsCheckoutOpen,
        isPreferenceModalOpen,
        setIsPreferenceModalOpen,
        isSafetyModalOpen,
        setIsSafetyModalOpen,
        isRestaurantDetailsModalOpen,
        selectedRestaurantForDetails,
        openRestaurantDetails,
        closeRestaurantDetails,
        cartItems,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        cartSubtotal,
        cartDeliveryFee,
        cartServiceFee,
        cartTotal,
        orders,
        activeOrder,
        setActiveOrder,
        placeOrder,
        submitOrderRating,
        cancelActiveOrder,
        updateOrderStatus,
        activeMerchantRestaurantId,
        setActiveMerchantRestaurantId,
        merchantRestaurants: allRestaurants,
        toggleMealAvailability,
        updateMealStock,
        batchStockUpMeals,
        toggleRestaurantOpenStatus,
        toggleOrderAcceptanceMode,
        updateRestaurantDetails,
        tapCount,
        recordTap,
        resetTapCount,
        recentTapLogs,
        allMeals,
        allRestaurants
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
