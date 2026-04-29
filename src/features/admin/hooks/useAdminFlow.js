import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export function useAdminFlow({
  token,
  user,
  isAuthenticated,
  filters,
  setMessage,
  setMessageType,
  setPricingConfig,
  loadOverview,
  loadProperties,
  loadSellerProperties,
  loadNotifications,
}) {
  const [adminStats, setAdminStats] = useState(null);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminContacts, setAdminContacts] = useState([]);
  const [adminSubscriptionRequests, setAdminSubscriptionRequests] = useState([]);

  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'admin') {
      setAdminStats(null);
      setAdminUsers([]);
      setAdminContacts([]);
      setAdminSubscriptionRequests([]);
      return;
    }
    loadAdminStats();
    loadAdminUsers();
    loadAdminContacts();
    loadAdminPricing();
    loadAdminSubscriptionRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user?.id, user?.role]);

  async function loadAdminStats() {
    try {
      const res = await apiRequest('/admin/stats', { token });
      setAdminStats(res);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function loadAdminUsers() {
    try {
      const res = await apiRequest('/admin/users', { token });
      setAdminUsers(res.users);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function loadAdminContacts() {
    try {
      const res = await apiRequest('/admin/contacts', { token });
      setAdminContacts(res.contacts || []);
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function loadAdminPricing() {
    try {
      const res = await apiRequest('/admin/pricing', { token });
      setPricingConfig(res.pricing || null);
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function loadAdminSubscriptionRequests() {
    try {
      const res = await apiRequest('/admin/subscription-requests', { token });
      setAdminSubscriptionRequests(res.requests || []);
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function updatePropertyStatus(propertyId, status) {
    try {
      await apiRequest(`/admin/properties/${propertyId}/status`, { method: 'PATCH', token, body: { status } });
      await loadSellerProperties();
      await loadProperties(filters);
      await loadAdminStats();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function removeUser(userId) {
    try {
      await apiRequest(`/admin/users/${userId}`, { method: 'DELETE', token });
      await loadAdminUsers();
      await loadAdminStats();
      await loadSellerProperties();
      await loadProperties(filters);
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function sendProfessionalEmailToUser(targetUser) {
    const subject = window.prompt('Email subject');
    if (!subject) return;
    const messageBody = window.prompt('Email message (you can use multiple sentences).');
    if (!messageBody) return;
    const ctaUrl = window.prompt('Optional CTA link (https://...)', '') || '';
    const ctaLabel = ctaUrl ? (window.prompt('CTA button text', 'Open Dashboard') || 'Open Dashboard') : '';

    try {
      const res = await apiRequest('/admin/email', {
        method: 'POST',
        token,
        body: { userId: targetUser.id, to: targetUser.email, subject, message: messageBody, ctaLabel, ctaUrl },
      });
      setMessage(res.message || 'Email sent successfully.');
      setMessageType('success');
      await loadNotifications();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function updateContactRequest(contactId, updates) {
    try {
      await apiRequest(`/admin/contacts/${contactId}`, { method: 'PATCH', token, body: updates });
      await loadAdminContacts();
      await loadAdminStats();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function editPropertyAsAdmin(property) {
    const nextTitle = window.prompt('Update property title', property.title || '');
    if (nextTitle === null) return;
    const nextPriceRaw = window.prompt('Update property price (INR)', String(property.price || ''));
    if (nextPriceRaw === null) return;
    const nextPrice = Number(nextPriceRaw);
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setMessage('Please enter a valid positive price.');
      setMessageType('error');
      return;
    }
    try {
      await apiRequest(`/properties/${property.id}`, {
        method: 'PUT',
        token,
        body: { title: String(nextTitle || property.title).trim(), price: nextPrice },
      });
      setMessage('Property updated successfully.');
      setMessageType('success');
      await loadSellerProperties();
      await loadProperties(filters);
      await loadAdminStats();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function deleteContactRequest(contactId) {
    const confirmed = window.confirm('Delete this enquiry/request permanently? This action cannot be undone.');
    if (!confirmed) return;
    try {
      const res = await apiRequest(`/admin/contacts/${contactId}`, { method: 'DELETE', token });
      setMessage(res.message || 'Inquiry/request deleted successfully.');
      setMessageType('success');
      await loadAdminContacts();
      await loadAdminStats();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function updatePricingPlans(plans) {
    try {
      const res = await apiRequest('/admin/pricing', { method: 'PATCH', token, body: { plans } });
      setPricingConfig(res.pricing || null);
      setMessage('Pricing updated successfully');
      setMessageType('success');
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  async function reviewSubscriptionRequest(requestId, decision) {
    try {
      const res = await apiRequest(`/admin/subscription-requests/${requestId}`, {
        method: 'PATCH', token, body: { decision },
      });
      setMessage(res.message || 'Subscription request updated');
      setMessageType('success');
      await loadAdminSubscriptionRequests();
      await loadAdminUsers();
      await loadOverview();
      return true;
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
      return false;
    }
  }

  async function deleteSubscriptionRequest(requestId) {
    const confirmed = window.confirm('Delete this subscription request permanently?');
    if (!confirmed) return;
    try {
      const res = await apiRequest(`/admin/subscription-requests/${requestId}`, { method: 'DELETE', token });
      setMessage(res.message || 'Subscription request deleted successfully.');
      setMessageType('success');
      await loadAdminSubscriptionRequests();
      await loadAdminStats();
      await loadOverview();
    } catch (err) {
      setMessage(err.message);
      setMessageType('error');
    }
  }

  return {
    adminStats,
    adminUsers,
    adminContacts,
    adminSubscriptionRequests,
    loadAdminStats,
    loadAdminUsers,
    loadAdminContacts,
    loadAdminPricing,
    loadAdminSubscriptionRequests,
    updatePropertyStatus,
    removeUser,
    sendProfessionalEmailToUser,
    updateContactRequest,
    editPropertyAsAdmin,
    deleteContactRequest,
    updatePricingPlans,
    reviewSubscriptionRequest,
    deleteSubscriptionRequest,
  };
}
