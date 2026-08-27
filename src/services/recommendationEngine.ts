import { 
  Meal, 
  Restaurant, 
  UserProfile, 
  SavedLocation, 
  ScoredRecommendation, 
  MealPeriod 
} from '../types';

/**
 * Determine the active meal period based on given hour (0-23)
 */
export function getCurrentMealPeriod(currentHour: number = new Date().getHours()): MealPeriod {
  if (currentHour >= 6 && currentHour < 11) return 'breakfast';
  if (currentHour >= 11 && currentHour < 16) return 'lunch';
  if (currentHour >= 16 && currentHour < 18) return 'snack';
  if (currentHour >= 18 && currentHour < 22) return 'dinner';
  return 'late_night';
}

export function getMealPeriodLabel(period: MealPeriod): string {
  switch (period) {
    case 'breakfast': return 'Breakfast';
    case 'lunch': return 'Lunch';
    case 'snack': return 'Afternoon Snack';
    case 'dinner': return 'Dinner';
    case 'late_night': return 'Late Night Bite';
  }
}

export function getGreetingForPeriod(period: MealPeriod): { greeting: string; subtitle: string } {
  switch (period) {
    case 'breakfast':
      return {
        greeting: 'Good morning',
        subtitle: 'Start your day with a warm, satisfying breakfast.'
      };
    case 'lunch':
      return {
        greeting: 'Good afternoon',
        subtitle: 'Lunch looks good today.'
      };
    case 'snack':
      return {
        greeting: 'Good afternoon',
        subtitle: 'A few quick afternoon bites nearby.'
      };
    case 'dinner':
      return {
        greeting: 'Good evening',
        subtitle: 'Dinner is sorted.'
      };
    case 'late_night':
      return {
        greeting: 'Late night cravings',
        subtitle: 'Freshly prepared meals from open kitchens near you.'
      };
  }
}

/**
 * 5-Layer Hybrid Recommendation Engine
 */
