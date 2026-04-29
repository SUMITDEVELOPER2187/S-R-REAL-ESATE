import { Link } from 'react-router-dom';

export default function ProjectReport() {
  const modules = [
    {
      title: 'Identity & Access',
      details: 'JWT authentication with buyer/seller/admin role isolation and protected workflows.',
    },
    {
      title: 'Listing Operations',
      details: 'Seller publishing tools, listing lifecycle actions, and structured property metadata.',
    },
    {
      title: 'Discovery Engine',
      details: 'Search, filters, sorting, favorites, compare mode, and recommendation responses.',
    },
    {
      title: 'Decision Intelligence',
      details: 'Portfolio simulation, ROI/yield/payback metrics, snapshots, and investor PDF export.',
    },
    {
      title: 'Admin Governance',
      details: 'Marketplace moderation, user controls, and system-level analytics visibility.',
    },
    {
      title: 'Experience Layer',
      details: 'Responsive multi-page UI with dynamic sections and role-aware dashboard states.',
    },
  ];
  const phases = [
    { label: 'Phase 1', title: 'Foundation', detail: 'Project scaffolding, routing, API setup, and data persistence.' },
    { label: 'Phase 2', title: 'Core Workflows', detail: 'Auth, listing CRUD, search filters, and role dashboards.' },
    { label: 'Phase 3', title: 'Intelligence', detail: 'Recommendations, compare feature, and portfolio analytics.' },
    { label: 'Phase 4', title: 'Presentation', detail: 'Professional UI redesign, responsiveness, and dynamic sections.' },
  ];
  const outcomes = [
    'End-to-end user journey from discovery to inquiry is fully implemented.',
    'Role-specific dashboards are operational for buyer, seller, and admin.',
    'Investor-focused differentiators are integrated into property detail workflow.',
    'Public pages now follow a commercial-product style design language.',
  ];

  return (
    <main className="container page report">
      <section className="panel section-head report-hero">
        <p className="eyebrow">Report</p>
        <h2>Project Implementation Summary and Delivery Report</h2>
        <p>
          S&amp;D Real Estate has been delivered as a full-stack smart property listing and recommendation platform,
          combining marketplace operations with investor-grade decision tooling.
        </p>
      </section>

      <section className="report-kpi-grid">
        <article className="panel report-kpi">
          <span>Project Type</span>
          <strong>Full Stack Web Platform</strong>
        </article>
        <article className="panel report-kpi">
          <span>Architecture</span>
          <strong>React + Node API</strong>
        </article>
        <article className="panel report-kpi">
          <span>Core Roles</span>
          <strong>Buyer | Seller | Admin</strong>
        </article>
        <article className="panel report-kpi">
          <span>Delivery Status</span>
          <strong>Production-Style Prototype</strong>
        </article>
      </section>

      <section className="report-modules-grid">
        {modules.map((module) => (
          <article className="panel module-card" key={module.title}>
            <p className="eyebrow">Module</p>
            <h3>{module.title}</h3>
            <p>{module.details}</p>
          </article>
        ))}
      </section>

      <section className="report-flow-grid">
        <article className="panel">
          <p className="eyebrow">Execution Timeline</p>
          <h3>Structured implementation phases</h3>
          <div className="report-phase-list">
            {phases.map((phase) => (
              <article key={phase.label} className="report-phase-item">
                <span>{phase.label}</span>
                <div>
                  <h4>{phase.title}</h4>
                  <p>{phase.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </article>
        <article className="panel">
          <p className="eyebrow">Delivery Outcomes</p>
          <h3>What has been achieved</h3>
          <ul className="report-outcomes">
            {outcomes.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <Link className="btn primary" to="/listings">View Live Listings</Link>
        </article>
      </section>
    </main>
  );
}
