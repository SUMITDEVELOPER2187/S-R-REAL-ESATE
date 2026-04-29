import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PROPERTY_IMAGE_PLACEHOLDER,
  buildBrowserPropertyImage,
  buildDynamicOffer,
  getSmartMatchInsights,
  hashValue,
  onImageError,
  resolvePropertyImage,
} from '@/lib/property';
import { defaultFilters } from '@/config/filters';

function ListingsPage({
  user,
  overview,
  filters,
  setFilters,
  onSearch,
  properties,
  isLoading,
  favorites,
  portfolioWatchlist,
  onFavoriteAdd,
  onFavoriteRemove,
  onView,
  onTogglePortfolioWatch,
}) {
  const favoriteIds = new Set(favorites.map((fav) => fav.propertyId));
  const [compareIds, setCompareIds] = useState([]);
  const [visibleCount, setVisibleCount] = useState(18);
  const [offerNowTs, setOfferNowTs] = useState(() => Date.now());
  const [savedSearches, setSavedSearches] = useState(() => {
    const raw = localStorage.getItem('sd_saved_searches');
    return raw ? JSON.parse(raw) : [];
  });
  const comparedProperties = useMemo(
    () => properties.filter((property) => compareIds.includes(property.id)),
    [compareIds, properties],
  );
  const sortedProperties = useMemo(() => {
    if (filters.sort === 'titleAsc') {
      return [...properties].sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    }
    if (filters.sort === 'titleDesc') {
      return [...properties].sort((a, b) => String(b.title || '').localeCompare(String(a.title || '')));
    }
    return properties;
  }, [properties, filters.sort]);
  const cardImageById = useMemo(() => {
    const used = new Set();
    const mapped = {};
    for (const property of properties) {
      const baseImage = resolvePropertyImage(property);
      const needsReplacement = used.has(baseImage) || baseImage === PROPERTY_IMAGE_PLACEHOLDER;
      if (!needsReplacement) {
        mapped[property.id] = baseImage;
        used.add(baseImage);
        continue;
      }

      let uniqueImage = '';
      for (let attempt = 0; attempt < 80; attempt += 1) {
        const candidate = buildBrowserPropertyImage(property, attempt);
        if (!used.has(candidate)) {
          uniqueImage = candidate;
          break;
        }
      }

      mapped[property.id] = uniqueImage || baseImage;
      used.add(mapped[property.id]);
    }
    return mapped;
  }, [properties]);
  const visibleProperties = useMemo(() => sortedProperties.slice(0, visibleCount), [sortedProperties, visibleCount]);
  const liveOffers = useMemo(() => (
    [...properties]
      .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
      .slice(0, 6)
      .map((property) => buildDynamicOffer(property, offerNowTs))
      .filter(Boolean)
  ), [properties, offerNowTs]);
  const smartInsightsById = useMemo(() => {
    const map = {};
    for (const property of properties) {
      map[property.id] = getSmartMatchInsights(property, overview);
    }
    return map;
  }, [properties, overview]);
  const marketMiniById = useMemo(() => {
    const map = {};
    for (const property of properties) {
      const area = Math.max(1, Number(property.areaSqft || 1));
      const price = Number(property.price || 0);
      const cityAvgPrice = Number(
        overview?.cityDistribution?.find((item) => item.city === property.city)?.avgPrice || price || 1,
      );
      const pricePerSqft = Math.round(price / area);
      const cityAvgPerSqft = Math.round(cityAvgPrice / area);
      const variancePct = cityAvgPerSqft > 0
        ? Number((((pricePerSqft - cityAvgPerSqft) / cityAvgPerSqft) * 100).toFixed(1))
        : 0;
      const valuationBand = variancePct <= -8
        ? 'Below Market'
        : variancePct >= 9
          ? 'Premium'
          : 'Fair';
      const brokerageSaved = property.listingType === 'rent'
        ? Math.round(price * 1.5)
        : Math.round(price * 0.015);
      const seed = Math.abs(hashValue(`${property.id}|${property.city}|trend-mini`));
      const trendMove = ((seed % 9) - 4) * 0.6;
      map[property.id] = {
        trendLabel: trendMove >= 0 ? `Trend +${trendMove.toFixed(1)}%` : `Trend ${trendMove.toFixed(1)}%`,
        valuationBand,
        brokerageSaved,
      };
    }
    return map;
  }, [properties, overview]);
  const stateOptions = useMemo(
    () => [...new Set(properties.map((property) => property.state).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [properties],
  );
  const districtOptions = useMemo(() => {
    const pool = properties.filter((property) => (
      !filters.state || String(property.state || '').toLowerCase() === String(filters.state).toLowerCase()
    ));
    return [...new Set(pool.map((property) => property.district || property.city).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }, [properties, filters.state]);
  const coverageStats = useMemo(() => {
    const states = new Set(properties.map((property) => property.state).filter(Boolean));
    const districts = new Set(properties.map((property) => property.district || property.city).filter(Boolean));
    const overviewStates = overview?.stateDistribution?.length || 0;
    const overviewDistricts = overview?.districtDistribution?.length || 0;
    return {
      states: Math.max(states.size, overviewStates),
      districts: Math.max(districts.size, overviewDistricts),
      listings: Number(overview?.metrics?.activeListings || properties.length),
    };
  }, [properties, overview]);
  const quickFilters = [
    { label: 'Budget Picks', patch: { maxPrice: 10000000, sort: 'priceAsc' } },
    { label: 'Luxury Homes', patch: { minPrice: 20000000, listingType: 'sale', sort: 'priceDesc' } },
    { label: 'Rental Focus', patch: { listingType: 'rent', sort: 'latest' } },
    { label: 'Family 3BHK+', patch: { bedrooms: 3, sort: 'latest' } },
  ];

  function toggleCompare(propertyId) {
    setCompareIds((prev) => {
      if (prev.includes(propertyId)) {
        return prev.filter((id) => id !== propertyId);
      }
      if (prev.length >= 3) return prev;
      return [...prev, propertyId];
    });
  }

  function saveCurrentSearch() {
    const activeFilters = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== '' && value !== null && value !== undefined));
    if (Object.keys(activeFilters).length === 0) return;
    const preset = {
      id: `${Date.now()}`,
      label: `${filters.state || filters.city || 'All Regions'} | ${filters.listingType || 'All'} | ${filters.propertyType || 'Any Type'}`,
      filters: activeFilters,
    };
    const next = [preset, ...savedSearches].slice(0, 6);
    setSavedSearches(next);
    localStorage.setItem('sd_saved_searches', JSON.stringify(next));
  }

  function removeSavedSearch(id) {
    const next = savedSearches.filter((preset) => preset.id !== id);
    setSavedSearches(next);
    localStorage.setItem('sd_saved_searches', JSON.stringify(next));
  }

  function applyQuickFilter(patch) {
    const nextFilters = {
      ...defaultFilters,
      ...patch,
      maxPrice: patch.maxPrice ? String(patch.maxPrice) : '',
      minPrice: patch.minPrice ? String(patch.minPrice) : '',
      bedrooms: patch.bedrooms ? String(patch.bedrooms) : '',
    };
    setFilters(nextFilters);
  }

  function applySavedSearch(preset) {
    setFilters({ ...defaultFilters, ...preset.filters });
  }

  useEffect(() => {
    const timer = setInterval(() => setOfferNowTs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <main className="container page">
      <section className="panel section-head">
        <p className="eyebrow">Listings</p>
        <h2>Explore properties with smart filtering and market sorting</h2>
      </section>

      <section className="panel listing-coverage">
        <p className="eyebrow">National Coverage</p>
        <h3>We provide properties across all states and districts in India</h3>
        <div className="coverage-grid">
          <article>
            <span>States / UTs Covered</span>
            <strong>{coverageStats.states}</strong>
          </article>
          <article>
            <span>District Markets</span>
            <strong>{coverageStats.districts}</strong>
          </article>
          <article>
            <span>Active Listings</span>
            <strong>{coverageStats.listings}</strong>
          </article>
        </div>
        <p className="coverage-note">Use filters to drill down by state and district.</p>
      </section>

      <section className="panel filter-panel">
        <div className="quick-filter-row">
          {quickFilters.map((preset) => (
            <button key={preset.label} className="chip" onClick={() => applyQuickFilter(preset.patch)}>{preset.label}</button>
          ))}
        </div>
        <form onSubmit={onSearch}>
          <input
            placeholder="Search title, city, locality"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
          <select
            value={filters.state}
            onChange={(e) => setFilters({ ...filters, state: e.target.value, district: '' })}
          >
            <option value="">All States / UTs</option>
            {stateOptions.map((state) => <option key={state} value={state}>{state}</option>)}
          </select>
          <select
            value={filters.district}
            onChange={(e) => setFilters({ ...filters, district: e.target.value })}
          >
            <option value="">All Districts</option>
            {districtOptions.map((district) => <option key={district} value={district}>{district}</option>)}
          </select>
          <input placeholder="City" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} />
          <select value={filters.listingType} onChange={(e) => setFilters({ ...filters, listingType: e.target.value })}>
            <option value="">Rent or Sale</option>
            <option value="rent">Rent</option>
            <option value="sale">Sale</option>
          </select>
          <select value={filters.propertyType} onChange={(e) => setFilters({ ...filters, propertyType: e.target.value })}>
            <option value="">Property Type</option>
            <option value="apartment">Apartment</option>
            <option value="villa">Villa</option>
            <option value="bungalow">Bungalow</option>
            <option value="studio">Studio</option>
          </select>
          <input type="number" placeholder="Min price" value={filters.minPrice} onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })} />
          <input type="number" placeholder="Max price" value={filters.maxPrice} onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })} />
          <input type="number" placeholder="Min bedrooms" value={filters.bedrooms} onChange={(e) => setFilters({ ...filters, bedrooms: e.target.value })} />
          <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
            <option value="titleAsc">Title A to Z</option>
            <option value="titleDesc">Title Z to A</option>
            <option value="latest">Latest</option>
            <option value="priceAsc">Price Low to High</option>
            <option value="priceDesc">Price High to Low</option>
            <option value="views">Most Viewed</option>
          </select>
          <button className="btn primary" type="submit">Apply Filters</button>
          <button className="btn ghost" type="button" onClick={saveCurrentSearch}>Save Search</button>
        </form>
        {savedSearches.length > 0 ? (
          <div className="saved-searches">
            {savedSearches.map((preset) => (
              <div key={preset.id} className="saved-item">
                <button className="chip active" onClick={() => applySavedSearch(preset)}>{preset.label}</button>
                <button className="chip danger" onClick={() => removeSavedSearch(preset.id)}>x</button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {liveOffers.length > 0 ? (
        <section className="panel offer-hub-panel">
          <div className="offer-hub-head">
            <div>
              <p className="eyebrow">Live Offer Hub</p>
              <h3>Dynamic property offers based on market activity</h3>
            </div>
            <span className="badge badge-primary">{liveOffers.length} active offers</span>
          </div>
          <div className="offer-hub-grid">
            {liveOffers.slice(0, 4).map((offer) => (
              <article key={offer.id} className="offer-card">
                <div className="offer-card-top">
                  <span className="badge badge-primary">{offer.badge}</span>
                  <span className="offer-countdown">Ends in {offer.countdown}</span>
                </div>
                <h4>{offer.headline}</h4>
                <p>{offer.propertyTitle}</p>
                <p className="offer-location">{offer.location}</p>
                <strong>Estimated value: INR {Math.max(0, offer.savings).toLocaleString('en-IN')}</strong>
                <div className="offer-perks">
                  {offer.perks.map((perk) => <span key={`${offer.id}-${perk}`}>{perk}</span>)}
                </div>
                <Link className="btn ghost" to={`/property/${offer.propertyId}`}>View Offer</Link>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {comparedProperties.length > 0 ? (
        <section className="panel compare-panel">
          <div className="compare-head">
            <div>
              <p className="eyebrow">Compare Properties</p>
              <h3>Side-by-side decision view ({comparedProperties.length}/3)</h3>
            </div>
            <button className="btn ghost" onClick={() => setCompareIds([])}>Clear Compare</button>
          </div>
          <div className="compare-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <th>Feature</th>
                  {comparedProperties.map((property) => (
                    <th key={property.id}>{property.title}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Price</td>
                  {comparedProperties.map((property) => (
                    <td key={`${property.id}-price`}>INR {property.price.toLocaleString('en-IN')}</td>
                  ))}
                </tr>
                <tr>
                  <td>Location</td>
                  {comparedProperties.map((property) => (
                    <td key={`${property.id}-loc`}>{property.locality}, {property.city}</td>
                  ))}
                </tr>
                <tr>
                  <td>Type</td>
                  {comparedProperties.map((property) => (
                    <td key={`${property.id}-type`}>{property.listingType.toUpperCase()} / {property.propertyType}</td>
                  ))}
                </tr>
                <tr>
                  <td>Layout</td>
                  {comparedProperties.map((property) => (
                    <td key={`${property.id}-layout`}>{property.bedrooms} BHK, {property.bathrooms} Bath</td>
                  ))}
                </tr>
                <tr>
                  <td>Area</td>
                  {comparedProperties.map((property) => (
                    <td key={`${property.id}-area`}>{property.areaSqft} sqft</td>
                  ))}
                </tr>
                <tr>
                  <td>Amenities</td>
                  {comparedProperties.map((property) => (
                    <td key={`${property.id}-amenities`}>
                      {(property.amenities || []).slice(0, 4).join(', ') || 'Standard amenities'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="listing-grid">
        {isLoading ? <p>Loading properties...</p> : null}
        {!isLoading && sortedProperties.length === 0 ? <p>No properties found for your filters.</p> : null}
        {visibleProperties.map((property) => (
          <article className="property-card" key={property.id}>
            {(() => {
              const smart = smartInsightsById[property.id] || { score: 0, reasons: [] };
              return (
                <>
            <img
              src={cardImageById[property.id] || resolvePropertyImage(property)}
              alt={property.title}
              loading="lazy"
              onError={(event) => onImageError(event, property)}
            />
            <div className="card-body">
              <div className="listing-badges">
                <span className="badge badge-primary">{property.listingType.toUpperCase()}</span>
                <span className="badge">{property.propertyType}</span>
                <span className="badge">{property.views || 0} views</span>
              </div>
              <h3>{property.title}</h3>
              <p>{property.locality}, {property.city}</p>
              <p>{property.bedrooms} BHK | {property.areaSqft} sqft | {property.bathrooms} bath</p>
              <p className="amenity-line">
                {(property.amenities || []).slice(0, 3).join(' | ') || 'Premium residential amenities'}
              </p>
              <div className="smart-card-strip">
                <div className="smart-card-head">
                  <span>S&amp;D Smart Score</span>
                  <strong>{smart.score}/100</strong>
                </div>
                <div className="smart-card-track">
                  <div className="smart-card-fill" style={{ width: `${smart.score}%` }} />
                </div>
                <div className="smart-card-reasons">
                  {smart.reasons.slice(0, 2).map((reason) => (
                    <span key={`${property.id}-${reason}`} className="smart-reason-chip">{reason}</span>
                  ))}
                </div>
              </div>
              {(() => {
                const mini = marketMiniById[property.id];
                if (!mini) return null;
                return (
                  <div className="market-mini-strip">
                    <Link className="market-mini-chip" to={`/property/${property.id}#magic-trend`}>{mini.trendLabel}</Link>
                    <Link className="market-mini-chip" to={`/property/${property.id}#acres-valuation`}>Value: {mini.valuationBand}</Link>
                    <Link className="market-mini-chip" to={`/property/${property.id}#nobroker-savings`}>
                      Save ~INR {mini.brokerageSaved.toLocaleString('en-IN')}
                    </Link>
                    <Link className="market-mini-chip" to={`/property/${property.id}#sunteck-concierge`}>Concierge Ready</Link>
                  </div>
                );
              })()}
              <div className="price-row">
                <strong>INR {property.price.toLocaleString('en-IN')}</strong>
                <span>{property.city}</span>
              </div>
              {(() => {
                const offer = buildDynamicOffer(property, offerNowTs);
                return offer ? (
                  <div className="inline-offer-chip">
                    <span>{offer.discountPct}% Offer</span>
                    <strong>Ends in {offer.countdown}</strong>
                  </div>
                ) : null;
              })()}
              <div className="card-actions">
                <Link className="btn primary" to={`/property/${property.id}`}>View Details</Link>
                <button className="btn ghost" onClick={() => onView(property.id)}>Track View</button>
                <button className="btn ghost" onClick={() => toggleCompare(property.id)}>
                  {compareIds.includes(property.id) ? 'Remove Compare' : 'Compare'}
                </button>
                <button className="btn ghost" onClick={() => onTogglePortfolioWatch(property.id)}>
                  {portfolioWatchlist.includes(property.id) ? 'Unwatch Portfolio' : 'Add to Portfolio'}
                </button>
                {user?.role === 'buyer' ? (
                  favoriteIds.has(property.id) ? (
                    <button className="btn secondary" onClick={() => onFavoriteRemove(property.id)}>Remove Favorite</button>
                  ) : (
                    <button className="btn primary" onClick={() => onFavoriteAdd(property.id)}>Add Favorite</button>
                  )
                ) : null}
              </div>
            </div>
                </>
              );
            })()}
          </article>
        ))}
      </section>
      {!isLoading && sortedProperties.length > visibleCount ? (
        <div className="load-more-wrap">
          <button className="btn primary" onClick={() => setVisibleCount((prev) => prev + 24)}>
            Load More Properties ({sortedProperties.length - visibleCount} remaining)
          </button>
          <button className="btn ghost" onClick={() => setVisibleCount(sortedProperties.length)}>
            Show All Property Cards
          </button>
        </div>
      ) : null}
    </main>
  );
}


export default ListingsPage;
