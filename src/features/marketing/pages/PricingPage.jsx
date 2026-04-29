import { useState } from 'react';
import { Link } from 'react-router-dom';

function PricingPage({ overview, pricingConfig, isAuthenticated, user, subscriptionInfo, onRequestSubscription }) {
  const totalContacts = overview?.metrics?.totalContacts || 0;
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [selectedPlan, setSelectedPlan] = useState('Professional');
  const [activeFaq, setActiveFaq] = useState(0);
  const discountFactor = billingCycle === 'yearly' ? 0.82 : 1;
  const cycleLabel = billingCycle === 'yearly' ? '/yr' : '/mo';
  const defaultPlans = [
    {
      id: 'starter',
      name: 'Starter',
      monthlyPrice: 0,
      badge: 'For Individuals',
      points: ['Public listing discovery', 'Basic search filters', 'Email inquiry support'],
      cta: 'Start Free',
    },
    {
      id: 'professional',
      name: 'Professional',
      monthlyPrice: 1499,
      badge: 'Most Popular',
      points: ['Priority listing visibility', 'Advanced recommendation insights', 'Seller analytics dashboard'],
      cta: 'Upgrade Professional',
      featured: true,
    },
    {
      id: 'enterprise',
      name: 'Enterprise',
      monthlyPrice: 4999,
      badge: 'For Teams',
      points: ['Dedicated admin workflows', 'Custom reporting and exports', 'Priority onboarding and support'],
      cta: 'Talk to Sales',
    },
  ];
  const plans = Array.isArray(pricingConfig?.plans) && pricingConfig.plans.length > 0
    ? pricingConfig.plans.map((plan, index) => ({
        id: plan.id || plan.name || `plan-${index + 1}`,
        name: plan.name || `Plan ${index + 1}`,
        monthlyPrice: Number(plan.monthlyPrice || 0),
        badge: plan.badge || 'Custom Plan',
        points: Array.isArray(plan.points) ? plan.points : [],
        cta: plan.cta || 'Contact Sales',
        featured: Boolean(plan.featured),
      }))
    : defaultPlans;
  const defaultMatrix = [
    { feature: 'Smart Recommendations', starter: 'Basic', pro: 'Advanced', enterprise: 'Advanced + Custom Rules' },
    { feature: 'Portfolio ROI Analytics', starter: 'No', pro: 'Yes', enterprise: 'Yes + Bulk Scenarios' },
    { feature: 'Listing Visibility Boost', starter: 'No', pro: 'Priority', enterprise: 'Priority + Campaign Slots' },
    { feature: 'Support', starter: 'Email', pro: 'Priority Email', enterprise: 'Dedicated Manager' },
  ];
  const matrix = Array.isArray(pricingConfig?.matrix) && pricingConfig.matrix.length > 0
    ? pricingConfig.matrix
    : defaultMatrix;
  const workflowSteps = [
    {
      step: '01',
      title: 'Select Plan',
      text: 'Choose Starter, Professional, or Enterprise based on portfolio size and team needs.',
    },
    {
      step: '02',
      title: 'Book Onboarding',
      text: 'Submit your requirement and preferred timeline through contact workflow.',
    },
    {
      step: '03',
      title: 'Enable Features',
      text: 'Activate dashboards, recommendation modules, and admin controls by role.',
    },
    {
      step: '04',
      title: 'Track Outcomes',
      text: 'Monitor listing visibility, inquiry conversion, and investor metrics from dashboard.',
    },
  ];
  const faqItems = [
    {
      question: 'Can I switch plans later?',
      answer: 'Yes. You can upgrade or downgrade based on current usage and required workflows.',
    },
    {
      question: 'Is yearly billing discounted?',
      answer: 'Yes. Yearly billing applies 18% savings compared to monthly pricing.',
    },
    {
      question: 'Which plan includes admin governance?',
      answer: 'Enterprise is best for multi-user governance, advanced moderation, and reporting.',
    },
  ];
  const effectiveSelectedPlan = plans.some((plan) => plan.name === selectedPlan)
    ? selectedPlan
    : (plans[0]?.name || 'Professional');
  const selectedPlanData = plans.find((plan) => plan.name === effectiveSelectedPlan) || plans[0];
  const selectedPrice = selectedPlanData.monthlyPrice === 0
    ? 'INR 0'
    : `INR ${Math.round(selectedPlanData.monthlyPrice * discountFactor).toLocaleString('en-IN')}${cycleLabel}`;
  const currentPlan = String(subscriptionInfo?.subscription?.plan || 'starter').toLowerCase();
  const pendingRequest = subscriptionInfo?.activeRequest?.status === 'pending' ? subscriptionInfo.activeRequest : null;

  async function handleSubscriptionRequest(plan) {
    const planKey = String(plan.id || plan.name || '').toLowerCase();
    if (!['professional', 'enterprise'].includes(planKey)) return;
    await onRequestSubscription(planKey, billingCycle);
  }
  function buildContactLink(planName) {
    const query = new URLSearchParams({
      plan: planName,
      cycle: billingCycle,
    });
    return `/contact?${query.toString()}`;
  }

  return (
    <main className="container page pricing-page">
      <section className="panel section-head pricing-hero">
        <p className="eyebrow">Pricing</p>
        <h2>Plans for individuals, agencies, and enterprise teams</h2>
        <p>
          {totalContacts} client inquiries have been submitted through the platform.
          Choose your billing cycle, select plan, and move to onboarding in minutes.
        </p>
        <div className="pricing-hero-controls">
          <div className="billing-switch">
            <button
              className={billingCycle === 'monthly' ? 'active' : ''}
              onClick={() => setBillingCycle('monthly')}
            >
              Monthly
            </button>
            <button
              className={billingCycle === 'yearly' ? 'active' : ''}
              onClick={() => setBillingCycle('yearly')}
            >
              Yearly (Save 18%)
            </button>
          </div>
          <div className="selected-plan-chip">
            <span>Selected</span>
            <strong>{selectedPlanData.name}</strong>
            <em>{selectedPrice}</em>
          </div>
        </div>
        {isAuthenticated && user?.role !== 'admin' ? (
          <p className="hint">
            Current subscription: <strong>{currentPlan}</strong>
            {pendingRequest ? ` | Pending request: ${pendingRequest.requestedPlan}` : ''}
          </p>
        ) : null}
      </section>

      <section className="pricing-metrics">
        <article className="panel">
          <span>Avg response time</span>
          <strong>Under 15 min</strong>
        </article>
        <article className="panel">
          <span>Deal pipeline visibility</span>
          <strong>Real-time dashboards</strong>
        </article>
        <article className="panel">
          <span>Investor toolset</span>
          <strong>ROI + Yield + PDF</strong>
        </article>
      </section>

      <section className="pricing-grid">
        {plans.map((plan) => (
          <article
            className={`panel pricing-card ${plan.featured ? 'featured' : ''} ${effectiveSelectedPlan === plan.name ? 'selected' : ''}`}
            key={plan.name}
          >
            <p className="plan-badge">{plan.badge}</p>
            <h3>{plan.name}</h3>
            <p className="price-tag">
              {plan.monthlyPrice === 0
                ? 'INR 0'
                : `INR ${Math.round(plan.monthlyPrice * discountFactor).toLocaleString('en-IN')}${cycleLabel}`}
            </p>
            {billingCycle === 'yearly' && plan.monthlyPrice > 0 ? (
              <p className="hint">Billed annually at INR {(Math.round(plan.monthlyPrice * discountFactor) * 12).toLocaleString('en-IN')}</p>
            ) : null}
            <ul>
              {plan.points.map((point) => <li key={point}>{point}</li>)}
            </ul>
            <div className="pricing-card-actions">
              <button className="btn ghost" onClick={() => setSelectedPlan(plan.name)}>
                {effectiveSelectedPlan === plan.name ? 'Selected' : 'Choose Plan'}
              </button>
              {isAuthenticated && (user?.role === 'buyer' || user?.role === 'seller') && String(plan.id || plan.name).toLowerCase() !== 'starter' ? (
                <button
                  className="btn primary"
                  onClick={() => handleSubscriptionRequest(plan)}
                  disabled={Boolean(pendingRequest) || currentPlan === String(plan.id || plan.name).toLowerCase()}
                >
                  {currentPlan === String(plan.id || plan.name).toLowerCase()
                    ? 'Already Active'
                    : pendingRequest
                      ? 'Request Pending'
                      : 'Request Approval'}
                </button>
              ) : (
                <Link className="btn primary" to={buildContactLink(plan.name)}>{plan.cta}</Link>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="panel pricing-workflow">
        <p className="eyebrow">Workflow</p>
        <h3>How pricing activation works</h3>
        <div className="workflow-grid">
          {workflowSteps.map((item) => (
            <article key={item.step} className="workflow-step">
              <span>{item.step}</span>
              <h4>{item.title}</h4>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel pricing-compare">
        <p className="eyebrow">Feature Comparison</p>
        <h3>Choose with clarity before upgrading</h3>
        <div className="compare-scroll">
          <table className="compare-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Starter</th>
                <th>Professional</th>
                <th>Enterprise</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.feature}>
                  <td>{row.feature}</td>
                  <td>{row.starter}</td>
                  <td>{row.pro}</td>
                  <td>{row.enterprise}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel pricing-faq">
        <p className="eyebrow">FAQ</p>
        <h3>Common plan questions</h3>
        <div className="faq-list">
          {faqItems.map((item, index) => (
            <article key={item.question} className={`faq-item ${activeFaq === index ? 'open' : ''}`}>
              <button className="faq-toggle" onClick={() => setActiveFaq(activeFaq === index ? -1 : index)}>
                <strong>{item.question}</strong>
                <span>{activeFaq === index ? '-' : '+'}</span>
              </button>
              {activeFaq === index ? <p>{item.answer}</p> : null}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}


export default PricingPage;
