import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { defaultFilters } from '@/config/filters';
import { validateContactForm, validatePropertyPayload } from '@/lib/validation';

export function usePropertyFlow({ token, user, isAuthenticated, setMessage, setMessageType }) {
  const [filters, setFilters] = useState(defaultFilters);
  const [properties, setProperties] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [sellerProperties, setSellerProperties] = useState([]);
  const [pricingConfig, setPricingConfig] = useState(null);
  const [overview, setOverview] = useState(null);
  const [subscriptionInfo, setSubscriptionInfo] = useState({ subscription: null, activeRequest: null });
  const [mySubscriptionRequests, setMySubscriptionRequests] = useState([]);
  const [recentViewedIds, setRecentViewedIds] = useState(() => {
    const raw = localStorage.getItem('sd_recent_viewed');
    return raw ? JSON.parse(raw) : [];
  });
  const [portfolioWatchlist, setPortfolioWatchlist] = useState(() => {
    const raw = localStorage.getItem('sd_portfolio_watchlist');
    return raw ? JSON.parse(raw) : [];
  });
  const [portfolioSnapshots, setPortfolioSnapshots] = useState(() => {
    const raw = localStorage.getItem('sd_portfolio_snapshots');
    return raw ? JSON.parse(raw) : {};
  });
  const [contactResult, setContactResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const summaryStats = useMemo(() => {
    const saleCount = properties.filter((p) => p.listingType === 'sale').length;
    const rentCount = properties.filter((p) => p.listingType === 'rent').length;
    const avgPrice = properties.length
      ? Math.round(properties.reduce((sum, p) => sum + p.price, 0) / properties.length)
      : 0;
    return { listings: properties.length, saleCount, rentCount, avgPrice };
  }, [properties]);

  const watchlistProperties = useMemo(
    () => properties.filter((property) => portfolioWatchlist.includes(property.id)),
    [properties, portfolioWatchlist],
  );

  const watchlistAggregate = useMemo(() => {
    if (watchlistProperties.length === 0) {
      return { count: 0, totalValue: 0, avgYield: 0, avgRoi5y: 0 };
    }
    const totals = watchlistProperties.reduce((acc, property) => {
      const snapshots = portfolioSnapshots[property.id] || [];
      const latest = snapshots.length ? snapshots[snapshots.length - 1] : null;
      const defaultYield = property.listingType === 'rent' ? 4.8 : 3.2;
      const defaultRoi = property.listingType === 'rent' ? 44 : 36;
      acc.totalValue += Number(property.price || 0);
      acc.totalYield += Number(latest?.metrics?.netYield ?? defaultYield);
      acc.totalRoi += Number(latest?.metrics?.roi5y ?? defaultRoi);
      return acc;
    }, { totalValue: 0, totalYield: 0, totalRoi: 0 });

    return {
      count: watchlistProperties.length,
      totalValue: totals.totalValue,
      avgYield: totals.totalYield / watchlistProperties.length,
      avgRoi5y: totals.totalRoi / watchlistProperties.length,
    };
  }, [watchlistProperties, portfolioSnapshots]);

  useEffect(() => {
    loadProperties(defaultFilters);
    loadOverview();
    loadPricing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setFavorites([]);
      setRecommendations([]);
      setSellerProperties([]);
      setSubscriptionInfo({ subscription: null, activeRequest: null });
      setMySubscriptionRequests([]);
      return;
    }
    if (user?.role === 'buyer') {
      loadFavorites();
      loadRecommendations();
    }
    if (user?.role === 'seller' || user?.role === 'admin') {
      loadSellerProperties();
    }
    loadMySubscription();
    loadMySubscriptionRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user?.id, user?.role]);

  async function loadOverview() {
    try {
      const res = await apiRequest('/public/overview');
      setOverview(res);
    } catch {
      setOverview(null);
    }
  }

  async function loadPricing() {
    try {
      const res = await apiRequest('/public/pricing');
      setPricingConfig(res.pricing || null);
    } catch {
      setPricingConfig(null);
    }
  }

  async function loadProperties(nextFilters = filters) {
    setIsLoading(true);
    try {
      const query = new URLSearchParams();
      Object.entries(nextFilters).forEach(([key, value]) => {
        if (value !== '' && value !== null && value !== undefined) query.set(key, value);
      });
      const res = await apiRequest(`/properties?${query.toString()}`);
      setProperties(res.properties);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadFavorites() {
    if (!user) return;
    try {
      const res = await apiRequest(`/users/${user.id}/favorites`, { token });
      setFavorites(res.favorites);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function loadRecommendations() {
    if (!user) return;
    try {
      const res = await apiRequest(`/recommendations/${user.id}`, { token });
      setRecommendations(res.recommendations);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function loadSellerProperties() {
    try {
      const res = await apiRequest('/seller/properties', { token });
      setSellerProperties(res.properties);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function loadMySubscription() {
    if (!token) return;
    try {
      const res = await apiRequest('/subscriptions/me', { token });
      setSubscriptionInfo({ subscription: res.subscription || null, activeRequest: res.activeRequest || null });
    } catch {
      setSubscriptionInfo({ subscription: null, activeRequest: null });
    }
  }

  async function loadMySubscriptionRequests() {
    if (!token) return;
    try {
      const res = await apiRequest('/subscriptions/requests/me', { token });
      setMySubscriptionRequests(res.requests || []);
    } catch {
      setMySubscriptionRequests([]);
    }
  }

  async function handleSearch(event) {
    event.preventDefault();
    if (filters.minPrice && filters.maxPrice && Number(filters.minPrice) > Number(filters.maxPrice)) {
      setMessage('Min price cannot be greater than max price.');
      setMessageType('error');
      return;
    }
    if (filters.bedrooms && Number(filters.bedrooms) < 1) {
      setMessage('Bedrooms filter must be at least 1.');
      setMessageType('error');
      return;
    }
    await loadProperties(filters);
    if (isAuthenticated) {
      await apiRequest('/properties/search-log', { method: 'POST', token, body: filters }).catch(() => {});
      if (user?.role === 'buyer') await loadRecommendations();
    }
  }

  async function handleContactSubmit(payload) {
    const contactErrors = validateContactForm(payload);
    if (Object.keys(contactErrors).length > 0) {
      setContactResult({ ok: false, message: Object.values(contactErrors)[0] });
      return false;
    }
    try {
      const res = await apiRequest('/contact', { method: 'POST', body: payload });
      setContactResult({ ok: true, message: res.message });
      await loadOverview();
      return true;
    } catch (err) {
      setContactResult({ ok: false, message: err.message });
      setMessageType('error');
      return false;
    }
  }

  async function handlePropertyView(propertyId) {
    setRecentViewedIds((prev) => {
      const next = [propertyId, ...prev.filter((id) => id !== propertyId)].slice(0, 8);
      localStorage.setItem('sd_recent_viewed', JSON.stringify(next));
      return next;
    });
    if (isAuthenticated) {
      await apiRequest(`/properties/${propertyId}/view`, { method: 'POST', token }).catch(() => {});
      if (user?.role === 'buyer') await loadRecommendations();
    }
    await loadProperties(filters);
    await loadOverview();
  }

  function togglePortfolioWatch(propertyId) {
    setPortfolioWatchlist((prev) => {
      const next = prev.includes(propertyId) ? prev.filter((id) => id !== propertyId) : [...prev, propertyId];
      localStorage.setItem('sd_portfolio_watchlist', JSON.stringify(next));
      return next;
    });
  }

  function savePortfolioScenario(propertyId, snapshot) {
    setPortfolioSnapshots((prev) => {
      const current = prev[propertyId] || [];
      const nextForProperty = [...current, snapshot].slice(-8);
      const next = { ...prev, [propertyId]: nextForProperty };
      localStorage.setItem('sd_portfolio_snapshots', JSON.stringify(next));
      return next;
    });
  }

  function deletePortfolioScenario(propertyId, snapshotId) {
    setPortfolioSnapshots((prev) => {
      const current = prev[propertyId] || [];
      const nextForProperty = current.filter((item) => item.id !== snapshotId);
      const next = { ...prev, [propertyId]: nextForProperty };
      localStorage.setItem('sd_portfolio_snapshots', JSON.stringify(next));
      return next;
    });
  }

  async function addFavorite(propertyId) {
    if (!user) return;
    try {
      await apiRequest(`/users/${user.id}/favorites/${propertyId}`, { method: 'POST', token });
      await loadFavorites();
      await loadRecommendations();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function removeFavorite(propertyId) {
    if (!user) return;
    try {
      await apiRequest(`/users/${user.id}/favorites/${propertyId}`, { method: 'DELETE', token });
      await loadFavorites();
      await loadRecommendations();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function createProperty(propertyPayload) {
    const errors = validatePropertyPayload(propertyPayload);
    if (Object.keys(errors).length > 0) {
      setMessage(Object.values(errors)[0]);
      setMessageType('error');
      return { ok: false, errors };
    }
    try {
      const res = await apiRequest('/properties', { method: 'POST', token, body: propertyPayload });
      const sellerPending = user?.role === 'seller' && String(res?.property?.status || '').toLowerCase() === 'pending';
      setMessage(
        sellerPending
          ? 'Property submitted for admin verification. It will be published after approval.'
          : (res?.message || 'Property posted successfully'),
      );
      setMessageType('success');
      await loadProperties(filters);
      await loadSellerProperties();
      await loadOverview();
      return { ok: true };
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
      return { ok: false, errors: { general: err.message } };
    }
  }

  async function deleteProperty(propertyId) {
    try {
      await apiRequest(`/properties/${propertyId}`, { method: 'DELETE', token });
      await loadProperties(filters);
      await loadSellerProperties();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function requestSubscription(plan, billingCycle) {
    try {
      const res = await apiRequest('/subscriptions/request', { method: 'POST', token, body: { plan, billingCycle } });
      setMessage(res.message || 'Subscription request sent');
      setMessageType('success');
      await loadMySubscription();
      await loadMySubscriptionRequests();
      await loadOverview();
      return true;
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
      return false;
    }
  }

  return {
    filters,
    setFilters,
    properties,
    favorites,
    recommendations,
    sellerProperties,
    overview,
    pricingConfig,
    setPricingConfig,
    subscriptionInfo,
    mySubscriptionRequests,
    recentViewedIds,
    portfolioWatchlist,
    portfolioSnapshots,
    watchlistProperties,
    watchlistAggregate,
    contactResult,
    isLoading,
    summaryStats,
    loadOverview,
    loadPricing,
    loadProperties,
    loadRecommendations,
    loadFavorites,
    loadSellerProperties,
    loadMySubscription,
    loadMySubscriptionRequests,
    handleSearch,
    handleContactSubmit,
    handlePropertyView,
    togglePortfolioWatch,
    savePortfolioScenario,
    deletePortfolioScenario,
    addFavorite,
    removeFavorite,
    createProperty,
    deleteProperty,
    requestSubscription,
  };
}
