import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StatCard from '@/components/stats/StatCard';
import {
  getSmartMatchInsights,
  onImageError,
  resolvePropertyImage,
} from '@/lib/property';

function HomePage({
  user,
  isAuthenticated,
  authMode,
  authLoading,
  setAuthMode,
  authForm,
  setAuthForm,
  onAuthSubmit,
  summaryStats,
  overview,
  recentViewed,
  watchlistProperties,
  watchlistAggregate,
}) {
  const topViewed = useMemo(() => overview?.topViewed?.slice(0, 3) || [], [overview]);
  const cityDistribution = useMemo(() => overview?.cityDistribution?.slice(0, 4) || [], [overview]);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [parallaxOffset, setParallaxOffset] = useState({ x: 0, y: 0 });
  const parallaxRafRef = useRef(0);
  const [tickerIndex, setTickerIndex] = useState(0);
  const [testimonialIndex, setTestimonialIndex] = useState(0);
  const marketTicker = useMemo(() => {
    const cityLines = cityDistribution.map(
      (city) => `${city.city}: ${city.count} listings | Avg INR ${city.avgPrice.toLocaleString('en-IN')}`,
    );
    const defaultLines = [
      `Marketplace Listings: ${summaryStats.listings}`,
      `Sale Inventory: ${summaryStats.saleCount}`,
      `Rent Inventory: ${summaryStats.rentCount}`,
      `Average Price: INR ${summaryStats.avgPrice.toLocaleString('en-IN')}`,
    ];
    const lines = [...cityLines, ...defaultLines];
    return lines.length > 0 ? lines : defaultLines;
  }, [cityDistribution, summaryStats]);
  const testimonials = [
    {
      name: 'Aarav Mehta',
      role: 'Home Buyer',
      quote: 'Shortlisting became 3x faster with filters and recommendation scoring.',
    },
    {
      name: 'Nisha Reddy',
      role: 'Investor',
      quote: 'Portfolio metrics and scenario snapshots made my decision process clear.',
    },
    {
      name: 'Rahul Sinha',
      role: 'Seller Partner',
      quote: 'Listing workflow and visibility tools helped us close leads faster.',
    },
  ];
  const valueCards = [
    {
      title: 'Verified Inventory',
      copy: 'Structured listing workflows with moderation-ready controls for quality supply.',
    },
    {
      title: 'Decision Intelligence',
      copy: 'Built-in compare, score, and investor-grade simulations for confident actions.',
    },
    {
      title: 'Role-Centric Workspace',
      copy: 'Dedicated experiences for buyers, sellers, and admins with clear ownership.',
    },
  ];

  const spotlightProperties = useMemo(() => {
    const merged = [...topViewed, ...recentViewed, ...watchlistProperties];
    const deduped = [];
    const seen = new Set();
    merged.forEach((property) => {
      if (!property || seen.has(property.id)) return;
      seen.add(property.id);
      deduped.push(property);
    });
    return deduped.slice(0, 8);
  }, [topViewed, recentViewed, watchlistProperties]);

  useEffect(() => {
    if (spotlightProperties.length <= 1) return undefined;
    const timer = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightProperties.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [spotlightProperties.length]);

  useEffect(() => {
    if (marketTicker.length <= 1) return undefined;
    const timer = setInterval(() => {
      setTickerIndex((prev) => (prev + 1) % marketTicker.length);
    }, 2400);
    return () => clearInterval(timer);
  }, [marketTicker.length]);

  useEffect(() => {
    if (testimonials.length <= 1) return undefined;
    const timer = setInterval(() => {
      setTestimonialIndex((prev) => (prev + 1) % testimonials.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [testimonials.length]);

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll('.home-page .reveal-block'));
    if (sections.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const spotlight = spotlightProperties.length > 0
    ? spotlightProperties[spotlightIndex % spotlightProperties.length]
    : null;
  const cityMaxCount = Math.max(...cityDistribution.map((city) => city.count), 1);
  const marketTimestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const smartIdentity = useMemo(() => {
    const highlighted = topViewed.map((property) => ({
      id: property.id,
      title: property.title,
      ...getSmartMatchInsights(property, overview),
    }));
    const avgScore = highlighted.length
      ? Math.round(highlighted.reduce((sum, item) => sum + item.score, 0) / highlighted.length)
      : 0;
    const topCity = cityDistribution[0];
    return {
      avgScore,
      topCity: topCity ? `${topCity.city} (${topCity.count} listings)` : 'Pan-India',
      picks: highlighted.slice(0, 3),
    };
  }, [topViewed, overview, cityDistribution]);

  function handleSpotlightMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const next = {
      x: Number(((px - 0.5) * 8).toFixed(2)),
      y: Number(((py - 0.5) * 8).toFixed(2)),
    };
    if (parallaxRafRef.current) cancelAnimationFrame(parallaxRafRef.current);
    parallaxRafRef.current = requestAnimationFrame(() => {
      setParallaxOffset((prev) => (
        prev.x === next.x && prev.y === next.y ? prev : next
      ));
      parallaxRafRef.current = 0;
    });
  }

  function resetSpotlightMove() {
    setParallaxOffset({ x: 0, y: 0 });
  }

  function updateAuthField(field, value) {
    setAuthForm({ ...authForm, [field]: value });
  }

  return (
    <main className="container page home-page">
      <section className="hero-grid reveal-block" style={{ '--reveal-delay': '0ms' }}>
        <article className="panel hero-card">
          <p className="eyebrow">Premium Multi-Page Experience</p>
          <h2>From discovery to deal closure, everything in one professional workflow.</h2>
          <p>
            Explore verified listings, compare pricing by city, and get smart recommendations that
            adapt to behavior and market trends.
          </p>
          <div className="stat-grid">
            <StatCard label="Active Listings" value={summaryStats.listings} />
            <StatCard label="For Sale" value={summaryStats.saleCount} />
            <StatCard label="For Rent" value={summaryStats.rentCount} />
            <StatCard label="Avg Price" value={`INR ${summaryStats.avgPrice.toLocaleString('en-IN')}`} />
          </div>
          <div className="hero-actions">
            <Link className="btn primary" to="/listings">Browse Listings</Link>
            <Link className="btn ghost" to="/pricing">View Plans</Link>
          </div>
        </article>

        {!isAuthenticated ? (
          <aside className="panel auth-card">
            <h3>Access Personalized Features</h3>
            <div className="auth-switch">
              <button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Login</button>
              <button className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>Register</button>
            </div>
            <form onSubmit={onAuthSubmit}>
              {authMode === 'register' ? (
                <>
                  <input
                    value={authForm.name}
                    onChange={(e) => updateAuthField('name', e.target.value)}
                    placeholder="Full name"
                    minLength={2}
                    required
                  />
                </>
              ) : null}
              <input
                type="email"
                value={authForm.email}
                onChange={(e) => updateAuthField('email', e.target.value)}
                placeholder="Email"
                required
              />
              <input
                type="password"
                value={authForm.password}
                onChange={(e) => updateAuthField('password', e.target.value)}
                placeholder="Password"
                minLength={6}
                required
              />
              {authMode === 'register' ? (
                <>
                  <input
                    value={authForm.phone}
                    onChange={(e) => updateAuthField('phone', e.target.value)}
                    placeholder="Phone"
                    pattern="[0-9+\-\s()]{7,16}"
                  />
                  <select
                    value={authForm.role}
                    onChange={(e) => updateAuthField('role', e.target.value)}
                  >
                    <option value="buyer">Buyer</option>
                    <option value="seller">Seller</option>
                  </select>
                </>
              ) : null}
              <button className="btn primary" type="submit" disabled={authLoading}>
                {authLoading ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
              {authMode === 'login' ? <Link className="hint-link" to="/auth?forgot=1">Forgot password?</Link> : null}
            </form>
          </aside>
        ) : (
          <aside className="panel welcome-card">
            <h3>Welcome back, {user.name}</h3>
            <p>Role: <strong>{user.role}</strong></p>
            <p>Use the dashboard for your role workflows and open listings for public discovery.</p>
            <Link className="btn primary" to="/dashboard">Open Dashboard</Link>
          </aside>
        )}
      </section>

      {spotlight ? (
        <section className="panel spotlight-panel reveal-block" style={{ '--reveal-delay': '80ms' }}>
          <div
            className="spotlight-media"
            onMouseMove={handleSpotlightMove}
            onMouseLeave={resetSpotlightMove}
          >
            <img
              src={resolvePropertyImage(spotlight)}
              alt={spotlight.title}
              loading="lazy"
              style={{ transform: `translate3d(${parallaxOffset.x}px, ${parallaxOffset.y}px, 0) scale(1.03)` }}
              onError={(event) => onImageError(event, spotlight)}
            />
          </div>
          <div className="spotlight-content">
            <p className="eyebrow">Featured Spotlight</p>
            <h3>{spotlight.title}</h3>
            <p>{spotlight.locality}, {spotlight.city}</p>
            <p>{spotlight.bedrooms} BHK | {spotlight.areaSqft} sqft | {spotlight.listingType.toUpperCase()}</p>
            <p className="spotlight-price">INR {spotlight.price.toLocaleString('en-IN')}</p>
            <div className="spotlight-actions">
              <Link className="btn primary" to={`/property/${spotlight.id}`}>Explore Property</Link>
              <Link className="btn ghost" to="/listings">Open All Listings</Link>
            </div>
            <div className="spotlight-dots">
              {spotlightProperties.map((property, index) => (
                <button
                  key={property.id}
                  className={index === spotlightIndex % spotlightProperties.length ? 'active' : ''}
                  onClick={() => setSpotlightIndex(index)}
                  aria-label={`View spotlight ${index + 1}`}
                />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="market-pulse-grid reveal-block" style={{ '--reveal-delay': '140ms' }}>
        <article className="panel market-panel">
          <div className="market-head">
            <div>
              <p className="eyebrow">Live Market Pulse</p>
              <h3>Demand heat by city</h3>
            </div>
            <span className="pulse-time">Updated {marketTimestamp}</span>
          </div>
          <div className="pulse-list">
            {cityDistribution.map((city) => (
              <article className="pulse-item" key={city.city}>
                <header>
                  <strong>{city.city}</strong>
                  <span>{city.count} listings</span>
                </header>
                <div className="pulse-track">
                  <div className="pulse-fill" style={{ width: `${Math.max(12, (city.count / cityMaxCount) * 100)}%` }} />
                </div>
                <p>Avg Value INR {city.avgPrice.toLocaleString('en-IN')}</p>
              </article>
            ))}
          </div>
        </article>
        <article className="panel quick-actions-panel">
          <p className="eyebrow">Quick Start</p>
          <h3>Choose your next move</h3>
          <div className="quick-actions-grid">
            <Link to="/listings" className="quick-card">
              <strong>Find Home</strong>
              <span>Search with advanced filters</span>
            </Link>
            <Link to="/pricing" className="quick-card">
              <strong>Investor Plan</strong>
              <span>Unlock ROI and premium tools</span>
            </Link>
            <Link to="/contact" className="quick-card">
              <strong>Book Demo</strong>
              <span>Talk to property advisors</span>
            </Link>
            <Link to={isAuthenticated ? '/dashboard' : '/auth'} className="quick-card">
              <strong>{isAuthenticated ? 'Open Dashboard' : 'Sign In'}</strong>
              <span>{isAuthenticated ? 'Manage portfolio & listings' : 'Enable personalized insights'}</span>
            </Link>
          </div>
        </article>
      </section>

      <section className="panel market-ticker reveal-block" style={{ '--reveal-delay': '175ms' }}>
        <p className="eyebrow">Live Market Ticker</p>
        <div className="ticker-window">
          <strong>{marketTicker[tickerIndex % marketTicker.length]}</strong>
        </div>
      </section>

      <section className="panel smart-identity-panel reveal-block" style={{ '--reveal-delay': '220ms' }}>
        <p className="eyebrow">Smart Identity</p>
        <h3>Why S&amp;D is a Smart Property Listing and Recommendation System</h3>
        <div className="smart-identity-grid">
          <article>
            <span>Engine Avg Score</span>
            <strong>{smartIdentity.avgScore}/100</strong>
          </article>
          <article>
            <span>Top Demand Cluster</span>
            <strong>{smartIdentity.topCity}</strong>
          </article>
          <article>
            <span>Explainable Ranking</span>
            <strong>Every card shows why it is recommended</strong>
          </article>
        </div>
        {smartIdentity.picks.length > 0 ? (
          <div className="smart-pick-row">
            {smartIdentity.picks.map((pick) => (
              <div key={pick.id} className="smart-pick-chip">
                <strong>{pick.title}</strong>
                <span>Smart Score {pick.score}/100</span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="home-split-grid reveal-block" style={{ '--reveal-delay': '195ms' }}>
        <article className="panel">
          <p className="eyebrow">Why S&amp;D</p>
          <h3>Built for modern property decision cycles</h3>
          <div className="value-grid">
            {valueCards.map((card) => (
              <article className="value-card" key={card.title}>
                <h4>{card.title}</h4>
                <p>{card.copy}</p>
              </article>
            ))}
          </div>
        </article>
        <article className="panel testimonial-card">
          <p className="eyebrow">Client Voice</p>
          <h3>What users say about the workflow</h3>
          <blockquote>{testimonials[testimonialIndex].quote}</blockquote>
          <p className="testimonial-meta">
            <strong>{testimonials[testimonialIndex].name}</strong> | {testimonials[testimonialIndex].role}
          </p>
          <div className="spotlight-dots">
            {testimonials.map((item, index) => (
              <button
                key={item.name}
                className={index === testimonialIndex ? 'active' : ''}
                onClick={() => setTestimonialIndex(index)}
                aria-label={`View testimonial ${index + 1}`}
              />
            ))}
          </div>
        </article>
      </section>

      <section className="insight-grid reveal-block" style={{ '--reveal-delay': '210ms' }}>
        <article className="panel">
          <p className="eyebrow">Trending Properties</p>
          <h3>Most viewed in the marketplace</h3>
          <div className="mini-grid">
            {topViewed.map((property) => (
              <article key={property.id} className="mini-card">
                <h4>{property.title}</h4>
                <p>{property.city} | {property.locality}</p>
                <p>{property.views} views | INR {property.price.toLocaleString('en-IN')}</p>
              </article>
            ))}
          </div>
        </article>
        <article className="panel">
          <p className="eyebrow">Location Intelligence</p>
          <h3>Top cities by active inventory</h3>
          <div className="city-grid">
            {cityDistribution.map((city) => (
              <article className="city-card" key={city.city}>
                <h4>{city.city}</h4>
                <p>{city.count} listings</p>
                <strong>INR {city.avgPrice.toLocaleString('en-IN')}</strong>
              </article>
            ))}
          </div>
        </article>
      </section>

      {recentViewed.length > 0 ? (
        <section className="panel recent-panel reveal-block" style={{ '--reveal-delay': '280ms' }}>
          <p className="eyebrow">Recently Viewed</p>
          <h3>Continue where you left off</h3>
          <div className="mini-grid">
            {recentViewed.slice(0, 3).map((property) => (
              <article key={property.id} className="mini-card">
                <h4>{property.title}</h4>
                <p>{property.locality}, {property.city}</p>
                <p>INR {property.price.toLocaleString('en-IN')}</p>
                <Link className="btn ghost" to={`/property/${property.id}`}>Resume View</Link>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {watchlistProperties.length > 0 ? (
        <section className="panel watchlist-panel reveal-block" style={{ '--reveal-delay': '350ms' }}>
          <p className="eyebrow">Portfolio Watchlist</p>
          <h3>Investor aggregation snapshot</h3>
          <div className="stat-grid">
            <StatCard label="Tracked Assets" value={watchlistAggregate.count} />
            <StatCard label="Total Asset Value" value={`INR ${Math.round(watchlistAggregate.totalValue).toLocaleString('en-IN')}`} />
            <StatCard label="Avg Net Yield" value={`${watchlistAggregate.avgYield.toFixed(2)}%`} />
            <StatCard label="Avg 5Y ROI" value={`${watchlistAggregate.avgRoi5y.toFixed(1)}%`} />
          </div>
        </section>
      ) : null}
    </main>
  );
}
export default memo(HomePage);
