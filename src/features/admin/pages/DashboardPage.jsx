import { memo, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import StatCard from '@/components/stats/StatCard';
import { derivePricingDraft } from '@/lib/pricing';
import { validatePropertyPayload } from '@/lib/validation';
import { optimizePropertyUploadImage } from '@/lib/imageUpload';

function DashboardPage({
  user,
  favorites,
  recommendations,
  sellerProperties,
  adminStats,
  adminUsers = [],
  adminContacts = [],
  adminSubscriptionRequests = [],
  mySubscriptionRequests = [],
  pricingConfig,
  onCreateProperty,
  onDeleteProperty,
  onStatusChange,
  onAdminEditProperty,
  onRemoveUser,
  onSendUserEmail,
  onUpdateContactRequest,
  onDeleteContactRequest,
  onUpdatePricingPlans,
  onReviewSubscriptionRequest,
  onDeleteSubscriptionRequest,
}) {
  const isBuyer = user.role === 'buyer';
  const isSeller = user.role === 'seller';
  const isAdmin = user.role === 'admin';
  const [sellerStatusFilter, setSellerStatusFilter] = useState('all');
  const [adminUserSearch, setAdminUserSearch] = useState('');
  const [adminContactSearch, setAdminContactSearch] = useState('');
  const [adminContactStatus, setAdminContactStatus] = useState('all');
  const [adminContactType, setAdminContactType] = useState('all');
  const [adminSubscriptionSearch, setAdminSubscriptionSearch] = useState('');
  const [adminSubscriptionStatus, setAdminSubscriptionStatus] = useState('all');
  const [pricingDraft, setPricingDraft] = useState(() => derivePricingDraft(pricingConfig));
  const [recommendationSort, setRecommendationSort] = useState('score');
  const [propertyErrors, setPropertyErrors] = useState({});
  const [propertyImageInfo, setPropertyImageInfo] = useState('');
  const [propertyImageUploading, setPropertyImageUploading] = useState(false);
  const [propertyDropActive, setPropertyDropActive] = useState(false);
  const propertyPhotoInputRef = useRef(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    city: '',
    state: '',
    locality: '',
    address: '',
    price: '',
    listingType: 'sale',
    propertyType: 'apartment',
    bedrooms: 2,
    bathrooms: 2,
    areaSqft: 900,
    image: '',
    amenities: '',
  });
  const roleHeadline = isBuyer
    ? 'Personalized buying workspace'
    : isSeller
      ? 'Listing and pipeline control center'
      : 'Platform governance and moderation center';
  const roleSubline = isBuyer
    ? 'Track favorites, review recommendations, and continue your property decisions.'
    : isSeller
      ? 'Publish listings, monitor inventory status, and manage active properties in one place.'
      : 'Monitor marketplace health, moderate inventory, and manage platform users.';
  const filteredSellerProperties = useMemo(() => sellerProperties.filter((property) => (
    sellerStatusFilter === 'all' ? true : property.status === sellerStatusFilter
  )), [sellerProperties, sellerStatusFilter]);
  const filteredAdminUsers = useMemo(() => adminUsers.filter((entry) => (
    entry.name.toLowerCase().includes(adminUserSearch.toLowerCase())
    || entry.email.toLowerCase().includes(adminUserSearch.toLowerCase())
  )), [adminUsers, adminUserSearch]);
  const filteredAdminContacts = useMemo(() => adminContacts.filter((entry) => {
    const statusOk = adminContactStatus === 'all' || entry.status === adminContactStatus;
    const typeOk = adminContactType === 'all' || entry.type === adminContactType;
    const searchNeedle = adminContactSearch.trim().toLowerCase();
    const searchOk = !searchNeedle || `${entry.name} ${entry.email} ${entry.purpose} ${entry.message}`.toLowerCase().includes(searchNeedle);
    return statusOk && typeOk && searchOk;
  }), [adminContacts, adminContactSearch, adminContactStatus, adminContactType]);
  const filteredAdminSubscriptionRequests = useMemo(() => adminSubscriptionRequests.filter((entry) => {
    const statusOk = adminSubscriptionStatus === 'all' || entry.status === adminSubscriptionStatus;
    const needle = adminSubscriptionSearch.trim().toLowerCase();
    const searchOk = !needle || `${entry.name} ${entry.email} ${entry.requestedPlan} ${entry.role}`.toLowerCase().includes(needle);
    return statusOk && searchOk;
  }), [adminSubscriptionRequests, adminSubscriptionSearch, adminSubscriptionStatus]);
  const sortedRecommendations = useMemo(() => [...recommendations].sort((a, b) => (
    recommendationSort === 'score'
      ? (b.score || 0) - (a.score || 0)
      : a.city.localeCompare(b.city)
  )), [recommendations, recommendationSort]);
  const workspaceUpdates = useMemo(() => (isBuyer
    ? [
        `You currently track ${favorites.length} favorite properties.`,
        `${recommendations.length} recommendations are ready for review.`,
        'Open property detail pages to run portfolio simulations.',
      ]
    : isSeller
      ? [
          `${sellerProperties.length} total listings are synced to your workspace.`,
          `${sellerProperties.filter((p) => p.status === 'active').length} listings are currently active.`,
          'Use status filters below to manage listing quality faster.',
        ]
      : [
          `${adminStats?.activeListings || 0} active listings are visible marketplace-wide.`,
          `${adminUsers.length} users are currently in system records.`,
          'Run moderation actions to maintain quality and trust.',
        ]), [isBuyer, isSeller, favorites.length, recommendations.length, sellerProperties, adminStats?.activeListings, adminUsers.length]);
  const listingStatusCounts = useMemo(() => sellerProperties.reduce((acc, property) => {
    const key = property.status || 'active';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {}), [sellerProperties]);
  const listingStatusRows = useMemo(() => Object.entries(listingStatusCounts)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count), [listingStatusCounts]);
  const pendingVerificationQueue = useMemo(() => [...sellerProperties]
    .filter((property) => String(property.status || '').toLowerCase() === 'pending')
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)), [sellerProperties]);
  const statusTotal = useMemo(() => Math.max(1, listingStatusRows.reduce((sum, row) => sum + row.count, 0)), [listingStatusRows]);
  const topRecommendations = useMemo(() => recommendations.slice(0, 4), [recommendations]);
  const recommendationMaxScore = useMemo(() => Math.max(100, ...topRecommendations.map((rec) => rec.score || 0)), [topRecommendations]);
  const quickActions = useMemo(() => (isBuyer
    ? [
        { label: 'Browse Listings', desc: 'Find properties with smart filters', to: '/listings' },
        { label: 'Investor Plans', desc: 'See premium analytics features', to: '/pricing' },
        { label: 'Book Site Visit', desc: 'Connect with advisor team', to: '/contact' },
      ]
    : isSeller
      ? [
          { label: 'Open Listings', desc: 'Review current inventory', to: '/listings' },
          { label: 'Pricing Plans', desc: 'Upgrade listing visibility', to: '/pricing' },
          { label: 'Support Desk', desc: 'Get publishing assistance', to: '/contact' },
        ]
      : [
          { label: 'Marketplace View', desc: 'Inspect public listing quality', to: '/listings' },
          { label: 'Commercial Plans', desc: 'Review enterprise packaging', to: '/pricing' },
          { label: 'Team Contact', desc: 'Coordinate operations', to: '/contact' },
        ]), [isBuyer, isSeller]);
  const heroStats = useMemo(() => (isBuyer
    ? [
        { label: 'Favorites', value: favorites.length },
        { label: 'Recommendations', value: recommendations.length },
        { label: 'Saved Opportunities', value: favorites.length + recommendations.length },
        { label: 'Role', value: 'Buyer' },
      ]
    : isSeller
      ? [
          { label: 'My Listings', value: sellerProperties.length },
          { label: 'Active', value: sellerProperties.filter((p) => p.status === 'active').length },
          { label: 'Blocked', value: sellerProperties.filter((p) => p.status === 'blocked').length },
          { label: 'Role', value: 'Seller' },
        ]
      : [
          { label: 'Active Listings', value: adminStats?.activeListings || 0 },
          { label: 'Total Users', value: adminStats?.totalUsers || 0 },
          { label: 'Total Views', value: adminStats?.totalViews || 0 },
          { label: 'Role', value: 'Admin' },
        ]), [isBuyer, isSeller, favorites.length, recommendations.length, sellerProperties, adminStats?.activeListings, adminStats?.totalUsers, adminStats?.totalViews]);

  async function submitProperty(event) {
    event.preventDefault();
    const nextErrors = validatePropertyPayload(form);
    if (Object.keys(nextErrors).length > 0) {
      setPropertyErrors(nextErrors);
      return;
    }
    const result = await onCreateProperty(form);
    if (!result?.ok) {
      setPropertyErrors(result?.errors || {});
      return;
    }
    setPropertyErrors({});
    setForm({
      title: '',
      description: '',
      city: '',
      state: '',
      locality: '',
      address: '',
      price: '',
      listingType: 'sale',
      propertyType: 'apartment',
      bedrooms: 2,
      bathrooms: 2,
      areaSqft: 900,
      image: '',
      amenities: '',
    });
    setPropertyImageInfo('');
  }

  function updatePropertyField(field, value) {
    setForm({ ...form, [field]: value });
    if (propertyErrors[field]) {
      setPropertyErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  async function processPropertyPhotoFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPropertyErrors((prev) => ({ ...prev, image: 'Please upload a valid image file.' }));
      return;
    }
    const maxSizeMb = 8;
    if (file.size > maxSizeMb * 1024 * 1024) {
      setPropertyErrors((prev) => ({ ...prev, image: `Image size must be under ${maxSizeMb} MB.` }));
      return;
    }
    setPropertyImageUploading(true);
    try {
      const optimized = await optimizePropertyUploadImage(file);
      setForm((prev) => ({ ...prev, image: optimized.dataUrl }));
      setPropertyImageInfo(
        `${file.name} optimized to ${optimized.width}x${optimized.height} (${Math.round(optimized.estimatedBytes / 1024)} KB)`,
      );
      setPropertyErrors((prev) => {
        const next = { ...prev };
        delete next.image;
        return next;
      });
    } catch (err) {
      const message = err instanceof Error && err.message
        ? err.message
        : 'Failed to upload image. Please retry.';
      setPropertyErrors((prev) => ({ ...prev, image: message }));
    } finally {
      setPropertyImageUploading(false);
    }
  }

  async function uploadPropertyPhoto(event) {
    const file = event.target.files?.[0];
    await processPropertyPhotoFile(file);
    event.target.value = '';
  }

  async function handlePropertyDrop(event) {
    event.preventDefault();
    setPropertyDropActive(false);
    const file = event.dataTransfer?.files?.[0];
    await processPropertyPhotoFile(file);
  }

  function removeUploadedPhoto() {
    setForm((prev) => ({ ...prev, image: '' }));
    setPropertyImageInfo('');
  }

  function updateDraftPlanPrice(planId, value) {
    setPricingDraft((prev) => prev.map((plan) => (
      plan.id === planId
        ? { ...plan, monthlyPrice: Math.max(0, Number(value || 0)) }
        : plan
    )));
  }

  return (
    <main className="container page dashboard">
      <section className="panel dashboard-hero">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h2>{roleHeadline}</h2>
          <p>{roleSubline}</p>
          <div className="hero-actions">
            <Link className="btn primary" to="/listings">Open Listings</Link>
            <Link className="btn ghost" to="/contact">Contact Team</Link>
          </div>
        </div>
        <div className="stat-grid">
          {heroStats.map((item) => (
            <StatCard key={item.label} label={item.label} value={item.value} />
          ))}
        </div>
      </section>
      <section className="dashboard-overview-grid">
        <article className="panel dashboard-panel">
          <p className="eyebrow">Workspace Shortcuts</p>
          <h3>Move faster with focused actions</h3>
          <div className="shortcut-grid">
            {quickActions.map((item) => (
              <Link key={item.label} className="shortcut-item" to={item.to}>
                <strong>{item.label}</strong>
                <span>{item.desc}</span>
              </Link>
            ))}
          </div>
        </article>
        <article className="panel dashboard-panel">
          <p className="eyebrow">Live Pulse</p>
          <h3>{isBuyer ? 'Recommendation confidence' : 'Listing status distribution'}</h3>
          <div className="pulse-list dashboard-pulse">
            {isBuyer ? (
              topRecommendations.length === 0 ? (
                <p>No recommendation signals available yet.</p>
              ) : topRecommendations.map((rec) => (
                <article className="pulse-item" key={rec.id}>
                  <header>
                    <strong>{rec.title}</strong>
                    <span>{rec.score}</span>
                  </header>
                  <div className="pulse-track">
                    <div className="pulse-fill" style={{ width: `${Math.max(10, ((rec.score || 0) / recommendationMaxScore) * 100)}%` }} />
                  </div>
                  <p>{rec.city} | {rec.propertyType}</p>
                </article>
              ))
            ) : (
              listingStatusRows.length === 0 ? (
                <p>No listing activity available yet.</p>
              ) : listingStatusRows.map((row) => (
                <article className="pulse-item" key={row.label}>
                  <header>
                    <strong>{row.label.toUpperCase()}</strong>
                    <span>{row.count}</span>
                  </header>
                  <div className="pulse-track">
                    <div className="pulse-fill" style={{ width: `${Math.max(10, (row.count / statusTotal) * 100)}%` }} />
                  </div>
                  <p>{Math.round((row.count / statusTotal) * 100)}% of visible listings</p>
                </article>
              ))
            )}
          </div>
        </article>
      </section>
      <section className="panel dashboard-panel activity-panel">
        <p className="eyebrow">Workspace Activity</p>
        <h3>Live operational snapshot</h3>
        <div className="activity-list">
          {workspaceUpdates.map((text) => (
            <article key={text}>
              <span />
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
      {isBuyer ? (
        <>
          <section className="panel dashboard-panel">
            <h3>My Subscription</h3>
            <div className="subscription-current">
              <article className="mini-card">
                <h4>Current Plan</h4>
                <p>{String(user.subscription?.plan || 'starter').toUpperCase()}</p>
              </article>
              <article className="mini-card">
                <h4>Plan Status</h4>
                <p>{String(user.subscription?.status || 'active').toUpperCase()}</p>
              </article>
              <article className="mini-card">
                <h4>Requests</h4>
                <p>{mySubscriptionRequests.length}</p>
              </article>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Requested Plan</th>
                    <th>Cycle</th>
                    <th>Status</th>
                    <th>Requested On</th>
                  </tr>
                </thead>
                <tbody>
                  {mySubscriptionRequests.slice(0, 8).map((request) => (
                    <tr key={request.id}>
                      <td data-label="Requested Plan">{request.requestedPlan}</td>
                      <td data-label="Cycle">{request.billingCycle}</td>
                      <td data-label="Status">
                        <span className={`status-chip status-${request.status || 'pending'}`}>{request.status}</span>
                      </td>
                      <td data-label="Requested On">{new Date(request.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {mySubscriptionRequests.length === 0 ? <p>No subscription requests yet.</p> : null}
          </section>
          <section className="panel dashboard-panel">
            <h3>Favorites</h3>
            {favorites.length === 0 ? <p>No favorites yet.</p> : null}
            <div className="mini-grid">
              {favorites.map((fav) => (
                <article key={fav.id} className="mini-card">
                  <h4>{fav.property.title}</h4>
                  <p>{fav.property.city} - INR {fav.property.price.toLocaleString('en-IN')}</p>
                </article>
              ))}
            </div>
          </section>
          <section className="panel dashboard-panel">
            <h3>Smart Recommendations</h3>
            <div className="dashboard-toolbar">
              <span>Sort by</span>
              <div className="chip-row">
                <button
                  className={`chip ${recommendationSort === 'score' ? 'active' : ''}`}
                  onClick={() => setRecommendationSort('score')}
                >
                  Score
                </button>
                <button
                  className={`chip ${recommendationSort === 'city' ? 'active' : ''}`}
                  onClick={() => setRecommendationSort('city')}
                >
                  City
                </button>
              </div>
            </div>
            <div className="mini-grid">
              {sortedRecommendations.map((rec) => (
                <article key={rec.id} className="mini-card">
                  <h4>{rec.title}</h4>
                  <p>{rec.city} - {rec.propertyType}</p>
                  <p>Score: {rec.score}</p>
                  <div className="score-track">
                    <div className="score-fill" style={{ width: `${Math.max(8, Math.min(100, rec.score || 0))}%` }} />
                  </div>
                  <p className="hint">{rec.recommendationReason}</p>
                </article>
              ))}
            </div>
          </section>
        </>
      ) : null}

      {isSeller ? (
        <>
          <section className="panel dashboard-panel">
            <h3>My Subscription</h3>
            <div className="subscription-current">
              <article className="mini-card">
                <h4>Current Plan</h4>
                <p>{String(user.subscription?.plan || 'starter').toUpperCase()}</p>
              </article>
              <article className="mini-card">
                <h4>Plan Status</h4>
                <p>{String(user.subscription?.status || 'active').toUpperCase()}</p>
              </article>
              <article className="mini-card">
                <h4>Requests</h4>
                <p>{mySubscriptionRequests.length}</p>
              </article>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Requested Plan</th>
                    <th>Cycle</th>
                    <th>Status</th>
                    <th>Requested On</th>
                  </tr>
                </thead>
                <tbody>
                  {mySubscriptionRequests.slice(0, 8).map((request) => (
                    <tr key={request.id}>
                      <td data-label="Requested Plan">{request.requestedPlan}</td>
                      <td data-label="Cycle">{request.billingCycle}</td>
                      <td data-label="Status">
                        <span className={`status-chip status-${request.status || 'pending'}`}>{request.status}</span>
                      </td>
                      <td data-label="Requested On">{new Date(request.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {mySubscriptionRequests.length === 0 ? <p>No subscription requests yet.</p> : null}
          </section>
          <section className="panel dashboard-panel">
            <h3>Post New Property</h3>
            <form className="property-form" onSubmit={submitProperty}>
              <input value={form.title} onChange={(e) => updatePropertyField('title', e.target.value)} placeholder="Title" required />
              {propertyErrors.title ? <p className="field-error">{propertyErrors.title}</p> : null}
              <input value={form.city} onChange={(e) => updatePropertyField('city', e.target.value)} placeholder="City" required />
              {propertyErrors.city ? <p className="field-error">{propertyErrors.city}</p> : null}
              <input value={form.locality} onChange={(e) => updatePropertyField('locality', e.target.value)} placeholder="Locality" />
              <input type="number" value={form.price} onChange={(e) => updatePropertyField('price', e.target.value)} placeholder="Price" min={1} required />
              {propertyErrors.price ? <p className="field-error">{propertyErrors.price}</p> : null}
              <input type="number" value={form.areaSqft} onChange={(e) => updatePropertyField('areaSqft', e.target.value)} placeholder="Area sqft" min={100} required />
              {propertyErrors.areaSqft ? <p className="field-error">{propertyErrors.areaSqft}</p> : null}
              <input type="number" value={form.bedrooms} onChange={(e) => updatePropertyField('bedrooms', e.target.value)} placeholder="Bedrooms" min={1} max={10} required />
              {propertyErrors.bedrooms ? <p className="field-error">{propertyErrors.bedrooms}</p> : null}
              <input type="number" value={form.bathrooms} onChange={(e) => updatePropertyField('bathrooms', e.target.value)} placeholder="Bathrooms" min={1} max={10} required />
              {propertyErrors.bathrooms ? <p className="field-error">{propertyErrors.bathrooms}</p> : null}
              <select value={form.listingType} onChange={(e) => updatePropertyField('listingType', e.target.value)}>
                <option value="sale">Sale</option>
                <option value="rent">Rent</option>
              </select>
              <select value={form.propertyType} onChange={(e) => updatePropertyField('propertyType', e.target.value)}>
                <option value="apartment">Apartment</option>
                <option value="villa">Villa</option>
                <option value="bungalow">Bungalow</option>
                <option value="studio">Studio</option>
              </select>
              <div
                className={`drop-upload-zone ${propertyDropActive ? 'active' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (!propertyImageUploading) setPropertyDropActive(true);
                }}
                onDragLeave={() => setPropertyDropActive(false)}
                onDrop={handlePropertyDrop}
              >
                <p>Drag and drop property photo here</p>
                <span>Minimum size: 1200x675 px</span>
                <button
                  type="button"
                  className="btn ghost"
                  disabled={propertyImageUploading}
                  onClick={() => propertyPhotoInputRef.current?.click()}
                >
                  {propertyImageUploading ? 'Uploading...' : 'Choose Photo'}
                </button>
                <input
                  ref={propertyPhotoInputRef}
                  className="hidden-file-input"
                  type="file"
                  accept="image/*"
                  onChange={uploadPropertyPhoto}
                  disabled={propertyImageUploading}
                />
              </div>
              {propertyImageUploading ? <p className="field-helper">Optimizing image for listing quality...</p> : null}
              {propertyImageInfo ? <p className="field-helper">{propertyImageInfo}</p> : null}
              {form.image ? (
                <img className="property-upload-preview" src={form.image} alt="Property upload preview" />
              ) : null}
              {form.image ? <button className="btn ghost" type="button" onClick={removeUploadedPhoto}>Remove Photo</button> : null}
              {propertyErrors.image ? <p className="field-error">{propertyErrors.image}</p> : null}
              <input value={form.amenities} onChange={(e) => updatePropertyField('amenities', e.target.value)} placeholder="Amenities comma-separated" />
              <textarea value={form.description} onChange={(e) => updatePropertyField('description', e.target.value)} placeholder="Description" rows={4} />
              <button className="btn primary" type="submit">Publish Property</button>
              {Object.keys(propertyErrors).length > 0 ? (
                <p className="field-error">{Object.values(propertyErrors)[0]}</p>
              ) : null}
            </form>
          </section>
          <section className="panel dashboard-panel">
            <h3>My Listings</h3>
            <div className="dashboard-toolbar">
              <span>Status filter</span>
              <div className="chip-row">
                {['all', 'pending', 'active', 'blocked', 'sold'].map((status) => (
                  <button
                    key={status}
                    className={`chip ${sellerStatusFilter === status ? 'active' : ''}`}
                    onClick={() => setSellerStatusFilter(status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>City</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSellerProperties.map((p) => (
                    <tr key={p.id}>
                      <td data-label="Title">{p.title}</td>
                      <td data-label="City">{p.city}</td>
                      <td data-label="Price">INR {p.price.toLocaleString('en-IN')}</td>
                      <td data-label="Status">{p.status}</td>
                      <td data-label="Actions"><button className="btn danger" onClick={() => onDeleteProperty(p.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredSellerProperties.length === 0 ? <p>No listings found for this filter.</p> : null}
          </section>
        </>
      ) : null}

      {isAdmin ? (
        <>
          <section className="panel dashboard-panel pending-queue-panel">
            <div className="pending-queue-head">
              <div>
                <p className="eyebrow">Pending Verification Queue</p>
                <h3>Listings waiting for admin approval</h3>
              </div>
              <span className="badge badge-primary">{pendingVerificationQueue.length} pending</span>
            </div>
            {pendingVerificationQueue.length === 0 ? (
              <p>No pending listings. Verification queue is clear.</p>
            ) : (
              <div className="pending-queue-grid">
                {pendingVerificationQueue.slice(0, 8).map((property) => (
                  <article key={property.id} className="pending-queue-item">
                    <div>
                      <h4>{property.title}</h4>
                      <p>{property.locality}, {property.city}</p>
                      <span>
                        Seller: {(property.sellerId || '').slice(0, 8)}...
                        {' • '}
                        {new Date(property.createdAt || Date.now()).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <div className="moderate-actions">
                      <button className="btn ghost" onClick={() => onStatusChange(property.id, 'active')}>Approve</button>
                      <button className="btn ghost" onClick={() => onStatusChange(property.id, 'blocked')}>Reject</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="panel dashboard-panel">
            <h3>System Analytics</h3>
            {adminStats ? (
              <div className="stat-grid">
                <StatCard label="Active Listings" value={adminStats.activeListings} />
                <StatCard label="Total Users" value={adminStats.totalUsers} />
                <StatCard label="Total Favorites" value={adminStats.totalFavorites} />
                <StatCard label="Total Views" value={adminStats.totalViews} />
                <StatCard label="Open Requests" value={adminStats.openContacts || 0} />
                <StatCard label="Pending Subscriptions" value={adminStats.pendingSubscriptionRequests || 0} />
              </div>
            ) : null}
          </section>
          <section className="panel dashboard-panel">
            <h3>Pricing Control (Admin Only)</h3>
            <p className="hint">Only admin updates here are reflected on the public pricing page.</p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th>Badge</th>
                    <th>Monthly Price (INR)</th>
                    <th>CTA</th>
                  </tr>
                </thead>
                <tbody>
                  {pricingDraft.map((plan) => (
                    <tr key={plan.id}>
                      <td data-label="Plan">{plan.name}</td>
                      <td data-label="Badge">{plan.badge || '-'}</td>
                      <td data-label="Monthly Price (INR)">
                        <input
                          type="number"
                          min={0}
                          value={plan.monthlyPrice}
                          onChange={(e) => updateDraftPlanPrice(plan.id, e.target.value)}
                        />
                      </td>
                      <td data-label="CTA">{plan.cta || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="hero-actions">
              <button
                className="btn primary"
                onClick={() => onUpdatePricingPlans(pricingDraft)}
                disabled={pricingDraft.length === 0}
              >
                Publish Pricing
              </button>
            </div>
          </section>
          <section className="panel dashboard-panel">
            <h3>Subscription Approval Requests</h3>
            <div className="dashboard-toolbar request-toolbar">
              <input
                value={adminSubscriptionSearch}
                onChange={(e) => setAdminSubscriptionSearch(e.target.value)}
                placeholder="Search by name, email, plan, role"
              />
              <div className="chip-row">
                {['all', 'pending', 'approved', 'rejected'].map((status) => (
                  <button
                    key={status}
                    className={`chip ${adminSubscriptionStatus === status ? 'active' : ''}`}
                    onClick={() => setAdminSubscriptionStatus(status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Requested Plan</th>
                    <th>Cycle</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdminSubscriptionRequests.map((item) => (
                    <tr key={item.id}>
                      <td data-label="User">
                        <strong>{item.name}</strong>
                        <br />
                        <span className="muted-cell">{item.email}</span>
                      </td>
                      <td data-label="Role">{item.role}</td>
                      <td data-label="Requested Plan">{item.requestedPlan}</td>
                      <td data-label="Cycle">{item.billingCycle || 'monthly'}</td>
                      <td data-label="Status">
                        <span className={`status-chip status-${item.status || 'pending'}`}>{item.status}</span>
                      </td>
                      <td data-label="Actions" className="moderate-actions">
                        {item.status === 'pending' ? (
                          <>
                            <button className="btn ghost" onClick={() => onReviewSubscriptionRequest(item.id, 'approved')}>Approve</button>
                            <button className="btn ghost" onClick={() => onReviewSubscriptionRequest(item.id, 'rejected')}>Reject</button>
                            <button className="btn danger" onClick={() => onDeleteSubscriptionRequest(item.id)}>Delete</button>
                          </>
                        ) : (
                          <>
                            <span className="hint">Reviewed</span>
                            <button className="btn danger" onClick={() => onDeleteSubscriptionRequest(item.id)}>Delete</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredAdminSubscriptionRequests.length === 0 ? <p>No subscription requests found.</p> : null}
          </section>
          <section className="panel dashboard-panel">
            <h3>User Management</h3>
            <div className="dashboard-toolbar">
              <span>Search user</span>
              <input
                value={adminUserSearch}
                onChange={(e) => setAdminUserSearch(e.target.value)}
                placeholder="Search by name or email"
              />
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdminUsers.map((u) => (
                    <tr key={u.id}>
                      <td data-label="Name">{u.name}</td>
                      <td data-label="Email">{u.email}</td>
                      <td data-label="Role">{u.role}</td>
                      <td data-label="Actions" className="moderate-actions">
                        <button className="btn ghost" onClick={() => onSendUserEmail(u)}>Email</button>
                        {u.role === 'admin' ? '-' : <button className="btn danger" onClick={() => onRemoveUser(u.id)}>Delete</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredAdminUsers.length === 0 ? <p>No users match this search.</p> : null}
          </section>
          <section className="panel dashboard-panel">
            <h3>Enquiry & Request Management</h3>
            <div className="dashboard-toolbar request-toolbar">
              <input
                value={adminContactSearch}
                onChange={(e) => setAdminContactSearch(e.target.value)}
                placeholder="Search by name, email, purpose, or message"
              />
              <div className="chip-row">
                {['all', 'new', 'in_progress', 'resolved', 'closed'].map((status) => (
                  <button
                    key={status}
                    className={`chip ${adminContactStatus === status ? 'active' : ''}`}
                    onClick={() => setAdminContactStatus(status)}
                  >
                    {status === 'in_progress' ? 'in-progress' : status}
                  </button>
                ))}
              </div>
              <div className="chip-row">
                {['all', 'enquiry', 'request'].map((type) => (
                  <button
                    key={type}
                    className={`chip ${adminContactType === type ? 'active' : ''}`}
                    onClick={() => setAdminContactType(type)}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Purpose</th>
                    <th>Type</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdminContacts.map((item) => (
                    <tr key={item.id}>
                      <td data-label="User">
                        <strong>{item.name}</strong>
                        <br />
                        <span className="muted-cell">{item.email}</span>
                      </td>
                      <td data-label="Purpose">
                        <strong>{item.purpose}</strong>
                        {item.selectedPlan ? (
                          <p className="table-meta">
                            Plan: {item.selectedPlan} ({item.billingCycle || 'monthly'})
                          </p>
                        ) : null}
                        <p className="table-note">{item.message}</p>
                      </td>
                      <td data-label="Type">{item.type}</td>
                      <td data-label="Priority">
                        <select
                          value={item.priority || 'normal'}
                          onChange={(e) => onUpdateContactRequest(item.id, { priority: e.target.value })}
                        >
                          <option value="low">low</option>
                          <option value="normal">normal</option>
                          <option value="high">high</option>
                          <option value="urgent">urgent</option>
                        </select>
                      </td>
                      <td data-label="Status">
                        <span className={`status-chip status-${item.status || 'new'}`}>
                          {item.status === 'in_progress' ? 'in-progress' : item.status || 'new'}
                        </span>
                      </td>
                      <td data-label="Actions" className="moderate-actions">
                        <button className="btn ghost" onClick={() => onUpdateContactRequest(item.id, { status: 'new' })}>New</button>
                        <button className="btn ghost" onClick={() => onUpdateContactRequest(item.id, { status: 'in_progress' })}>In Progress</button>
                        <button className="btn ghost" onClick={() => onUpdateContactRequest(item.id, { status: 'resolved' })}>Resolve</button>
                        <button
                          className="btn ghost"
                          onClick={() => {
                            const nextNote = window.prompt('Add admin note for this request', item.adminNote || '');
                            if (nextNote !== null) onUpdateContactRequest(item.id, { adminNote: nextNote });
                          }}
                        >
                          Note
                        </button>
                        <button className="btn danger" onClick={() => onDeleteContactRequest(item.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredAdminContacts.length === 0 ? <p>No enquiries/requests match these filters.</p> : null}
          </section>
          <section className="panel dashboard-panel">
            <h3>Property Moderation</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Seller</th>
                    <th>Status</th>
                    <th>Moderate</th>
                  </tr>
                </thead>
                <tbody>
                  {sellerProperties.map((p) => (
                    <tr key={p.id}>
                      <td data-label="Title">{p.title}</td>
                      <td data-label="Seller">{p.sellerId.slice(0, 8)}...</td>
                      <td data-label="Status">{p.status}</td>
                      <td data-label="Moderate" className="moderate-actions">
                        {p.status === 'pending' ? (
                          <>
                            <button className="btn ghost" onClick={() => onStatusChange(p.id, 'active')}>Approve</button>
                            <button className="btn ghost" onClick={() => onStatusChange(p.id, 'blocked')}>Reject</button>
                          </>
                        ) : null}
                        {p.status === 'blocked' ? (
                          <>
                            <button className="btn ghost" onClick={() => onStatusChange(p.id, 'active')}>Approve</button>
                            <button className="btn danger" onClick={() => onDeleteProperty(p.id)}>Delete</button>
                          </>
                        ) : null}
                        {p.status === 'active' ? (
                          <>
                            <button className="btn ghost" onClick={() => onAdminEditProperty(p)}>Edit</button>
                            <button className="btn ghost" onClick={() => onStatusChange(p.id, 'sold')}>Sold</button>
                            <button className="btn danger" onClick={() => onDeleteProperty(p.id)}>Delete</button>
                          </>
                        ) : null}
                        {p.status === 'sold' ? (
                          <>
                            <button className="btn ghost" onClick={() => onStatusChange(p.id, 'active')}>Re-activate</button>
                            <button className="btn danger" onClick={() => onDeleteProperty(p.id)}>Delete</button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
}


export default memo(DashboardPage);
