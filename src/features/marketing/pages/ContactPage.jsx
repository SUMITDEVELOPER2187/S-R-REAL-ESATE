import { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { validateContactForm } from '@/lib/validation';

function ContactPage({ contactResult, onContactSubmit }) {
  const location = useLocation();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    purpose: 'Site Visit',
    message: '',
  });
  const [errors, setErrors] = useState({});
  const selectedPlan = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const plan = params.get('plan');
    if (!plan) return null;
    const cycle = params.get('cycle');
    return {
      name: plan,
      cycle: cycle === 'yearly' ? 'yearly' : 'monthly',
    };
  }, [location.search]);
  const defaultPlanMessage = selectedPlan
    ? `I want to activate the ${selectedPlan.name} plan on ${selectedPlan.cycle} billing. Please contact me with onboarding details.`
    : '';
  const supportChannels = [
    { title: 'Sales Desk', value: '+91 98765 43210', note: 'Mon-Sat, 9:00 AM - 7:00 PM' },
    { title: 'Support Email', value: 'support@sdrealestate.com', note: 'Replies typically within 2 business hours' },
    { title: 'Head Office', value: 'Mumbai, Maharashtra, India', note: 'In-person meetings by appointment' },
  ];
  const serviceTracks = [
    { title: 'Buy Property', subtitle: 'Shortlist verified options with advisor support' },
    { title: 'List Property', subtitle: 'Publish and optimize visibility for buyers' },
    { title: 'Investor Consultation', subtitle: 'ROI, yield, and portfolio strategy sessions' },
    { title: 'Partnership Inquiry', subtitle: 'Agency, enterprise, and channel collaborations' },
  ];

  async function submit(event) {
    event.preventDefault();
    const formErrors = validateContactForm(form);
    setErrors(formErrors);
    if (Object.keys(formErrors).length > 0) return;
    const payload = {
      ...form,
      selectedPlan: selectedPlan?.name || '',
      billingCycle: selectedPlan?.cycle || '',
    };
    const ok = await onContactSubmit(payload);
    if (!ok) return;
    setForm({ name: '', email: '', phone: '', purpose: 'Site Visit', message: '' });
    setErrors({});
  }

  function updateField(field, value) {
    setForm({ ...form, [field]: value });
  }

  return (
    <main className="container page contact-page">
      <section className="panel section-head contact-hero">
        <p className="eyebrow">Contact</p>
        <h2>Talk to our team for listings, recommendations, and platform demos.</h2>
        <p>
          Connect with S&amp;D Real Estate specialists for site visits, property listing support,
          investor analytics walkthroughs, and partnership opportunities.
        </p>
      </section>

      <section className="contact-channel-grid">
        {supportChannels.map((item) => (
          <article className="panel contact-channel-card" key={item.title}>
            <p className="eyebrow">{item.title}</p>
            <h3>{item.value}</h3>
            <p>{item.note}</p>
          </article>
        ))}
      </section>

      <section className="contact-track-grid">
        {serviceTracks.map((track) => (
          <article className="panel track-card" key={track.title}>
            <h4>{track.title}</h4>
            <p>{track.subtitle}</p>
          </article>
        ))}
      </section>

      <section className="contact-grid">
        <article className="panel contact-form-card">
          <h3>Submit Inquiry</h3>
          <p>Share your requirement and our advisor team will connect with you quickly.</p>
          {selectedPlan ? (
            <p className="plan-prefill">
              Selected from pricing: <strong>{selectedPlan.name}</strong> ({selectedPlan.cycle})
            </p>
          ) : null}
          <form className="contact-form" onSubmit={submit}>
            <input value={form.name} onChange={(e) => updateField('name', e.target.value)} placeholder="Name" required />
            <input type="email" value={form.email} onChange={(e) => updateField('email', e.target.value)} placeholder="Email" required />
            <input value={form.phone} onChange={(e) => updateField('phone', e.target.value)} placeholder="Phone" />
            <select value={selectedPlan ? 'Pricing Plan' : form.purpose} onChange={(e) => updateField('purpose', e.target.value)}>
              <option>Site Visit</option>
              <option>Buy Property</option>
              <option>List Property</option>
              <option>Pricing Plan</option>
              <option>Business Partnership</option>
            </select>
            <textarea rows={5} value={form.message || defaultPlanMessage} onChange={(e) => updateField('message', e.target.value)} placeholder="How can we help you?" required />
            <button className="btn primary" type="submit">Send Inquiry</button>
            {Object.keys(errors).length > 0 ? (
              <p className="field-error">{Object.values(errors)[0]}</p>
            ) : null}
          </form>
          {contactResult ? (
            <p className={contactResult.ok ? 'status-ok' : 'status-bad'}>{contactResult.message}</p>
          ) : null}
        </article>
        <article className="panel contact-info-card">
          <h3>Business Details</h3>
          <ul className="contact-detail-list">
            <li><strong>Email:</strong> support@sdrealestate.com</li>
            <li><strong>Phone:</strong> +91 98765 43210</li>
            <li><strong>Hours:</strong> Mon-Sat, 9:00 AM - 7:00 PM</li>
            <li><strong>Address:</strong> Mumbai, Maharashtra, India</li>
          </ul>
          <div className="contact-sla">
            <article>
              <span>First Response</span>
              <strong>&lt; 2 Hours</strong>
            </article>
            <article>
              <span>Property Consultation</span>
              <strong>Same Day Slots</strong>
            </article>
          </div>
          <Link className="btn ghost" to="/pricing">View Plans</Link>
        </article>
      </section>
    </main>
  );
}


export default ContactPage;
