export function getDefaultPricingConfig() {
  return {
    updatedAt: new Date().toISOString(),
    updatedBy: null,
    plans: [
      {
        id: 'starter',
        name: 'Starter',
        monthlyPrice: 0,
        badge: 'For Individuals',
        points: ['Public listing discovery', 'Basic search filters', 'Email inquiry support'],
        cta: 'Start Free',
        featured: false,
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
        featured: false,
      },
    ],
    matrix: [
      { feature: 'Smart Recommendations', starter: 'Basic', pro: 'Advanced', enterprise: 'Advanced + Custom Rules' },
      { feature: 'Portfolio ROI Analytics', starter: 'No', pro: 'Yes', enterprise: 'Yes + Bulk Scenarios' },
      { feature: 'Listing Visibility Boost', starter: 'No', pro: 'Priority', enterprise: 'Priority + Campaign Slots' },
      { feature: 'Support', starter: 'Email', pro: 'Priority Email', enterprise: 'Dedicated Manager' },
    ],
  };
}
