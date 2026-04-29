import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StatCard from '@/components/stats/StatCard';

function AboutPage({ overview, indiaStates = [] }) {
  const metrics = overview?.metrics || {};
  const cityDistribution = useMemo(() => overview?.cityDistribution?.slice(0, 6) || [], [overview]);
  const [citySortMode, setCitySortMode] = useState('inventory');
  const [activeJourneyPhase, setActiveJourneyPhase] = useState(0);
  const [testimonialIndex, setTestimonialIndex] = useState(0);
  const [pauseTestimonials, setPauseTestimonials] = useState(false);
  const [impactCounters, setImpactCounters] = useState({
    listings: 0,
    users: 0,
    views: 0,
    contacts: 0,
  });
  const capabilities = [
    {
      title: 'Intelligent Discovery',
      copy: 'Advanced filtering, saved searches, and activity-driven recommendations to reduce search time.',
      stat: `${metrics.activeListings || 0} live listings`,
    },
    {
      title: 'Investor Decision Stack',
      copy: 'ROI, yield, payback, scenario snapshots, and downloadable reports for data-backed decisions.',
      stat: `${metrics.totalFavorites || 0} tracked intents`,
    },
    {
      title: 'Role-Based Operations',
      copy: 'Dedicated workflows for buyers, sellers, and admins with moderation and analytics.',
      stat: `${metrics.totalUsers || 0} registered users`,
    },
  ];
  const timeline = [
    {
      phase: 'Discover',
      detail: 'Search by location, budget, and property profile with instant market sorting.',
    },
    {
      phase: 'Evaluate',
      detail: 'Compare listings side-by-side and inspect photos, floor plans, and locality context.',
    },
    {
      phase: 'Decide',
      detail: 'Run Smart Portfolio Mode and generate investor-ready metrics for each property.',
    },
    {
      phase: 'Engage',
      detail: 'Send inquiry, save favorites, and move to guided next steps through dashboard workflows.',
    },
  ];
  const totalProperties = metrics.activeListings || 0;
  const totalViews = metrics.totalViews || 0;
  const totalFavorites = metrics.totalFavorites || 0;
  const leadership = [
    { name: 'Ritika Sharma', role: 'Head of Product', focus: 'Marketplace experience and conversion design' },
    { name: 'Arjun Iyer', role: 'Data & Recommendation Lead', focus: 'Behavior signals, ranking, and personalization' },
    { name: 'Neha Verma', role: 'Operations Director', focus: 'Seller onboarding, compliance, and support quality' },
  ];
  const pillars = [
    { title: 'Trust by Design', copy: 'Moderation-first architecture with role-level controls and quality checks.' },
    { title: 'Performance Mindset', copy: 'Fast discovery workflows with practical decision tools for every journey.' },
    { title: 'Scalable Foundation', copy: 'Structured APIs and modular components built for growth and integrations.' },
  ];
  const coverageMarquee = useMemo(() => {
    const fromOverview = (overview?.stateDistribution || [])
      .map((entry) => entry.state)
      .filter(Boolean);
    return [...new Set([...indiaStates, ...fromOverview])];
  }, [overview, indiaStates]);
  const testimonials = [
    {
      quote: 'The recommendation engine reduced our buyer shortlisting time by almost 40%.',
      name: 'Megha Khanna',
      role: 'Channel Partner',
    },
    {
      quote: 'Portfolio mode gave us investor-grade clarity before we even visited the property.',
      name: 'Rohit Menon',
      role: 'Investor Client',
    },
    {
      quote: 'Role-based workflows made admin moderation and seller operations genuinely scalable.',
      name: 'Ananya Sharma',
      role: 'Operations Lead',
    },
  ];
  const sortedCityDistribution = useMemo(() => {
    const items = [...cityDistribution];
    if (citySortMode === 'price') {
      items.sort((a, b) => Number(b.avgPrice || 0) - Number(a.avgPrice || 0));
    } else {
      items.sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
    }
    return items;
  }, [cityDistribution, citySortMode]);
  const cityBenchmarkMax = Math.max(
    1,
    ...sortedCityDistribution.map((city) => (
      citySortMode === 'price' ? Number(city.avgPrice || 0) : Number(city.count || 0)
    )),
  );
  const activeJourney = timeline[activeJourneyPhase] || timeline[0];

  useEffect(() => {
    const target = {
      listings: Number(metrics.activeListings || 0),
      users: Number(metrics.totalUsers || 0),
      views: Number(metrics.totalViews || 0),
      contacts: Number(metrics.totalContacts || 0),
    };
    const duration = 900;
    const start = performance.now();
    let frame = null;

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - ((1 - progress) ** 3);
      setImpactCounters({
        listings: Math.round(target.listings * eased),
        users: Math.round(target.users * eased),
        views: Math.round(target.views * eased),
        contacts: Math.round(target.contacts * eased),
      });
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      if (frame) cancelAnimationFrame(frame);
    };
  }, [metrics.activeListings, metrics.totalUsers, metrics.totalViews, metrics.totalContacts]);

  useEffect(() => {
    if (pauseTestimonials || testimonials.length <= 1) return undefined;
    const timer = setInterval(() => {
      setTestimonialIndex((prev) => (prev + 1) % testimonials.length);
    }, 3600);
    return () => clearInterval(timer);
  }, [pauseTestimonials, testimonials.length]);

  return (
    <main className="container page about-page">
      <section className="panel about-hero">
        <div>
          <p className="eyebrow">About S&amp;D Real Estate</p>
          <h2>Engineered as a modern property platform for discovery, analysis, and closure.</h2>
          <p>
            The platform combines professional listing workflows with intelligent recommendation logic,
            investor-grade analytics, and a responsive multi-page experience built for real-world use.
          </p>
          <div className="hero-actions">
            <Link className="btn primary" to="/listings">Explore Listings</Link>
            <Link className="btn ghost" to="/contact">Talk to Team</Link>
          </div>
        </div>
        <div className="about-hero-metrics">
          <StatCard label="Active Listings" value={totalProperties} />
          <StatCard label="Marketplace Views" value={totalViews} />
          <StatCard label="Buyer Favorites" value={totalFavorites} />
          <StatCard label="Registered Users" value={metrics.totalUsers || 0} />
        </div>
      </section>

      <section className="about-impact-grid">
        <article className="panel impact-card">
          <span>Live Listings</span>
          <strong>{impactCounters.listings.toLocaleString('en-IN')}</strong>
        </article>
        <article className="panel impact-card">
          <span>Registered Users</span>
          <strong>{impactCounters.users.toLocaleString('en-IN')}</strong>
        </article>
        <article className="panel impact-card">
          <span>Marketplace Views</span>
          <strong>{impactCounters.views.toLocaleString('en-IN')}</strong>
        </article>
        <article className="panel impact-card">
          <span>Client Inquiries</span>
          <strong>{impactCounters.contacts.toLocaleString('en-IN')}</strong>
        </article>
      </section>

      <section className="about-capability-grid">
        {capabilities.map((item) => (
          <article className="panel capability-card" key={item.title}>
            <p className="eyebrow">Capability</p>
            <h3>{item.title}</h3>
            <p>{item.copy}</p>
            <strong>{item.stat}</strong>
          </article>
        ))}
      </section>

      <section
        className="panel about-testimonial-slider"
        onMouseEnter={() => setPauseTestimonials(true)}
        onMouseLeave={() => setPauseTestimonials(false)}
      >
        <p className="eyebrow">Client Feedback</p>
        <h3>Trusted by buyers, sellers, and growth teams</h3>
        <blockquote>
          “{testimonials[testimonialIndex].quote}”
        </blockquote>
        <p className="testimonial-attribution">
          <strong>{testimonials[testimonialIndex].name}</strong> · {testimonials[testimonialIndex].role}
        </p>
        <div className="slider-dots">
          {testimonials.map((item, index) => (
            <button
              key={item.name}
              className={index === testimonialIndex ? 'active' : ''}
              onClick={() => setTestimonialIndex(index)}
              aria-label={`Show testimonial ${index + 1}`}
            />
          ))}
        </div>
      </section>

      <section className="about-market-grid">
        <article className="panel">
          <div className="market-headline">
            <div>
              <p className="eyebrow">Market Intelligence</p>
              <h3>Interactive city demand board</h3>
            </div>
            <div className="chip-row">
              <button
                className={`chip ${citySortMode === 'inventory' ? 'active' : ''}`}
                onClick={() => setCitySortMode('inventory')}
              >
                Sort by Inventory
              </button>
              <button
                className={`chip ${citySortMode === 'price' ? 'active' : ''}`}
                onClick={() => setCitySortMode('price')}
              >
                Sort by Avg Price
              </button>
            </div>
          </div>
          <div className="city-demand-list">
            {sortedCityDistribution.length === 0 ? (
              <p>City demand insights will appear here once market data is available.</p>
            ) : sortedCityDistribution.map((city) => {
              const value = citySortMode === 'price' ? Number(city.avgPrice || 0) : Number(city.count || 0);
              const width = Math.max(8, Math.round((value / cityBenchmarkMax) * 100));
              return (
                <article key={`${city.city}-${citySortMode}`} className="city-demand-item">
                  <header>
                    <strong>{city.city}</strong>
                    <span>
                      {citySortMode === 'price'
                        ? `INR ${Number(city.avgPrice || 0).toLocaleString('en-IN')}`
                        : `${city.count} listings`}
                    </span>
                  </header>
                  <div className="city-demand-track">
                    <div className="city-demand-fill" style={{ width: `${width}%` }} />
                  </div>
                </article>
              );
            })}
          </div>
        </article>
        <article className="panel">
          <p className="eyebrow">Journey Navigator</p>
          <h3>Understand the user workflow by phase</h3>
          <div className="journey-tabs">
            {timeline.map((step, index) => (
              <button
                key={step.phase}
                className={`journey-tab ${activeJourneyPhase === index ? 'active' : ''}`}
                onClick={() => setActiveJourneyPhase(index)}
              >
                {step.phase}
              </button>
            ))}
          </div>
          <article className="journey-preview">
            <span>Phase {String(activeJourneyPhase + 1).padStart(2, '0')}</span>
            <h4>{activeJourney.phase}</h4>
            <p>{activeJourney.detail}</p>
            <Link className="btn ghost" to="/listings">Try This Step</Link>
          </article>
        </article>
      </section>

      <section className="about-lead-grid">
        <article className="panel">
          <p className="eyebrow">Leadership</p>
          <h3>Cross-functional team behind the platform</h3>
          <div className="leadership-list">
            {leadership.map((leader) => (
              <article key={leader.name} className="leader-card">
                <h4>{leader.name}</h4>
                <p>{leader.role}</p>
                <span>{leader.focus}</span>
              </article>
            ))}
          </div>
        </article>
        <article className="panel">
          <p className="eyebrow">Core Pillars</p>
          <h3>What defines our product standards</h3>
          <div className="pillar-list">
            {pillars.map((pillar) => (
              <article key={pillar.title} className="pillar-card">
                <h4>{pillar.title}</h4>
                <p>{pillar.copy}</p>
              </article>
            ))}
          </div>
        </article>
      </section>

      <section className="panel about-marquee">
        <p className="eyebrow">Coverage Network</p>
        <div className="marquee-track">
          {[...coverageMarquee, ...coverageMarquee].map((stateName, index) => (
            <span key={`${stateName}-${index}`}>{stateName}</span>
          ))}
        </div>
      </section>

      <section className="about-story-grid">
        <article className="panel">
          <p className="eyebrow">Execution Flow</p>
          <h3>How the platform moves a user from search to decision</h3>
          <div className="about-timeline">
            {timeline.map((step, index) => (
              <article key={step.phase} className="timeline-item">
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <h4>{step.phase}</h4>
                  <p>{step.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </article>
        <article className="panel">
          <p className="eyebrow">City Footprint</p>
          <h3>Inventory presence across key markets</h3>
          <div className="about-city-list">
            {cityDistribution.length === 0 ? (
              <p>City-level market data will appear here as listings grow.</p>
            ) : cityDistribution.map((city) => (
              <article className="about-city-item" key={city.city}>
                <header>
                  <strong>{city.city}</strong>
                  <span>{city.count} listings</span>
                </header>
                <p>Avg Price INR {city.avgPrice.toLocaleString('en-IN')}</p>
              </article>
            ))}
          </div>
        </article>
      </section>
    </main>
  );
}


export default AboutPage;
