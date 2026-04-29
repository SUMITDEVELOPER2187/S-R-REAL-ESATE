export function derivePricingDraft(config) {
  const plans = Array.isArray(config?.plans) ? config.plans : [];
  return plans.map((plan) => ({
    id: plan.id || plan.name,
    name: plan.name,
    monthlyPrice: Number(plan.monthlyPrice || 0),
    badge: plan.badge || '',
    cta: plan.cta || 'Contact Sales',
    featured: Boolean(plan.featured),
    points: Array.isArray(plan.points) ? plan.points : [],
  }));
}
