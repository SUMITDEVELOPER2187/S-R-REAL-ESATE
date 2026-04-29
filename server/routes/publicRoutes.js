export function registerPublicRoutes(app, deps) {
  const {
    readStore,
    writeStore,
    getDefaultPricingConfig,
    uuidv4,
    notifyAdmins,
  } = deps;

  app.get('/api/health', (_req, res) => {
    return res.json({ ok: true, service: 'S&D Real Estate API', timestamp: new Date().toISOString() });
  });

  app.get('/api/public/overview', (_req, res) => {
    const store = readStore();
    const activeProperties = store.properties.filter((p) => p.status === 'active');

    const cityDistributionMap = new Map();
    const stateDistributionMap = new Map();
    const districtDistributionMap = new Map();

    for (const property of activeProperties) {
      const cityKey = property.city || 'Unknown';
      const stateKey = property.state || 'Unknown';
      const districtKey = property.district || property.city || 'Unknown';
      const cityEntry = cityDistributionMap.get(cityKey) || { city: cityKey, count: 0, totalPrice: 0 };
      cityEntry.count += 1;
      cityEntry.totalPrice += Number(property.price || 0);
      cityDistributionMap.set(cityKey, cityEntry);

      const stateEntry = stateDistributionMap.get(stateKey) || { state: stateKey, count: 0, totalPrice: 0 };
      stateEntry.count += 1;
      stateEntry.totalPrice += Number(property.price || 0);
      stateDistributionMap.set(stateKey, stateEntry);

      const districtEntry = districtDistributionMap.get(districtKey) || {
        district: districtKey,
        state: stateKey,
        count: 0,
        totalPrice: 0,
        minPrice: Number.POSITIVE_INFINITY,
      };
      districtEntry.count += 1;
      districtEntry.totalPrice += Number(property.price || 0);
      districtEntry.minPrice = Math.min(districtEntry.minPrice, Number(property.price || 0));
      districtDistributionMap.set(districtKey, districtEntry);
    }

    const cityDistribution = [...cityDistributionMap.values()]
      .map((item) => ({ city: item.city, count: item.count, avgPrice: Math.round(item.totalPrice / Math.max(1, item.count)) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const stateDistribution = [...stateDistributionMap.values()]
      .map((item) => ({ state: item.state, count: item.count, avgPrice: Math.round(item.totalPrice / Math.max(1, item.count)) }))
      .sort((a, b) => a.state.localeCompare(b.state));

    const districtDistribution = [...districtDistributionMap.values()]
      .map((item) => ({
        district: item.district,
        state: item.state,
        count: item.count,
        avgPrice: Math.round(item.totalPrice / Math.max(1, item.count)),
        minPrice: Number.isFinite(item.minPrice) ? Math.round(item.minPrice) : 0,
      }))
      .sort((a, b) => a.district.localeCompare(b.district));

    const totalViews = activeProperties.reduce((sum, property) => sum + Number(property.views || 0), 0);

    return res.json({
      metrics: {
        activeListings: activeProperties.length,
        totalUsers: store.users.length,
        totalFavorites: store.favorites.length,
        totalViews,
        totalContacts: store.contacts.length,
      },
      cityDistribution,
      stateDistribution,
      districtDistribution,
    });
  });

  app.get('/api/public/pricing', (_req, res) => {
    const store = readStore();
    return res.json({ pricing: store.pricing || getDefaultPricingConfig() });
  });

  app.post('/api/contact', (req, res) => {
    const { name, email, phone, purpose, message, selectedPlan, billingCycle } = req.body || {};
    if (!name || !email || !message) {
      return res.status(400).json({ message: 'name, email, and message are required' });
    }
    const store = readStore();
    const normalizedCycle = billingCycle === 'yearly' ? 'yearly' : billingCycle === 'monthly' ? 'monthly' : '';
    const entry = {
      id: uuidv4(),
      name,
      email,
      phone: phone || '',
      purpose: purpose || 'General Inquiry',
      type: 'enquiry',
      status: 'new',
      priority: 'normal',
      source: 'contact_form',
      adminNote: '',
      assignedTo: null,
      selectedPlan: selectedPlan ? String(selectedPlan).slice(0, 80) : '',
      billingCycle: normalizedCycle,
      message,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      resolvedAt: null,
    };
    store.contacts.push(entry);
    notifyAdmins(store, {
      type: 'enquiry',
      title: 'New enquiry received',
      message: `${entry.name} submitted "${entry.purpose}" enquiry.`,
      meta: { contactId: entry.id, purpose: entry.purpose },
    });
    writeStore(store);
    return res.status(201).json({ message: 'Inquiry submitted successfully', contact: entry });
  });
}
