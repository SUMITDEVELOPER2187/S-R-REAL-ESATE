import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Link, NavLink } from 'react-router-dom';
import './App.css';
import { apiRequest } from '@/lib/api';
import RealEstateChatbot from '@/components/chat/RealEstateChatbot';
import AppRoutes from './routes/AppRoutes';
import { useAuthFlow } from '@/features/auth/hooks/useAuthFlow';
import { usePropertyFlow } from '@/features/properties/hooks/usePropertyFlow';
import { useAdminFlow } from '@/features/admin/hooks/useAdminFlow';

function App() {
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('info');

  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello. I am your S&D Property Advisor. Tell me budget, city/state, and preferences like rent/sale, BHK, and property type.',
      recommendations: [],
      createdAt: new Date().toISOString(),
    },
  ]);

  const auth = useAuthFlow({ setMessage, setMessageType });

  const property = usePropertyFlow({
    token: auth.token,
    user: auth.user,
    isAuthenticated: auth.isAuthenticated,
    setMessage,
    setMessageType,
  });

  const loadNotifications = useCallback(async () => {
    if (!auth.token) return;
    try {
      const res = await apiRequest('/notifications', { token: auth.token });
      setNotifications(res.notifications || []);
      setUnreadNotifications(Number(res.unreadCount || 0));
    } catch {
      setNotifications([]);
      setUnreadNotifications(0);
    }
  }, [auth.token]);

  const admin = useAdminFlow({
    token: auth.token,
    user: auth.user,
    isAuthenticated: auth.isAuthenticated,
    filters: property.filters,
    setMessage,
    setMessageType,
    setPricingConfig: property.setPricingConfig,
    loadOverview: property.loadOverview,
    loadProperties: property.loadProperties,
    loadSellerProperties: property.loadSellerProperties,
    loadNotifications,
  });

  useEffect(() => {
    if (!auth.isAuthenticated) {
      setNotifications([]);
      setUnreadNotifications(0);
      setShowNotifications(false);
      return;
    }
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.isAuthenticated, auth.user?.id]);

  const markNotificationRead = useCallback(async (notificationId) => {
    try {
      await apiRequest(`/notifications/${notificationId}/read`, { method: 'PATCH', token: auth.token });
      await loadNotifications();
    } catch (err) {
      setMessage(err.message || 'Unable to mark notification as read.');
      setMessageType('error');
    }
  }, [auth.token, loadNotifications]);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH', token: auth.token });
      await loadNotifications();
    } catch (err) {
      setMessage(err.message || 'Unable to mark all notifications as read.');
      setMessageType('error');
    }
  }, [auth.token, loadNotifications]);

  const logout = useCallback(() => {
    auth.logout();
    setNotifications([]);
    setUnreadNotifications(0);
    setShowNotifications(false);
  }, [auth]);

  const appendChatMessage = useCallback((nextMessage) => {
    setChatMessages((prev) => [...prev, nextMessage]);
  }, []);

  const submitChatMessage = useCallback(async () => {
    const prompt = String(chatInput || '').trim();
    if (!prompt || chatLoading) return;
    const userMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: prompt,
      recommendations: [],
      createdAt: new Date().toISOString(),
    };
    appendChatMessage(userMessage);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await apiRequest('/chat/recommendations', {
        method: 'POST',
        body: {
          message: prompt,
          userId: auth.user?.id || null,
          filters: {
            state: property.filters.state,
            district: property.filters.district,
            listingType: property.filters.listingType,
            propertyType: property.filters.propertyType,
            minPrice: property.filters.minPrice,
            maxPrice: property.filters.maxPrice,
            bedrooms: property.filters.bedrooms,
          },
        },
      });
      appendChatMessage({
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: [res.reply, res.warning].filter(Boolean).join(' '),
        recommendations: Array.isArray(res.recommendations) ? res.recommendations : [],
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      appendChatMessage({
        id: `assistant-error-${Date.now()}`,
        role: 'assistant',
        text: err.message || 'Unable to fetch recommendations right now.',
        recommendations: [],
        createdAt: new Date().toISOString(),
      });
    } finally {
      setChatLoading(false);
    }
  }, [appendChatMessage, auth.user?.id, chatInput, chatLoading, property.filters]);

  const recentViewedProperties = useMemo(
    () => property.properties.filter((entry) => property.recentViewedIds.includes(entry.id)),
    [property.properties, property.recentViewedIds],
  );

  const routeProps = useMemo(() => ({
    token: auth.token,
    user: auth.user,
    isAuthenticated: auth.isAuthenticated,
    authMode: auth.authMode,
    setAuthMode: auth.setAuthMode,
    authForm: auth.authForm,
    setAuthForm: auth.setAuthForm,
    authLoading: auth.authLoading,
    message,
    messageType,
    onAuthSubmit: auth.handleAuthSubmit,
    filters: property.filters,
    setFilters: property.setFilters,
    onSearch: property.handleSearch,
    properties: property.properties,
    summaryStats: property.summaryStats,
    isLoading: property.isLoading,
    favorites: property.favorites,
    recommendations: property.recommendations,
    sellerProperties: property.sellerProperties,
    adminStats: admin.adminStats,
    adminUsers: admin.adminUsers,
    adminContacts: admin.adminContacts,
    adminSubscriptionRequests: admin.adminSubscriptionRequests,
    pricingConfig: property.pricingConfig,
    overview: property.overview,
    subscriptionInfo: property.subscriptionInfo,
    mySubscriptionRequests: property.mySubscriptionRequests,
    recentViewed: recentViewedProperties,
    contactResult: property.contactResult,
    onContactSubmit: property.handleContactSubmit,
    onFavoriteAdd: property.addFavorite,
    onFavoriteRemove: property.removeFavorite,
    onView: property.handlePropertyView,
    onCreateProperty: property.createProperty,
    onDeleteProperty: property.deleteProperty,
    onStatusChange: admin.updatePropertyStatus,
    onAdminEditProperty: admin.editPropertyAsAdmin,
    onRemoveUser: admin.removeUser,
    onSendUserEmail: admin.sendProfessionalEmailToUser,
    onUpdateContactRequest: admin.updateContactRequest,
    onDeleteContactRequest: admin.deleteContactRequest,
    onUpdatePricingPlans: admin.updatePricingPlans,
    onRequestSubscription: property.requestSubscription,
    onReviewSubscriptionRequest: admin.reviewSubscriptionRequest,
    onDeleteSubscriptionRequest: admin.deleteSubscriptionRequest,
    portfolioWatchlist: property.portfolioWatchlist,
    watchlistProperties: property.watchlistProperties,
    watchlistAggregate: property.watchlistAggregate,
    portfolioSnapshots: property.portfolioSnapshots,
    onTogglePortfolioWatch: property.togglePortfolioWatch,
    onSavePortfolioScenario: property.savePortfolioScenario,
    onDeletePortfolioScenario: property.deletePortfolioScenario,
  }), [
    admin.adminContacts,
    admin.adminStats,
    admin.adminSubscriptionRequests,
    admin.adminUsers,
    admin.deleteContactRequest,
    admin.deleteSubscriptionRequest,
    admin.editPropertyAsAdmin,
    admin.removeUser,
    admin.reviewSubscriptionRequest,
    admin.sendProfessionalEmailToUser,
    admin.updateContactRequest,
    admin.updatePricingPlans,
    admin.updatePropertyStatus,
    auth.authForm,
    auth.authLoading,
    auth.authMode,
    auth.handleAuthSubmit,
    auth.isAuthenticated,
    auth.setAuthForm,
    auth.setAuthMode,
    auth.token,
    auth.user,
    message,
    messageType,
    property.addFavorite,
    property.contactResult,
    property.createProperty,
    property.deletePortfolioScenario,
    property.deleteProperty,
    property.favorites,
    property.filters,
    property.handleContactSubmit,
    property.handlePropertyView,
    property.handleSearch,
    property.isLoading,
    property.mySubscriptionRequests,
    property.overview,
    property.portfolioSnapshots,
    property.portfolioWatchlist,
    property.pricingConfig,
    property.properties,
    property.recommendations,
    property.removeFavorite,
    property.requestSubscription,
    recentViewedProperties,
    property.savePortfolioScenario,
    property.sellerProperties,
    property.setFilters,
    property.subscriptionInfo,
    property.summaryStats,
    property.togglePortfolioWatch,
    property.watchlistAggregate,
    property.watchlistProperties,
  ]);

  return (
    <BrowserRouter>
      <div className="app-shell">
        <header className="topbar">
          <div className="container topbar-inner">
            <div className="brand-block">
              <Link className="brand-link" to="/">
                <h1>S&D Real Estate</h1>
                <p>Smart Property Listing and Recommendation Platform</p>
              </Link>
            </div>
            <nav className="main-nav">
              <NavLink to="/">Home</NavLink>
              <NavLink to="/listings">Listings</NavLink>
              <NavLink to="/about">About</NavLink>
              <NavLink to="/pricing">Pricing</NavLink>
              <NavLink to="/contact">Contact</NavLink>
              {!auth.isAuthenticated ? <NavLink to="/auth">Login</NavLink> : null}
              <NavLink to="/dashboard">Dashboard</NavLink>
            </nav>
            <div className="topbar-right">
              {auth.isAuthenticated ? (
                <>
                  <div className="notification-wrap">
                    <button
                      className={`notification-bell ${showNotifications ? 'active' : ''}`}
                      onClick={() => {
                        const next = !showNotifications;
                        setShowNotifications(next);
                        if (next) loadNotifications();
                      }}
                      aria-label="Notifications"
                    >
                      🔔
                      {unreadNotifications > 0 ? (
                        <span className="notification-count">{unreadNotifications > 9 ? '9+' : unreadNotifications}</span>
                      ) : null}
                    </button>
                    {showNotifications ? (
                      <div className="notification-dropdown">
                        <div className="notification-head">
                          <strong>Notifications</strong>
                          <button className="btn ghost" onClick={markAllNotificationsRead}>Mark all read</button>
                        </div>
                        <div className="notification-list">
                          {notifications.length === 0 ? (
                            <p className="hint">No notifications yet.</p>
                          ) : notifications.map((item) => (
                            <article
                              key={item.id}
                              className={`notification-item ${item.isRead ? 'read' : 'unread'}`}
                              onClick={() => markNotificationRead(item.id)}
                            >
                              <h4>{item.title}</h4>
                              <p>{item.message}</p>
                              <span>{new Date(item.createdAt).toLocaleString('en-IN')}</span>
                            </article>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                  <span className="user-chip">
                    Logged in: <strong>{auth.user?.name || 'User'}</strong>
                  </span>
                  <button className="nav-logout" onClick={logout}>Logout</button>
                </>
              ) : (
                <span className="api-pill">Sign in to unlock recommendations</span>
              )}
            </div>
          </div>
        </header>
        {message ? <p className={`message ${messageType === 'error' ? 'status-bad' : messageType === 'success' ? 'status-ok' : ''}`}>{message}</p> : null}
        <AppRoutes {...routeProps} />
        <RealEstateChatbot
          open={chatOpen}
          onToggle={() => setChatOpen((prev) => !prev)}
          messages={chatMessages}
          input={chatInput}
          onInputChange={setChatInput}
          onSend={submitChatMessage}
          loading={chatLoading}
        />
        <footer className="site-footer">
          <div className="container footer-grid">
            <article className="footer-brand">
              <h3>S&amp;D Real Estate</h3>
              <p>Professional smart property marketplace for buyers, sellers, and admins.</p>
              <div className="footer-badges">
                <span>{property.overview?.metrics?.activeListings || 0}+ listings</span>
                <span>{property.overview?.metrics?.totalUsers || 0}+ users</span>
                <span>Secure role-based access</span>
              </div>
            </article>
            <article>
              <h4>Company</h4>
              <div className="footer-links">
                <Link to="/">Home</Link>
                <Link to="/about">About</Link>
                <Link to="/pricing">Pricing</Link>
                <Link to="/contact">Contact</Link>
              </div>
            </article>
            <article>
              <h4>Explore</h4>
              <div className="footer-links">
                <Link to="/listings">All Listings</Link>
                <Link to="/dashboard">Dashboard</Link>
                <Link to="/report">Project Report</Link>
                <Link to="/auth">{auth.isAuthenticated ? 'Account' : 'Login / Register'}</Link>
              </div>
            </article>
            <article>
              <h4>Contact</h4>
              <div className="footer-contact">
                <span>support@sdrealestate.com</span>
                <span>+91 98765 43210</span>
                <span>Mumbai, Maharashtra, India</span>
              </div>
              <Link className="btn ghost footer-cta" to="/contact">Book Consultation</Link>
            </article>
          </div>
          <div className="container footer-bottom">
            <p>© {new Date().getFullYear()} S&amp;D Real Estate</p>
            <span>Built for intelligent property discovery and decision-making.</span>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