export function computeRecommendations({
  meals,
  restaurants,
  userProfile,
  currentLocation,
  activeMealPeriod,
  maxDistanceKm = 10,
  skipCount = 0,
  count = 3
}: {
  meals: Meal[];
  restaurants: Restaurant[];
  userProfile: UserProfile;
  currentLocation: SavedLocation;
  activeMealPeriod: MealPeriod;
  maxDistanceKm?: number;
  skipCount?: number;
  count?: number;
}): {
  recommendations: ScoredRecommendation[];
  totalEligible: number;
  weakMatchWarning?: string;
} {
  const restaurantMap = new Map<string, Restaurant>();
  restaurants.forEach(r => restaurantMap.set(r.id, r));

  const scoredCandidates: ScoredRecommendation[] = [];

  for (const meal of meals) {
    const restaurant = restaurantMap.get(meal.restaurantId);
    if (!restaurant) continue;

    // --- LAYER 1: Hard Constraints ---
    // 1. City / Geo Matching
    if (restaurant.city !== currentLocation.city) {
      continue; // Not in the active city / location area
    }

    // 2. Operational state (Listed ≠ Available)
    if (!restaurant.isOpen || !meal.isAvailable) {
      continue;
    }

    // 3. Safety Layer: Hard Allergen Exclusion
    const userAllergies = userProfile.safety.allergies || [];
    let safetyViolation = false;
    let safetyWarning = '';

    for (const allergen of userAllergies) {
      if (meal.allergens.includes(allergen)) {
        safetyViolation = true;
        safetyWarning = `Contains ${allergen} (Safety Alert)`;
        break;
      }
    }

    // Strict safety rejection: Unsafe meals MUST NOT enter recommendations
    if (safetyViolation && userProfile.safety.strictSafetyEnforcement) {
      continue;
    }

    // Calculate effective distance
    const distanceKm = Number((meal.distanceKmDefault * currentLocation.distanceMultiplier).toFixed(1));
    if (distanceKm > maxDistanceKm) {
      continue;
    }

    // --- LAYER 2: Explicit Preference Scoring ---
    let explicitScore = 0;

    // Explicit cuisine match
    if (userProfile.preferences.explicitCuisines.includes(meal.cuisine)) {
      explicitScore += 30;
    }

    // Favorite meals explicitly saved
    if (userProfile.preferences.favoriteMeals?.includes(meal.id)) {
      explicitScore += 25;
    }

    // Spice preference match
    if (meal.spiceLevel === userProfile.preferences.preferredSpiceLevel) {
      explicitScore += 15;
    } else if (
      (userProfile.preferences.preferredSpiceLevel === 'hot' && meal.spiceLevel === 'medium') ||
      (userProfile.preferences.preferredSpiceLevel === 'medium' && meal.spiceLevel === 'hot')
    ) {
      explicitScore += 8;
    }

    // Disliked ingredients penalty
    const hasDisliked = meal.ingredients.some(ing => 
      userProfile.preferences.dislikedIngredients?.some(dis => ing.toLowerCase().includes(dis.toLowerCase()))
    );
    if (hasDisliked) {
      explicitScore -= 40;
    }

    // Dietary flags (Halal, Vegetarian, Pescatarian)
    const matchesDiet = userProfile.preferences.dietaryFlags.every(flag => 
      meal.dietaryFlags.includes(flag)
    );
    if (matchesDiet && userProfile.preferences.dietaryFlags.length > 0) {
      explicitScore += 20;
    }

    // --- LAYER 3: Behavioral History & Feedback Signals ---
    let behaviorScore = 0;

    // Previous orders
    const orderRecord = userProfile.behavior.orderedMealIds?.find(o => o.mealId === meal.id);
    if (orderRecord) {
      behaviorScore += Math.min(25, orderRecord.count * 8); // Repeated orders = positive signal
    }

    // Ratings history
    const ratingRecord = userProfile.behavior.ratedMeals?.find(r => r.mealId === meal.id);
    if (ratingRecord) {
      if (ratingRecord.rating >= 4.5) {
        behaviorScore += 30;
      } else if (ratingRecord.rating <= 2.5) {
        behaviorScore -= 45; // Significant reduction for poor rating
      }
    }

    // Rejection penalty (decaying)
    const rejectionRecord = userProfile.behavior.rejectedMealIds?.find(r => r.mealId === meal.id);
    if (rejectionRecord) {
      behaviorScore -= 20; // Reduced ranking confidence, not permanent blacklist
    }

    // --- LAYER 4: Context Engine ---
    let contextScore = 0;

    // Meal Period Match
    if (meal.mealPeriods.includes(activeMealPeriod)) {
      contextScore += 25;
    } else {
      contextScore -= 10;
    }

    // Distance & Price scoring
    let distanceAndPriceScore = 0;
    // Closer is better
    if (distanceKm <= 2.5) {
      distanceAndPriceScore += 20;
    } else if (distanceKm <= 5.0) {
      distanceAndPriceScore += 10;
    }

    // Restaurant Quality
    const restaurantQualityScore = Math.round(restaurant.rating * 5) + (restaurant.reviewCount > 100 ? 5 : 0);

    // Composite total score
    const totalScore = 
      explicitScore + 
      behaviorScore + 
      contextScore + 
      distanceAndPriceScore + 
      restaurantQualityScore;

    // Generate calm, lightweight explanation (Never robotic AI jargon)
    let lightExplanation = 'Good option nearby';

    if (orderRecord && orderRecord.count > 2) {
      lightExplanation = 'One of your regulars';
    } else if (ratingRecord && ratingRecord.rating >= 4.8) {
      lightExplanation = 'Similar to meals you rated highly';
    } else if (meal.mealPeriods.includes(activeMealPeriod) && explicitScore > 20) {
      lightExplanation = `Fits your usual ${getMealPeriodLabel(activeMealPeriod).toLowerCase()}`;
    } else if (distanceKm <= 2.2) {
      lightExplanation = 'Top pick within 2 km';
    } else if (meal.isPopular) {
      lightExplanation = 'Popular in this area right now';
    } else if (userProfile.preferences.explicitCuisines.includes(meal.cuisine)) {
      lightExplanation = `Fresh ${meal.cuisine} favorite`;
    }

    const price = currentLocation.currency === 'NGN' ? meal.priceNGN : meal.priceGBP;

    scoredCandidates.push({
      meal,
      restaurant,
      totalScore,
      safetyPassed: !safetyViolation,
      safetyWarning: safetyWarning || undefined,
      reasons: {
        explicitPreferenceScore: explicitScore,
        behaviorScore,
        contextScore,
        distanceAndPriceScore,
        restaurantQualityScore
      },
      lightExplanation,
      distanceKm,
      deliveryMin: restaurant.estimatedDeliveryMin,
      deliveryMax: restaurant.estimatedDeliveryMax,
      price,
      currency: currentLocation.currency
    });
  }

  // Sort descending by total score
  scoredCandidates.sort((a, b) => b.totalScore - a.totalScore);

  const totalEligible = scoredCandidates.length;

  // Handle pagination for "Show me something else"
  const startIdx = skipCount % Math.max(1, totalEligible);
  let pageItems = scoredCandidates.slice(startIdx, startIdx + count);

  // If wrapped around
  if (pageItems.length < count && totalEligible > count) {
    const remaining = count - pageItems.length;
    pageItems = [...pageItems, ...scoredCandidates.slice(0, remaining)];
  }

  let weakMatchWarning: string | undefined;
  if (totalEligible === 0) {
    weakMatchWarning = `We couldn't find an open match within ${maxDistanceKm} km of ${currentLocation.label}. Try adjusting your search radius or changing location.`;
  } else if (totalEligible < 3) {
    weakMatchWarning = `Only ${totalEligible} matching option(s) found nearby. Expanding to 5 km or checking discovery mode might offer more choices.`;
  }

  return {
    recommendations: pageItems,
    totalEligible,
    weakMatchWarning
  };
}
