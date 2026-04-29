export const PROPERTY_IMAGE_PLACEHOLDER = '/property-images/property-01.jpg';

export function hashValue(value = '') {
  return [...String(value)].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) | 0, 0);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatCountdown(ms) {
  const safe = Math.max(0, Number(ms || 0));
  const totalMinutes = Math.floor(safe / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function buildDynamicOffer(property, nowTs = Date.now()) {
  if (!property) return null;
  const seed = Math.abs(hashValue(`${property.id}|${property.city}|${property.propertyType}|${property.listingType}`));
  const durationDays = 2 + (seed % 8);
  const expiresAt = nowTs + (durationDays * 24 * 60 * 60 * 1000);
  const offerTags = ['No Brokerage Assist', 'Free Legal Check', 'Priority Site Visit', 'Instant Callback', 'Negotiation Desk'];
  const perks = [offerTags[seed % offerTags.length], offerTags[(seed + 2) % offerTags.length]];
  const isRent = String(property.listingType || '').toLowerCase() === 'rent';
  const discountPct = isRent ? 6 + (seed % 8) : 2 + (seed % 5);
  const savings = Math.round(Number(property.price || 0) * (discountPct / 100));
  const headline = isRent
    ? `${discountPct}% off on first month rent`
    : `${discountPct}% festive savings for direct buyers`;
  return {
    id: `offer-${property.id}`,
    propertyId: property.id,
    propertyTitle: property.title,
    location: `${property.locality}, ${property.city}`,
    badge: Number(property.views || 0) >= 90 ? 'Hot Deal' : 'Limited Offer',
    headline,
    discountPct,
    savings,
    perks,
    expiresAt,
    countdown: formatCountdown(expiresAt - nowTs),
  };
}

export function isValidImageUrl(url) {
  return typeof url === 'string' && (/^https?:\/\/\S+/i.test(url) || /^\/property-images\/property-\d{2}\.jpg$/i.test(url));
}

export function buildBrowserPropertyImage(property, offset = 0) {
  const seed = Math.abs(hashValue(`${property?.id || ''}|${property?.title || ''}|${property?.city || ''}|${offset}`));
  const terms = [
    'real-estate',
    'property',
    property?.propertyType || 'home',
    property?.listingType || 'residential',
    property?.city || '',
    property?.state || '',
  ].filter(Boolean).join(',');
  return `https://source.unsplash.com/960x640/?${encodeURIComponent(terms)}&sig=${seed}`;
}

export function resolvePropertyImage(property) {
  if (!property) return PROPERTY_IMAGE_PLACEHOLDER;
  if (isValidImageUrl(property.image)) return property.image;
  return PROPERTY_IMAGE_PLACEHOLDER;
}

export function resolvePropertyGallery(property) {
  return [
    resolvePropertyImage(property),
    buildBrowserPropertyImage(property, 1),
    buildBrowserPropertyImage(property, 2),
    buildBrowserPropertyImage(property, 3),
  ];
}

export function onImageError(event) {
  const fallback = PROPERTY_IMAGE_PLACEHOLDER;
  if (event.currentTarget.src !== fallback) {
    event.currentTarget.src = fallback;
  }
}

export function getSmartMatchInsights(property, overview) {
  if (!property) {
    return { score: 0, reasons: ['Insufficient listing data'], factors: [] };
  }
  const citySnapshot = overview?.cityDistribution?.find((entry) => entry.city === property.city);
  const cityAvgPrice = Number(citySnapshot?.avgPrice || property.price || 0);
  const cityDemandCount = Number(citySnapshot?.count || 1);
  const demandFit = clamp(Math.round(35 + (Math.log10(cityDemandCount + 1) * 22) + (Number(property.views || 0) * 0.11)), 25, 100);
  const valueDelta = cityAvgPrice > 0 ? Math.abs(Number(property.price || 0) - cityAvgPrice) / cityAvgPrice : 0;
  const valueFit = clamp(Math.round(100 - (valueDelta * 110)), 20, 98);
  const amenityFit = clamp(Math.round(40 + (Number(property.amenities?.length || 0) * 8)), 30, 96);
  const layoutFit = clamp(Math.round(45 + (Number(property.bedrooms || 1) * 9) + (Number(property.bathrooms || 1) * 4)), 35, 95);
  const weighted = Math.round((demandFit * 0.34) + (valueFit * 0.28) + (amenityFit * 0.2) + (layoutFit * 0.18));
  const score = clamp(weighted, 40, 99);
  const factors = [
    {
      name: 'Demand Heat',
      score: demandFit,
      weight: 34,
      detail: `${cityDemandCount} active listings and ${Number(property.views || 0)} views in this market.`,
    },
    {
      name: 'Value Fit',
      score: valueFit,
      weight: 28,
      detail: `Compared against city average of INR ${Math.round(cityAvgPrice).toLocaleString('en-IN')}.`,
    },
    {
      name: 'Amenity Strength',
      score: amenityFit,
      weight: 20,
      detail: `${Number(property.amenities?.length || 0)} amenities mapped for this listing.`,
    },
    {
      name: 'Layout Suitability',
      score: layoutFit,
      weight: 18,
      detail: `${Number(property.bedrooms || 0)} BHK and ${Number(property.bathrooms || 0)} bathrooms profile.`,
    },
  ];
  const reasons = [];
  reasons.push(demandFit >= 70 ? 'High demand zone' : 'Stable demand market');
  reasons.push(valueFit >= 70 ? 'Competitive price fit' : 'Premium value positioning');
  reasons.push(amenityFit >= 68 ? 'Amenity-rich profile' : 'Core amenity profile');
  return { score, reasons, factors };
}
