import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '@/lib/api';
import {
  buildDynamicOffer,
  getSmartMatchInsights,
  hashValue,
  onImageError,
  resolvePropertyGallery,
} from '@/lib/property';
import {
  DIY_DECOR_THEMES,
  FURNITURE_CATALOG,
  ROOM_LAYOUT_PRESETS,
  buildRoomSetupModel,
  createDefaultRoomConfig,
  createPresetLayout,
} from '@/lib/roomSetup';

function PropertyDetailPage({
  token,
  user,
  isAuthenticated,
  overview,
  portfolioWatchlist,
  portfolioSnapshots,
  favorites,
  onFavoriteAdd,
  onFavoriteRemove,
  onView,
  onTogglePortfolioWatch,
  onSavePortfolioScenario,
  onDeletePortfolioScenario,
}) {
  const { propertyId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [property, setProperty] = useState(null);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [detailNowTs, setDetailNowTs] = useState(() => Date.now());
  const [scenario, setScenario] = useState({ commute: 35, remoteDays: 2, schoolPriority: 50, riskMode: 50 });
  const [timingModel, setTimingModel] = useState({
    urgency: 50,
    negotiationSkill: 55,
    financingReady: 70,
  });
  const [lifeFlow, setLifeFlow] = useState({
    familySize: 3,
    officeDays: 4,
    hostingNeed: 55,
    petPriority: 35,
    budgetComfort: 60,
  });
  const [portfolio, setPortfolio] = useState({
    downPaymentPct: 20,
    interestRate: 8.5,
    tenureYears: 20,
    vacancyPct: 6,
    maintenancePct: 1.2,
    appreciationPct: 5,
    monthlyRent: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [snapshotName, setSnapshotName] = useState('');
  const [showRecommendationModal, setShowRecommendationModal] = useState(false);
  const [roomSetupState, setRoomSetupState] = useState({ activeRoomId: '', configs: {} });
  const [floorPlanMode, setFloorPlanMode] = useState('2d');
  const [selectedRoomPreset, setSelectedRoomPreset] = useState('');
  const [decorThemeId, setDecorThemeId] = useState('warm');
  const [conciergeSlot, setConciergeSlot] = useState('Weekend Site Visit');
  const [conciergeContactMode, setConciergeContactMode] = useState('Call');
  const [conciergeAck, setConciergeAck] = useState('');
  const [conciergeSubmitting, setConciergeSubmitting] = useState(false);
  const favoriteIds = new Set(favorites.map((fav) => fav.propertyId));
  const isInPortfolioWatch = portfolioWatchlist.includes(propertyId);
  const propertySnapshots = portfolioSnapshots[propertyId] || [];
  const galleryImages = useMemo(() => resolvePropertyGallery(property), [property]);
  const roomSetupModel = useMemo(() => buildRoomSetupModel(property), [property]);
  const activeRoom = roomSetupModel.find((room) => room.id === roomSetupState.activeRoomId) || roomSetupModel[0] || null;
  const activeRoomConfig = activeRoom
    ? roomSetupState.configs[activeRoom.id] || createDefaultRoomConfig(activeRoom)
    : null;
  const activeRoomLayout = activeRoomConfig?.layout || [];
  const availableFurniture = activeRoom ? (FURNITURE_CATALOG[activeRoom.type] || ['Accent Unit']) : [];
  const activeRoomPresets = useMemo(
    () => (activeRoom ? (ROOM_LAYOUT_PRESETS[activeRoom.type] || ['Balanced']) : []),
    [activeRoom],
  );
  const decorTheme = DIY_DECOR_THEMES.find((item) => item.id === decorThemeId) || DIY_DECOR_THEMES[0];
  const detailImage = galleryImages[activeGalleryIndex] || galleryImages[0];
  const canNavigateGallery = galleryImages.length > 1;
  const mapQuery = encodeURIComponent(`${property?.address || ''} ${property?.locality || ''} ${property?.city || ''}`);
  const marketCityAvg = useMemo(() => {
    const match = overview?.cityDistribution?.find((entry) => entry.city === property?.city);
    return match?.avgPrice || property?.price || 1;
  }, [overview, property]);
  const recommendationBreakdown = useMemo(
    () => getSmartMatchInsights(property, overview),
    [property, overview],
  );
  const marketDifferentiators = useMemo(() => {
    if (!property) return null;
    const area = Math.max(1, Number(property.areaSqft || 1));
    const price = Number(property.price || 0);
    const pricePerSqft = Math.round(price / area);
    const cityAvgPerSqft = Math.round(Number(marketCityAvg || price) / area);
    const variancePct = cityAvgPerSqft > 0
      ? Number((((pricePerSqft - cityAvgPerSqft) / cityAvgPerSqft) * 100).toFixed(1))
      : 0;
    const valuationBand = variancePct <= -8
      ? 'Below Market'
      : variancePct >= 9
        ? 'Premium Priced'
        : 'Fairly Priced';

    const savingsEstimate = property.listingType === 'rent'
      ? {
          label: 'Typical rental brokerage saved',
          low: Math.round(price * 1),
          high: Math.round(price * 2),
        }
      : {
          label: 'Typical purchase brokerage saved',
          low: Math.round(price * 0.01),
          high: Math.round(price * 0.02),
        };

    const monthLabels = [];
    const trendValues = [];
    const today = new Date();
    const seedBase = Math.abs(hashValue(`${property.id}|${property.city}|${property.state}|trend`));
    const activityBias = Math.min(14, Math.max(2, Math.round(Number(property.views || 0) / 12)));
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      monthLabels.push(d.toLocaleString('en-IN', { month: 'short' }));
      const drift = ((seedBase + i * 31) % 11) - 5;
      const value = Math.max(2000, cityAvgPerSqft + (drift * activityBias));
      trendValues.push(value);
    }
    const trendMin = Math.min(...trendValues);
    const trendMax = Math.max(...trendValues);

    return {
      pricePerSqft,
      cityAvgPerSqft,
      variancePct,
      valuationBand,
      savingsEstimate,
      trend: {
        labels: monthLabels,
        values: trendValues,
        min: trendMin,
        max: trendMax,
      },
    };
  }, [property, marketCityAvg]);
  const exclusiveOffer = useMemo(() => buildDynamicOffer(property, detailNowTs), [property, detailNowTs]);
  const strategy = useMemo(() => {
    if (!property) return null;
    const commutePenalty = Math.max(0, (scenario.commute - 25) * 1.4);
    const remoteBoost = scenario.remoteDays * 4;
    const schoolBoost = scenario.schoolPriority * 0.22;
    const riskPenalty = scenario.riskMode * 0.28;
    const priceDeltaPct = ((property.price - marketCityAvg) / Math.max(marketCityAvg, 1)) * 100;
    const fairPriceScore = Math.max(0, 100 - Math.abs(priceDeltaPct) * 2.1);
    const liveability = Math.max(10, Math.min(98, Math.round(68 - commutePenalty + remoteBoost + schoolBoost * 0.2)));
    const riskIndex = Math.max(8, Math.min(95, Math.round(28 + riskPenalty + Math.max(0, priceDeltaPct) * 0.7)));
    const offerFloor = Math.round(property.price * (0.9 - (riskIndex / 1000)));
    const offerCeil = Math.round(property.price * (0.98 - (Math.max(0, priceDeltaPct) / 1000)));
    return {
      fairPriceScore,
      liveability,
      riskIndex,
      priceDeltaPct,
      offerFloor,
      offerCeil: Math.max(offerFloor + 1, offerCeil),
    };
  }, [property, scenario, marketCityAvg]);
  const lifeFlowInsights = useMemo(() => {
    if (!property) return null;
    const area = Number(property.areaSqft || 0);
    const beds = Number(property.bedrooms || 1);
    const price = Number(property.price || 0);
    const family = Number(lifeFlow.familySize || 1);
    const officeDays = Number(lifeFlow.officeDays || 0);
    const hostingNeed = Number(lifeFlow.hostingNeed || 0);
    const petPriority = Number(lifeFlow.petPriority || 0);
    const budgetComfort = Number(lifeFlow.budgetComfort || 0);

    const areaNeed = 280 + family * 170 + officeDays * 15 + hostingNeed * 1.2;
    const spaceFit = Math.max(0, Math.min(100, Math.round((area / Math.max(areaNeed, 1)) * 100)));
    const roomFit = Math.max(0, Math.min(100, Math.round((beds / Math.max(1, Math.ceil(family / 2))) * 92)));
    const amenityNames = (property.amenities || []).join(' ').toLowerCase();
    const petSignals = ['garden', 'park', 'clubhouse', 'open', 'pet'].some((tag) => amenityNames.includes(tag));
    const petFit = petSignals ? Math.min(100, 54 + petPriority * 0.45) : Math.max(15, 36 + petPriority * 0.2);
    const budgetPressure = price > 0 ? Math.max(0, Math.min(100, (price / Math.max(1, marketCityAvg)) * 100)) : 100;
    const budgetFit = Math.max(0, Math.min(100, Math.round(110 - budgetPressure + budgetComfort * 0.25)));
    const commuteFit = Math.max(0, Math.min(100, Math.round(86 - scenario.commute * 0.7 + officeDays * 1.9)));
    const hostingFit = Math.max(0, Math.min(100, Math.round((area / 28) + hostingNeed * 0.25)));
    const overall = Math.round(
      (spaceFit * 0.25) + (roomFit * 0.15) + (budgetFit * 0.2) + (commuteFit * 0.2) + (hostingFit * 0.1) + (petFit * 0.1),
    );
    const monthlyLivingCost = Math.round(
      (price * 0.00045) + (family * 4200) + (officeDays * 800) + (petPriority > 60 ? 3200 : 1400),
    );
    const moveInReadinessDays = Math.max(7, Math.round(42 - (overall * 0.25) + (hostingNeed * 0.08)));

    const recommendations = [];
    if (overall >= 78) recommendations.push('Strong match for your current lifestyle profile.');
    if (overall < 78) recommendations.push('Good potential if you optimize layout using the room planner.');
    if (budgetFit < 55) recommendations.push('Try negotiating near the suggested offer band to improve affordability fit.');
    if (spaceFit < 60) recommendations.push('Prioritize multi-use furniture and storage-first room presets.');
    if (petPriority >= 50 && !petSignals) recommendations.push('Confirm pet policy and nearby open spaces before booking.');
    if (officeDays >= 4) recommendations.push('Set one bedroom/flex room in Work + Sleep mode for long-term comfort.');

    return {
      overall,
      spaceFit,
      roomFit,
      budgetFit,
      commuteFit,
      hostingFit,
      petFit,
      monthlyLivingCost,
      moveInReadinessDays,
      recommendations: recommendations.slice(0, 4),
    };
  }, [property, lifeFlow, marketCityAvg, scenario.commute]);
  const offerTiming = useMemo(() => {
    if (!property) return null;
    const views = Number(property.views || 0);
    const createdTime = Number(new Date(property.createdAt || Date.now()));
    const ageDays = Math.max(1, Math.round((Date.now() - createdTime) / (1000 * 60 * 60 * 24)));
    const cityVelocity = Math.max(1, Number(overview?.cityDistribution?.find((item) => item.city === property.city)?.count || 1));
    const viewVelocity = views / Math.max(1, ageDays);

    const heatScore = Math.max(10, Math.min(100, Math.round((viewVelocity * 16) + (cityVelocity * 2.2))));
    const leverageScore = Math.max(
      5,
      Math.min(
        100,
        Math.round(
          (ageDays * 1.1)
          + (100 - heatScore) * 0.5
          + (timingModel.negotiationSkill * 0.25)
          + (timingModel.financingReady * 0.2),
        ),
      ),
    );
    const urgencyWeight = timingModel.urgency / 100;
    const bestWeekOffset = Math.max(0, Math.min(6, Math.round(((heatScore < 50 ? 4 : 2) * (1 - urgencyWeight)) + 1)));
    const bestWeekLabel = bestWeekOffset <= 1 ? 'This week' : `In ${bestWeekOffset} weeks`;
    const confidence = Math.max(45, Math.min(95, Math.round((leverageScore * 0.55) + ((100 - heatScore) * 0.35))));
    const idealDiscountPct = Math.max(
      1.5,
      Math.min(
        9.5,
        Number((((leverageScore / 100) * 6.8) + ((100 - heatScore) / 100) * 3.2).toFixed(1)),
      ),
    );
    const targetOffer = Math.round(Number(property.price || 0) * (1 - (idealDiscountPct / 100)));
    const walkAwayPrice = Math.round(Number(property.price || 0) * (1 - (Math.max(1, idealDiscountPct - 1.8) / 100)));

    const cues = [];
    if (heatScore >= 75) cues.push('High market heat. Make a crisp offer with clear financing proof.');
    if (heatScore < 75) cues.push('Moderate heat. You have room to negotiate in phases.');
    if (ageDays >= 45) cues.push('Listing age is high. Use listing freshness as negotiation leverage.');
    if (timingModel.financingReady >= 70) cues.push('Financing readiness is strong. Lead with fast-closure confidence.');
    if (timingModel.negotiationSkill < 45) cues.push('Use the lower target band first and move gradually by 0.5%.');

    return {
      heatScore,
      leverageScore,
      confidence,
      bestWeekLabel,
      idealDiscountPct,
      targetOffer,
      walkAwayPrice,
      ageDays,
      viewVelocity: Number(viewVelocity.toFixed(1)),
      cues: cues.slice(0, 4),
    };
  }, [property, overview, timingModel]);
  const portfolioMetrics = useMemo(() => {
    if (!property) return null;
    const price = Number(property.price || 0);
    const defaultMonthlyRent = property.listingType === 'rent'
      ? Number(property.price || 0)
      : Math.max(18000, Math.round(price * 0.0032));
    const monthlyRent = Number(portfolio.monthlyRent || defaultMonthlyRent);
    const annualGrossRent = monthlyRent * 12;
    const vacancyLoss = annualGrossRent * (portfolio.vacancyPct / 100);
    const maintenance = price * (portfolio.maintenancePct / 100);
    const annualNetRent = Math.max(0, annualGrossRent - vacancyLoss - maintenance);

    const downPayment = price * (portfolio.downPaymentPct / 100);
    const loan = Math.max(0, price - downPayment);
    const months = Math.max(12, portfolio.tenureYears * 12);
    const monthlyRate = portfolio.interestRate / 1200;
    const emi = monthlyRate === 0
      ? loan / months
      : (loan * monthlyRate * ((1 + monthlyRate) ** months)) / (((1 + monthlyRate) ** months) - 1);
    const annualEmi = emi * 12;
    const annualCashFlow = annualNetRent - annualEmi;
    const grossYield = price > 0 ? (annualGrossRent / price) * 100 : 0;
    const netYield = price > 0 ? (annualNetRent / price) * 100 : 0;
    const fiveYearValue = price * ((1 + portfolio.appreciationPct / 100) ** 5);
    const fiveYearGain = fiveYearValue - price + (annualCashFlow * 5);
    const initialOutflow = downPayment;
    const roi5y = initialOutflow > 0 ? (fiveYearGain / initialOutflow) * 100 : 0;
    const paybackYears = annualCashFlow > 0 ? initialOutflow / annualCashFlow : null;

    return {
      defaultMonthlyRent,
      monthlyRent,
      annualGrossRent,
      annualNetRent,
      emi,
      annualCashFlow,
      grossYield,
      netYield,
      roi5y,
      paybackYears,
      downPayment,
      loan,
    };
  }, [property, portfolio]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest(`/properties/${propertyId}`, { token });
        if (!active) return;
        setProperty(res.property);
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load property');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [propertyId, token]);

  useEffect(() => {
    setActiveGalleryIndex(0);
  }, [propertyId]);

  useEffect(() => {
    const timer = setInterval(() => setDetailNowTs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (loading || !property || !location.hash) return;
    const id = location.hash.replace('#', '');
    if (!id) return;
    const timer = setTimeout(() => {
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [location.hash, loading, property]);

  useEffect(() => {
    if (!showRecommendationModal) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setShowRecommendationModal(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRecommendationModal]);

  useEffect(() => {
    setSelectedRoomPreset(activeRoomPresets[0] || '');
  }, [roomSetupState.activeRoomId, activeRoomPresets]);

  useEffect(() => {
    if (roomSetupModel.length === 0) return;
    const key = `sd_room_setup_${propertyId}`;
    const savedRaw = localStorage.getItem(key);
    if (savedRaw) {
      try {
        const saved = JSON.parse(savedRaw);
        const configs = {};
        for (const room of roomSetupModel) {
          configs[room.id] = {
            ...createDefaultRoomConfig(room),
            ...(saved.configs?.[room.id] || {}),
          };
        }
        setRoomSetupState({
          activeRoomId: saved.activeRoomId && configs[saved.activeRoomId] ? saved.activeRoomId : roomSetupModel[0].id,
          configs,
        });
        return;
      } catch {
        localStorage.removeItem(key);
      }
    }
    const configs = {};
    for (const room of roomSetupModel) {
      configs[room.id] = createDefaultRoomConfig(room);
    }
    setRoomSetupState({
      activeRoomId: roomSetupModel[0].id,
      configs,
    });
  }, [propertyId, roomSetupModel]);

  function updateActiveRoomConfig(patch) {
    if (!activeRoom) return;
    setRoomSetupState((prev) => ({
      ...prev,
      configs: {
        ...prev.configs,
        [activeRoom.id]: {
          ...(prev.configs[activeRoom.id] || createDefaultRoomConfig(activeRoom)),
          ...patch,
        },
      },
    }));
  }

  function addFurnitureToActiveRoom(name, xPct = 12, yPct = 12) {
    if (!activeRoom) return;
    const item = {
      id: `f-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name,
      xPct: Math.max(4, Math.min(92, xPct)),
      yPct: Math.max(6, Math.min(88, yPct)),
      widthPct: 18,
      heightPct: 11,
      rotationDeg: 0,
    };
    const current = activeRoomConfig?.layout || [];
    const next = [...current, item].slice(0, 16);
    updateActiveRoomConfig({ layout: next });
  }

  function moveFurnitureInActiveRoom(itemId, xPct, yPct) {
    const current = activeRoomConfig?.layout || [];
    const next = current.map((item) => (
      item.id === itemId
        ? { ...item, xPct: Math.max(4, Math.min(92, xPct)), yPct: Math.max(6, Math.min(88, yPct)) }
        : item
    ));
    updateActiveRoomConfig({ layout: next });
  }

  function removeFurnitureFromActiveRoom(itemId) {
    const current = activeRoomConfig?.layout || [];
    updateActiveRoomConfig({ layout: current.filter((item) => item.id !== itemId) });
  }

  function clearActiveRoomLayout() {
    updateActiveRoomConfig({ layout: [] });
  }

  function applyRoomPreset(presetName) {
    if (!activeRoom) return;
    const blueprint = createPresetLayout(activeRoom.type, presetName, availableFurniture);
    if (blueprint.length === 0) return;
    const layout = blueprint.map((item, index) => ({
      id: `f-${Date.now()}-${index}-${Math.floor(Math.random() * 1000)}`,
      name: item.name,
      xPct: item.xPct,
      yPct: item.yPct,
      widthPct: 18,
      heightPct: 11,
      rotationDeg: 0,
    }));
    updateActiveRoomConfig({ layout });
  }

  function saveRoomSetup() {
    const key = `sd_room_setup_${propertyId}`;
    localStorage.setItem(key, JSON.stringify(roomSetupState));
  }

  function resetRoomSetup() {
    if (roomSetupModel.length === 0) return;
    const configs = {};
    for (const room of roomSetupModel) {
      configs[room.id] = createDefaultRoomConfig(room);
    }
    setRoomSetupState({
      activeRoomId: roomSetupModel[0].id,
      configs,
    });
    localStorage.removeItem(`sd_room_setup_${propertyId}`);
  }

  function saveCurrentSnapshot() {
    if (!portfolioMetrics) return;
    const snapshot = {
      id: `${Date.now()}`,
      name: snapshotName || `Scenario ${propertySnapshots.length + 1}`,
      createdAt: new Date().toISOString(),
      assumptions: { ...portfolio },
      metrics: {
        grossYield: Number(portfolioMetrics.grossYield.toFixed(2)),
        netYield: Number(portfolioMetrics.netYield.toFixed(2)),
        monthlyEmi: Math.round(portfolioMetrics.emi),
        annualCashFlow: Math.round(portfolioMetrics.annualCashFlow),
        roi5y: Number(portfolioMetrics.roi5y.toFixed(1)),
        paybackYears: portfolioMetrics.paybackYears ? Number(portfolioMetrics.paybackYears.toFixed(1)) : null,
      },
    };
    onSavePortfolioScenario(propertyId, snapshot);
    setSnapshotName('');
  }

  async function downloadInvestorPdf() {
    if (!portfolioMetrics || !property) return;
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    const title = `Investor Report - ${property.title}`;
    doc.setFontSize(16);
    doc.text(title, 14, 20);
    doc.setFontSize(11);
    doc.text(`Location: ${property.locality}, ${property.city}`, 14, 30);
    doc.text(`Price: INR ${property.price.toLocaleString('en-IN')}`, 14, 37);
    doc.text(`Type: ${property.listingType.toUpperCase()} / ${property.propertyType}`, 14, 44);
    doc.text('Assumptions', 14, 56);
    doc.text(`Down Payment: ${portfolio.downPaymentPct}%`, 14, 63);
    doc.text(`Interest Rate: ${portfolio.interestRate}%`, 14, 70);
    doc.text(`Tenure: ${portfolio.tenureYears} years`, 14, 77);
    doc.text(`Vacancy: ${portfolio.vacancyPct}%`, 14, 84);
    doc.text(`Maintenance: ${portfolio.maintenancePct}%`, 14, 91);
    doc.text(`Appreciation: ${portfolio.appreciationPct}%`, 14, 98);
    doc.text('Calculated Metrics', 14, 112);
    doc.text(`Gross Yield: ${portfolioMetrics.grossYield.toFixed(2)}%`, 14, 119);
    doc.text(`Net Yield: ${portfolioMetrics.netYield.toFixed(2)}%`, 14, 126);
    doc.text(`Monthly EMI: INR ${Math.round(portfolioMetrics.emi).toLocaleString('en-IN')}`, 14, 133);
    doc.text(`Annual Cashflow: INR ${Math.round(portfolioMetrics.annualCashFlow).toLocaleString('en-IN')}`, 14, 140);
    doc.text(`5-Year ROI: ${portfolioMetrics.roi5y.toFixed(1)}%`, 14, 147);
    doc.text(
      `Payback: ${portfolioMetrics.paybackYears ? `${portfolioMetrics.paybackYears.toFixed(1)} years` : 'Not positive cashflow'}`,
      14,
      154,
    );
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 276);
    doc.save(`${property.title.replace(/\\s+/g, '-').toLowerCase()}-investor-report.pdf`);
  }

  async function requestLuxuryConcierge() {
    if (!property || conciergeSubmitting) return;
    const slotText = `${conciergeSlot} via ${conciergeContactMode}`;
    const requestMessage = [
      `Please schedule a concierge walkthrough for "${property.title}".`,
      `Preferred slot: ${conciergeSlot}`,
      `Preferred contact mode: ${conciergeContactMode}`,
      `Property location: ${property.locality}, ${property.city}`,
      `Property URL: ${window.location.href}`,
    ].join(' ');

    if (!isAuthenticated || !token || !user) {
      const query = new URLSearchParams({
        purpose: 'Luxury Concierge',
        message: requestMessage,
      });
      navigate(`/contact?${query.toString()}`);
      setConciergeAck(`Sign in or submit the contact form to complete concierge booking for ${slotText}.`);
      return;
    }

    setConciergeSubmitting(true);
    try {
      await apiRequest('/requests', {
        method: 'POST',
        token,
        body: {
          purpose: `Luxury Concierge: ${property.title}`,
          message: requestMessage,
          priority: 'high',
        },
      });
      setConciergeAck(
        `Concierge request submitted for ${slotText}. Admin team will review it in Request Management and you will get a dashboard notification on status updates.`,
      );
    } catch (err) {
      setConciergeAck(err.message || 'Unable to submit concierge request right now. Please try again.');
    } finally {
      setConciergeSubmitting(false);
    }
  }

  async function downloadProjectBrief() {
    if (!property || !marketDifferentiators) return;
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    const title = 'S&D Real Estate Premium Project Brief';
    doc.setFontSize(16);
    doc.text(title, 14, 20);
    doc.setFontSize(11);
    const lines = [
      `Property: ${property.title}`,
      `Location: ${property.locality}, ${property.city}, ${property.state || ''}`.trim(),
      `Price: INR ${Number(property.price || 0).toLocaleString('en-IN')}`,
      `Type: ${property.propertyType} (${property.listingType})`,
      `Area: ${property.areaSqft} sqft`,
      `Valuation: ${marketDifferentiators.valuationBand} (${marketDifferentiators.variancePct}% vs city benchmark)`,
      `Estimated Brokerage Saved: INR ${marketDifferentiators.savingsEstimate.low.toLocaleString('en-IN')} - INR ${marketDifferentiators.savingsEstimate.high.toLocaleString('en-IN')}`,
      `Generated: ${new Date().toLocaleString('en-IN')}`,
    ];
    let y = 32;
    for (const line of lines) {
      doc.text(line, 14, y);
      y += 8;
    }
    doc.save(`${String(property.title || 'property').replace(/\s+/g, '-').toLowerCase()}-brief.pdf`);
  }

  if (loading) {
    return (
      <main className="container page">
        <section className="panel section-head">
          <p className="eyebrow">Property Details</p>
          <h2>Loading property...</h2>
        </section>
      </main>
    );
  }

  if (error || !property) {
    return (
      <main className="container page">
        <section className="panel section-head">
          <p className="eyebrow">Property Details</p>
          <h2>Unable to load property</h2>
          <p>{error || 'Property not found'}</p>
          <Link className="btn primary" to="/listings">Back to Listings</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="container page">
      <section className="panel detail-page-head">
        <p className="eyebrow">Property Showcase</p>
        <h2>{property.title}</h2>
        <p>{property.address || `${property.locality}, ${property.city}`}</p>
        <div className="detail-head-meta">
          <span>INR {property.price.toLocaleString('en-IN')}</span>
          <span>{property.bedrooms} BHK</span>
          <span>{property.bathrooms} Bath</span>
          <span>{property.areaSqft} sqft</span>
          <span>
            INR {Math.round(Number(property.price || 0) / Math.max(1, Number(property.areaSqft || 1))).toLocaleString('en-IN')}/sqft
          </span>
        </div>
        <div className="detail-highlight-grid">
          <article>
            <span>Listing Type</span>
            <strong>{property.listingType.toUpperCase()}</strong>
          </article>
          <article>
            <span>Property Type</span>
            <strong>{property.propertyType}</strong>
          </article>
          <article>
            <span>Market Activity</span>
            <strong>{property.views || 0} views</strong>
          </article>
          <article>
            <span>Featured Amenities</span>
            <strong>{(property.amenities || []).slice(0, 4).join(', ') || 'Premium amenities'}</strong>
          </article>
        </div>
      </section>
      <section className="detail-grid">
        <article className="panel detail-main">
          <div className="detail-hero">
            <img
              className="detail-image"
              src={detailImage}
              alt={property.title}
              onError={(event) => onImageError(event, property)}
            />
            {canNavigateGallery ? (
              <>
                <button
                  className="gallery-nav prev"
                  onClick={() => setActiveGalleryIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length)}
                  aria-label="Previous photo"
                >
                  {'<'}
                </button>
                <button
                  className="gallery-nav next"
                  onClick={() => setActiveGalleryIndex((prev) => (prev + 1) % galleryImages.length)}
                  aria-label="Next photo"
                >
                  {'>'}
                </button>
              </>
            ) : null}
            <div className="hero-overlay">
              <span>{property.city}</span>
              <span>{property.propertyType}</span>
              <span>{property.areaSqft} sqft</span>
            </div>
          </div>
          <div className="detail-gallery">
            {galleryImages.map((image, index) => (
              <button
                key={`${property.id}-${image}`}
                className={`detail-thumb ${index === activeGalleryIndex ? 'active' : ''}`}
                onClick={() => setActiveGalleryIndex(index)}
                aria-label={`View photo ${index + 1}`}
              >
                <img
                  src={image}
                  alt={`${property.title} view ${index + 1}`}
                  onError={(event) => onImageError(event, property)}
                />
              </button>
            ))}
          </div>
          <div className="detail-content">
            <div className="listing-badges">
              <span className="badge badge-primary">{property.listingType.toUpperCase()}</span>
              <span className="badge">{property.propertyType}</span>
              <span className="badge">{property.views || 0} views</span>
            </div>
            <h2>{property.title}</h2>
            <p>{property.address || `${property.locality}, ${property.city}`}</p>
            <p className="detail-price">INR {property.price.toLocaleString('en-IN')}</p>
            <div className="detail-meta">
              <span>{property.bedrooms} BHK</span>
              <span>{property.bathrooms} Bath</span>
              <span>{property.areaSqft} sqft</span>
            </div>
            <p>{property.description || 'Detailed property information is available on inquiry.'}</p>
            <button className="btn ghost detail-reco-btn" onClick={() => setShowRecommendationModal(true)}>
              Why this property was recommended
            </button>
            {marketDifferentiators ? (
              <section className="detail-feature-card market-leader-section">
                <div className="market-leader-head">
                  <h3>S&amp;D Decision Intelligence Suite</h3>
                  <span>Unique in-platform tools built for smarter property decisions</span>
                </div>
                <div className="market-leader-grid">
                  <article id="magic-trend" className="market-card magic-card feature-anchor">
                    <p className="eyebrow">S&amp;D Signal 01</p>
                    <h4>Locality Price Trend Pulse</h4>
                    <p>6-month price per sqft trend for this location.</p>
                    <div className="trend-bars">
                      {marketDifferentiators.trend.values.map((value, index) => {
                        const range = Math.max(1, marketDifferentiators.trend.max - marketDifferentiators.trend.min);
                        const height = 34 + (((value - marketDifferentiators.trend.min) / range) * 58);
                        return (
                          <div className="trend-col" key={`${marketDifferentiators.trend.labels[index]}-${value}`}>
                            <i style={{ height: `${height}px` }} />
                            <span>{marketDifferentiators.trend.labels[index]}</span>
                          </div>
                        );
                      })}
                    </div>
                    <strong>Current benchmark: INR {marketDifferentiators.trend.values[marketDifferentiators.trend.values.length - 1].toLocaleString('en-IN')} / sqft</strong>
                  </article>

                  <article id="acres-valuation" className="market-card acres-card feature-anchor">
                    <p className="eyebrow">S&amp;D Signal 02</p>
                    <h4>Valuation Positioning Meter</h4>
                    <p>Instant price-position check against city benchmark.</p>
                    <div className="valuation-meter">
                      <span>Property: INR {marketDifferentiators.pricePerSqft.toLocaleString('en-IN')}/sqft</span>
                      <span>City avg: INR {marketDifferentiators.cityAvgPerSqft.toLocaleString('en-IN')}/sqft</span>
                      <div className="smart-card-track">
                        <div
                          className="smart-card-fill"
                          style={{ width: `${Math.max(8, Math.min(100, 50 + marketDifferentiators.variancePct))}%` }}
                        />
                      </div>
                    </div>
                    <strong>{marketDifferentiators.valuationBand} ({marketDifferentiators.variancePct}% vs benchmark)</strong>
                  </article>

                  <article id="sunteck-concierge" className="market-card sunteck-card feature-anchor">
                    <p className="eyebrow">S&amp;D Signal 03</p>
                    <h4>Luxury Concierge Journey</h4>
                    <p>Book an assisted premium walkthrough with instant project brief.</p>
                    <div className="concierge-inline">
                      <select value={conciergeSlot} onChange={(e) => setConciergeSlot(e.target.value)}>
                        <option>Weekend Site Visit</option>
                        <option>Sunset Walkthrough</option>
                        <option>Virtual Concierge Tour</option>
                      </select>
                      <select value={conciergeContactMode} onChange={(e) => setConciergeContactMode(e.target.value)}>
                        <option>Call</option>
                        <option>WhatsApp</option>
                        <option>Email</option>
                      </select>
                    </div>
                    <div className="concierge-actions">
                      <button className="btn primary" type="button" onClick={requestLuxuryConcierge} disabled={conciergeSubmitting}>
                        {conciergeSubmitting ? 'Submitting...' : 'Request Concierge'}
                      </button>
                      <button className="btn ghost" type="button" onClick={downloadProjectBrief}>Download Brief</button>
                    </div>
                    {conciergeAck ? <p className="concierge-ack">{conciergeAck}</p> : null}
                  </article>

                  <article id="nobroker-savings" className="market-card nobroker-card feature-anchor">
                    <p className="eyebrow">S&amp;D Signal 04</p>
                    <h4>Zero Brokerage Savings Meter</h4>
                    <p>{marketDifferentiators.savingsEstimate.label}</p>
                    <div className="savings-band">
                      <strong>
                        INR {marketDifferentiators.savingsEstimate.low.toLocaleString('en-IN')}
                        {' - '}
                        INR {marketDifferentiators.savingsEstimate.high.toLocaleString('en-IN')}
                      </strong>
                      <span>Saved through direct S&amp;D assisted workflow</span>
                    </div>
                    <button className="btn ghost" type="button" onClick={() => onTogglePortfolioWatch(property.id)}>
                      {isInPortfolioWatch ? 'Added to Smart Portfolio' : 'Track in Smart Portfolio'}
                    </button>
                  </article>
                </div>
              </section>
            ) : null}
            {exclusiveOffer ? (
              <section className="detail-feature-card detail-offer-card">
                <div className="offer-card-top">
                  <span className="badge badge-primary">{exclusiveOffer.badge}</span>
                  <span className="offer-countdown">Ends in {exclusiveOffer.countdown}</span>
                </div>
                <h3>{exclusiveOffer.headline}</h3>
                <p>Estimated value unlock: INR {Math.max(0, exclusiveOffer.savings).toLocaleString('en-IN')}</p>
                <div className="offer-perks">
                  {exclusiveOffer.perks.map((perk) => <span key={`${exclusiveOffer.id}-${perk}`}>{perk}</span>)}
                </div>
              </section>
            ) : null}

            <section className="floor-plan-section detail-feature-card">
              <div className="floor-plan-head">
                <div>
                  <h3>Floor Plan</h3>
                  <p>Indicative plan generated from listing specs.</p>
                </div>
                <div className="floor-plan-mode">
                  <button
                    type="button"
                    className={`chip ${floorPlanMode === '2d' ? 'active' : ''}`}
                    onClick={() => setFloorPlanMode('2d')}
                  >
                    2D Plan
                  </button>
                  <button
                    type="button"
                    className={`chip ${floorPlanMode === '3d' ? 'active' : ''}`}
                    onClick={() => setFloorPlanMode('3d')}
                  >
                    3D View
                  </button>
                </div>
              </div>
              <FloorPlanCard property={property} mode={floorPlanMode} />
            </section>

            <section className="room-setup-section detail-feature-card">
              <h3>Room Setup Studio</h3>
              <p>Simple room planning: choose a room, auto arrange, drag furniture, and save.</p>
              <div className="room-setup-grid">
                <aside className="room-list">
                  {roomSetupModel.map((room) => (
                    <button
                      key={room.id}
                      className={`room-list-item ${roomSetupState.activeRoomId === room.id ? 'active' : ''}`}
                      onClick={() => setRoomSetupState((prev) => ({ ...prev, activeRoomId: room.id }))}
                    >
                      <strong>{room.label}</strong>
                      <span>{room.area} sqft est.</span>
                    </button>
                  ))}
                </aside>
                <article className="room-editor">
                  {activeRoom && activeRoomConfig ? (
                    <>
                      <div className="room-editor-head">
                        <h4>{activeRoom.label} Planner</h4>
                        <span>{activeRoom.area} sqft est.</span>
                      </div>
                      <div className="room-preset-inline">
                        <select
                          value={selectedRoomPreset}
                          onChange={(e) => setSelectedRoomPreset(e.target.value)}
                        >
                          {activeRoomPresets.map((preset) => (
                            <option key={preset} value={preset}>{preset}</option>
                          ))}
                        </select>
                        <button className="btn ghost" type="button" onClick={() => applyRoomPreset(selectedRoomPreset)}>
                          Auto Arrange
                        </button>
                        <button className="btn ghost" type="button" onClick={clearActiveRoomLayout}>
                          Clear
                        </button>
                      </div>
                      <div className="decor-theme-row">
                        {DIY_DECOR_THEMES.map((theme) => (
                          <button
                            key={theme.id}
                            type="button"
                            className={`decor-theme ${decorThemeId === theme.id ? 'active' : ''}`}
                            onClick={() => setDecorThemeId(theme.id)}
                          >
                            <i style={{ background: theme.accent }} />
                            {theme.name}
                          </button>
                        ))}
                      </div>
                      <div className="room-visual-grid">
                        <MiniRoomPlan room={activeRoom} layout={activeRoomLayout} />
                        <MiniRoomRender room={activeRoom} layout={activeRoomLayout} decorTheme={decorTheme} />
                      </div>
                      <div className="furniture-palette">
                        <p className="eyebrow">Drag Furniture</p>
                        <div className="furniture-chip-row">
                          {availableFurniture.map((item) => (
                            <button
                              key={item}
                              className="furniture-chip"
                              type="button"
                              draggable
                              onDragStart={(event) => {
                                event.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'catalog', name: item }));
                              }}
                              onClick={() => addFurnitureToActiveRoom(item)}
                            >
                              + {item}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div
                        className="room-layout-board"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (!activeRoom) return;
                          const raw = event.dataTransfer.getData('text/plain');
                          if (!raw) return;
                          const board = event.currentTarget.getBoundingClientRect();
                          const xPct = ((event.clientX - board.left) / board.width) * 100;
                          const yPct = ((event.clientY - board.top) / board.height) * 100;
                          try {
                            const payload = JSON.parse(raw);
                            if (payload.kind === 'catalog' && payload.name) {
                              addFurnitureToActiveRoom(payload.name, xPct, yPct);
                            }
                            if (payload.kind === 'placed' && payload.id) {
                              moveFurnitureInActiveRoom(payload.id, xPct, yPct);
                            }
                          } catch (err) {
                            console.warn('Drag payload parse failed', err);
                          }
                        }}
                      >
                        {activeRoomLayout.length === 0 ? (
                          <p className="layout-empty">Drag furniture items here to plan this room layout.</p>
                        ) : null}
                        {activeRoomLayout.map((item) => (
                          <button
                            key={item.id}
                            className="placed-furniture"
                            style={{
                              left: `${item.xPct}%`,
                              top: `${item.yPct}%`,
                              width: `${item.widthPct || 18}%`,
                              height: `${item.heightPct || 11}%`,
                              transform: `translate(-50%, -50%) rotate(${item.rotationDeg || 0}deg)`,
                            }}
                            type="button"
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'placed', id: item.id }));
                            }}
                            onDoubleClick={() => removeFurnitureFromActiveRoom(item.id)}
                            title="Double click to remove"
                          >
                            {item.name}
                          </button>
                        ))}
                      </div>
                      <div className="room-preview">
                        <p><strong>Plan:</strong> {selectedRoomPreset || 'Custom'}</p>
                        <p><strong>Decor:</strong> {decorTheme.name}</p>
                        <p><strong>Furniture:</strong> {activeRoomLayout.length} placed items</p>
                        <p>Tip: Drag to move and double-click any item to remove.</p>
                      </div>
                    </>
                  ) : null}
                </article>
              </div>
              <div className="room-actions">
                <button className="btn primary" onClick={saveRoomSetup}>Save Setup</button>
                <button className="btn ghost" onClick={resetRoomSetup}>Reset</button>
              </div>
            </section>

            <section className="radar-section detail-feature-card">
              <h3>Dealbreaker Radar (Unique)</h3>
              <p>Interactive buyer-intent simulation to decide if this property is worth pursuing now.</p>
              <div className="radar-grid">
                <label>
                  Commute tolerance (mins)
                  <input type="range" min="10" max="90" value={scenario.commute} onChange={(e) => setScenario({ ...scenario, commute: Number(e.target.value) })} />
                  <span>{scenario.commute} mins</span>
                </label>
                <label>
                  Work from home days/week
                  <input type="range" min="0" max="7" value={scenario.remoteDays} onChange={(e) => setScenario({ ...scenario, remoteDays: Number(e.target.value) })} />
                  <span>{scenario.remoteDays} days</span>
                </label>
                <label>
                  School/community priority
                  <input type="range" min="0" max="100" value={scenario.schoolPriority} onChange={(e) => setScenario({ ...scenario, schoolPriority: Number(e.target.value) })} />
                  <span>{scenario.schoolPriority}/100</span>
                </label>
                <label>
                  Risk sensitivity
                  <input type="range" min="0" max="100" value={scenario.riskMode} onChange={(e) => setScenario({ ...scenario, riskMode: Number(e.target.value) })} />
                  <span>{scenario.riskMode}/100</span>
                </label>
              </div>
              {strategy ? (
                <div className="radar-result">
                  <article>
                    <span>Fair Price Score</span>
                    <strong>{strategy.fairPriceScore}/100</strong>
                  </article>
                  <article>
                    <span>Liveability Score</span>
                    <strong>{strategy.liveability}/100</strong>
                  </article>
                  <article>
                    <span>Risk Index</span>
                    <strong>{strategy.riskIndex}/100</strong>
                  </article>
                  <article>
                    <span>Suggested Offer Band</span>
                    <strong>
                      INR {strategy.offerFloor.toLocaleString('en-IN')} - INR {strategy.offerCeil.toLocaleString('en-IN')}
                    </strong>
                  </article>
                </div>
              ) : null}
            </section>

            <section className="lifeflow-section detail-feature-card">
              <h3>LifeFlow Match Engine (Unique)</h3>
              <p>Beyond price filters: score this property against your real-life routine and family lifestyle.</p>
              <div className="lifeflow-grid">
                <label>
                  Family Size
                  <input
                    type="range"
                    min="1"
                    max="8"
                    value={lifeFlow.familySize}
                    onChange={(e) => setLifeFlow({ ...lifeFlow, familySize: Number(e.target.value) })}
                  />
                  <span>{lifeFlow.familySize} members</span>
                </label>
                <label>
                  Office Days / Week
                  <input
                    type="range"
                    min="0"
                    max="7"
                    value={lifeFlow.officeDays}
                    onChange={(e) => setLifeFlow({ ...lifeFlow, officeDays: Number(e.target.value) })}
                  />
                  <span>{lifeFlow.officeDays} days</span>
                </label>
                <label>
                  Hosting Lifestyle
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={lifeFlow.hostingNeed}
                    onChange={(e) => setLifeFlow({ ...lifeFlow, hostingNeed: Number(e.target.value) })}
                  />
                  <span>{lifeFlow.hostingNeed}/100</span>
                </label>
                <label>
                  Pet Friendly Priority
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={lifeFlow.petPriority}
                    onChange={(e) => setLifeFlow({ ...lifeFlow, petPriority: Number(e.target.value) })}
                  />
                  <span>{lifeFlow.petPriority}/100</span>
                </label>
                <label>
                  Budget Comfort
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={lifeFlow.budgetComfort}
                    onChange={(e) => setLifeFlow({ ...lifeFlow, budgetComfort: Number(e.target.value) })}
                  />
                  <span>{lifeFlow.budgetComfort}/100</span>
                </label>
              </div>
              {lifeFlowInsights ? (
                <>
                  <div className="lifeflow-metrics">
                    <article>
                      <span>LifeFlow Score</span>
                      <strong>{lifeFlowInsights.overall}/100</strong>
                    </article>
                    <article>
                      <span>Monthly Living Cost (Est.)</span>
                      <strong>INR {lifeFlowInsights.monthlyLivingCost.toLocaleString('en-IN')}</strong>
                    </article>
                    <article>
                      <span>Move-In Readiness</span>
                      <strong>{lifeFlowInsights.moveInReadinessDays} days</strong>
                    </article>
                  </div>
                  <div className="lifeflow-bars">
                    {[
                      ['Space Fit', lifeFlowInsights.spaceFit],
                      ['Room Fit', lifeFlowInsights.roomFit],
                      ['Budget Fit', lifeFlowInsights.budgetFit],
                      ['Commute Fit', lifeFlowInsights.commuteFit],
                      ['Hosting Fit', lifeFlowInsights.hostingFit],
                      ['Pet Fit', lifeFlowInsights.petFit],
                    ].map(([label, score]) => (
                      <article key={label}>
                        <header>
                          <span>{label}</span>
                          <strong>{score}/100</strong>
                        </header>
                        <div className="lifeflow-track">
                          <div className="lifeflow-fill" style={{ width: `${score}%` }} />
                        </div>
                      </article>
                    ))}
                  </div>
                  <div className="lifeflow-reco">
                    <h4>Smart Recommendations</h4>
                    <ul>
                      {lifeFlowInsights.recommendations.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                </>
              ) : null}
            </section>

            <section className="timing-section detail-feature-card">
              <h3>Offer Timing Predictor (Unique)</h3>
              <p>Find the best negotiation window using listing heat, age, and your readiness profile.</p>
              <div className="timing-grid">
                <label>
                  Purchase Urgency
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={timingModel.urgency}
                    onChange={(e) => setTimingModel({ ...timingModel, urgency: Number(e.target.value) })}
                  />
                  <span>{timingModel.urgency}/100</span>
                </label>
                <label>
                  Negotiation Skill
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={timingModel.negotiationSkill}
                    onChange={(e) => setTimingModel({ ...timingModel, negotiationSkill: Number(e.target.value) })}
                  />
                  <span>{timingModel.negotiationSkill}/100</span>
                </label>
                <label>
                  Financing Readiness
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={timingModel.financingReady}
                    onChange={(e) => setTimingModel({ ...timingModel, financingReady: Number(e.target.value) })}
                  />
                  <span>{timingModel.financingReady}/100</span>
                </label>
              </div>
              {offerTiming ? (
                <>
                  <div className="timing-metrics">
                    <article>
                      <span>Best Window</span>
                      <strong>{offerTiming.bestWeekLabel}</strong>
                    </article>
                    <article>
                      <span>Prediction Confidence</span>
                      <strong>{offerTiming.confidence}%</strong>
                    </article>
                    <article>
                      <span>Ideal Discount</span>
                      <strong>{offerTiming.idealDiscountPct}%</strong>
                    </article>
                    <article>
                      <span>Suggested First Offer</span>
                      <strong>INR {offerTiming.targetOffer.toLocaleString('en-IN')}</strong>
                    </article>
                  </div>
                  <div className="timing-bars">
                    {[
                      ['Listing Heat', offerTiming.heatScore],
                      ['Buyer Leverage', offerTiming.leverageScore],
                    ].map(([label, score]) => (
                      <article key={label}>
                        <header>
                          <span>{label}</span>
                          <strong>{score}/100</strong>
                        </header>
                        <div className="timing-track">
                          <div className="timing-fill" style={{ width: `${score}%` }} />
                        </div>
                      </article>
                    ))}
                    <article className="timing-note">
                      <span>Listing Age</span>
                      <strong>{offerTiming.ageDays} days</strong>
                      <span>View Velocity</span>
                      <strong>{offerTiming.viewVelocity} views/day</strong>
                    </article>
                  </div>
                  <div className="timing-reco">
                    <h4>Negotiation Playbook</h4>
                    <ul>
                      {offerTiming.cues.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                    <p>
                      Walk-away threshold: <strong>INR {offerTiming.walkAwayPrice.toLocaleString('en-IN')}</strong>
                    </p>
                  </div>
                </>
              ) : null}
            </section>

            <section className="portfolio-section detail-feature-card">
              <h3>Smart Portfolio Mode</h3>
              <p>Investor-grade simulation for ROI, yield, financing impact, and payback timeline.</p>
              <div className="portfolio-controls">
                <label>
                  Down Payment
                  <input type="range" min="10" max="60" value={portfolio.downPaymentPct} onChange={(e) => setPortfolio({ ...portfolio, downPaymentPct: Number(e.target.value) })} />
                  <span>{portfolio.downPaymentPct}%</span>
                </label>
                <label>
                  Interest Rate
                  <input type="range" min="6" max="14" step="0.1" value={portfolio.interestRate} onChange={(e) => setPortfolio({ ...portfolio, interestRate: Number(e.target.value) })} />
                  <span>{portfolio.interestRate}%</span>
                </label>
                <label>
                  Tenure
                  <input type="range" min="5" max="30" value={portfolio.tenureYears} onChange={(e) => setPortfolio({ ...portfolio, tenureYears: Number(e.target.value) })} />
                  <span>{portfolio.tenureYears} years</span>
                </label>
                <label>
                  Vacancy Assumption
                  <input type="range" min="0" max="18" value={portfolio.vacancyPct} onChange={(e) => setPortfolio({ ...portfolio, vacancyPct: Number(e.target.value) })} />
                  <span>{portfolio.vacancyPct}%</span>
                </label>
                <label>
                  Maintenance
                  <input type="range" min="0.3" max="3.5" step="0.1" value={portfolio.maintenancePct} onChange={(e) => setPortfolio({ ...portfolio, maintenancePct: Number(e.target.value) })} />
                  <span>{portfolio.maintenancePct}% of property value</span>
                </label>
                <label>
                  Appreciation
                  <input type="range" min="0" max="12" step="0.5" value={portfolio.appreciationPct} onChange={(e) => setPortfolio({ ...portfolio, appreciationPct: Number(e.target.value) })} />
                  <span>{portfolio.appreciationPct}% yearly</span>
                </label>
                <label>
                  Monthly Rent Override
                  <input
                    type="number"
                    placeholder={portfolioMetrics ? String(portfolioMetrics.defaultMonthlyRent) : 'Auto'}
                    value={portfolio.monthlyRent}
                    onChange={(e) => setPortfolio({ ...portfolio, monthlyRent: e.target.value })}
                  />
                  <span>{portfolioMetrics ? `Auto estimate: INR ${portfolioMetrics.defaultMonthlyRent.toLocaleString('en-IN')}` : 'Auto estimate available after load'}</span>
                </label>
              </div>
              {portfolioMetrics ? (
                <div className="portfolio-metrics">
                  <article>
                    <span>Gross Rental Yield</span>
                    <strong>{portfolioMetrics.grossYield.toFixed(2)}%</strong>
                  </article>
                  <article>
                    <span>Net Rental Yield</span>
                    <strong>{portfolioMetrics.netYield.toFixed(2)}%</strong>
                  </article>
                  <article>
                    <span>Monthly EMI</span>
                    <strong>INR {Math.round(portfolioMetrics.emi).toLocaleString('en-IN')}</strong>
                  </article>
                  <article>
                    <span>Annual Cash Flow</span>
                    <strong className={portfolioMetrics.annualCashFlow >= 0 ? 'status-ok' : 'status-bad'}>
                      INR {Math.round(portfolioMetrics.annualCashFlow).toLocaleString('en-IN')}
                    </strong>
                  </article>
                  <article>
                    <span>5-Year ROI</span>
                    <strong>{portfolioMetrics.roi5y.toFixed(1)}%</strong>
                  </article>
                  <article>
                    <span>Payback Timeline</span>
                    <strong>{portfolioMetrics.paybackYears ? `${portfolioMetrics.paybackYears.toFixed(1)} years` : 'Not positive cashflow'}</strong>
                  </article>
                </div>
              ) : null}
              <div className="snapshot-box">
                <h4>Scenario Snapshots</h4>
                <div className="snapshot-inputs">
                  <input
                    value={snapshotName}
                    onChange={(e) => setSnapshotName(e.target.value)}
                    placeholder="Scenario name (optional)"
                  />
                  <button className="btn primary" onClick={saveCurrentSnapshot}>Save Snapshot</button>
                </div>
                {propertySnapshots.length > 0 ? (
                  <div className="snapshot-list">
                    {propertySnapshots.slice().reverse().map((snapshot) => (
                      <article key={snapshot.id}>
                        <div>
                          <strong>{snapshot.name}</strong>
                          <p>{new Date(snapshot.createdAt).toLocaleString()}</p>
                          <p>
                            Yield {snapshot.metrics.netYield}% | ROI {snapshot.metrics.roi5y}% | Cashflow INR {snapshot.metrics.annualCashFlow.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <button className="btn danger" onClick={() => onDeletePortfolioScenario(propertyId, snapshot.id)}>Delete</button>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p>No snapshots saved yet.</p>
                )}
              </div>
            </section>
          </div>
        </article>
        <aside className="panel detail-side">
          <h3>Interested in this property?</h3>
          <p>Connect with the listing owner and schedule a site visit.</p>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => onView(property.id)}>Track View</button>
            <button className="btn ghost" onClick={() => onTogglePortfolioWatch(property.id)}>
              {isInPortfolioWatch ? 'Remove from Portfolio' : 'Add to Portfolio'}
            </button>
            {isAuthenticated && user?.role === 'buyer' ? (
              favoriteIds.has(property.id) ? (
                <button className="btn secondary" onClick={() => onFavoriteRemove(property.id)}>Remove Favorite</button>
              ) : (
                <button className="btn primary" onClick={() => onFavoriteAdd(property.id)}>Add Favorite</button>
              )
            ) : (
              <Link className="btn ghost" to="/auth">Login to Favorite</Link>
            )}
            <Link className="btn ghost" to="/contact">Send Inquiry</Link>
            <button className="btn ghost" onClick={downloadInvestorPdf}>Download Investor PDF</button>
            <Link className="btn ghost" to="/listings">Back to Listings</Link>
          </div>
          <h4>Amenities</h4>
          <ul>
            {(property.amenities || []).map((amenity) => <li key={amenity}>{amenity}</li>)}
          </ul>
          <div className="map-wrap">
            <h4>Location Map</h4>
            <iframe
              title="property-location-map"
              src={`https://www.google.com/maps?q=${mapQuery}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </aside>
      </section>
      {showRecommendationModal ? (
        <div className="reco-modal-backdrop" onClick={() => setShowRecommendationModal(false)}>
          <section className="reco-modal panel" onClick={(event) => event.stopPropagation()}>
            <div className="reco-modal-head">
              <div>
                <p className="eyebrow">Recommendation Intelligence</p>
                <h3>Why this property was recommended</h3>
              </div>
              <button className="btn ghost" onClick={() => setShowRecommendationModal(false)}>Close</button>
            </div>
            <article className="reco-modal-overall">
              <span>S&amp;D Smart Score</span>
              <strong>{recommendationBreakdown.score}/100</strong>
            </article>
            <div className="reco-factor-grid">
              {recommendationBreakdown.factors.map((factor) => (
                <article key={factor.name} className="reco-factor-card">
                  <header>
                    <strong>{factor.name}</strong>
                    <span>{factor.score}/100</span>
                  </header>
                  <div className="reco-factor-track">
                    <div className="reco-factor-fill" style={{ width: `${factor.score}%` }} />
                  </div>
                  <p>{factor.detail}</p>
                  <small>Weight: {factor.weight}%</small>
                </article>
              ))}
            </div>
            <div className="reco-reasons">
              {recommendationBreakdown.reasons.map((reason) => (
                <span key={reason} className="smart-reason-chip">{reason}</span>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function FloorPlanCard({ property, mode = '2d' }) {
  const width = Math.max(320, Math.min(520, Math.round((property.areaSqft || 900) / 2)));
  const living = Math.round(width * 0.4);
  const beds = Math.max(1, Number(property.bedrooms || 1));
  const bedWidth = Math.round((width * 0.52) / beds);

  return (
    <div className={`floor-plan-card ${mode === '3d' ? 'mode-3d' : 'mode-2d'}`}>
      <svg viewBox="0 0 560 320" role="img" aria-label="Estimated floor plan">
        <rect x="8" y="8" width="544" height="304" className="fp-wall" />
        <rect x="18" y="18" width={living} height="130" className="fp-room living" />
        <text x="28" y="48">Living</text>
        <rect x="18" y="158" width="140" height="144" className="fp-room kitchen" />
        <text x="28" y="188">Kitchen</text>
        {Array.from({ length: beds }).map((_, index) => (
          <g key={`bed-${index}`}>
            <rect
              x={170 + index * bedWidth}
              y="18"
              width={Math.max(90, bedWidth - 10)}
              height="140"
              className="fp-room bedroom"
            />
            <text x={180 + index * bedWidth} y="48">{`Bed ${index + 1}`}</text>
          </g>
        ))}
        <rect x="170" y="168" width="120" height="134" className="fp-room bath" />
        <text x="180" y="198">Bath</text>
        <rect x="300" y="168" width="242" height="134" className="fp-room util" />
        <text x="310" y="198">Utility / Flex</text>
      </svg>
      <div className="fp-meta">
        <span>{property.bedrooms} BHK</span>
        <span>{property.bathrooms} Bath</span>
        <span>{property.areaSqft} sqft</span>
      </div>
    </div>
  );
}

function MiniRoomPlan({ room, layout }) {
  if (!room) return null;
  return (
    <div className="mini-plan-card">
      <div className="mini-plan-head">
        <strong>Room Floor Plan</strong>
        <span>{room.label}</span>
      </div>
      <div className="mini-plan-stage">
        {(layout || []).slice(0, 10).map((item) => (
          <div
            key={item.id}
            className="mini-plan-item"
            style={{
              left: `${item.xPct}%`,
              top: `${item.yPct}%`,
              width: `${item.widthPct || 18}%`,
              height: `${item.heightPct || 11}%`,
              transform: `translate(-50%, -50%) rotate(${item.rotationDeg || 0}deg)`,
            }}
            title={item.name}
          >
            {item.name}
          </div>
        ))}
        {layout.length === 0 ? <p className="mini-plan-empty">Add furniture to visualize this room plan.</p> : null}
      </div>
    </div>
  );
}

function MiniRoomRender({ room, layout, decorTheme }) {
  if (!room) return null;
  return (
    <div className="mini-render-card">
      <div className="mini-render-head">
        <strong>3D Home Render (Lite)</strong>
        <span>{decorTheme?.name || 'Theme'}</span>
      </div>
      <div className="mini-render-stage">
        <div className="mini-render-floor" />
        {(layout || []).slice(0, 8).map((item) => (
          <div
            key={item.id}
            className="mini-render-item"
            style={{
              left: `${item.xPct}%`,
              top: `${item.yPct}%`,
              width: `${Math.max(8, Number(item.widthPct || 18) * 0.62)}%`,
              height: `${Math.max(6, Number(item.heightPct || 11) * 0.62)}%`,
              transform: `translate(-50%, -50%) rotateX(56deg) rotateZ(${item.rotationDeg || 0}deg)`,
              background: decorTheme?.accent || '#cfa36a',
            }}
            title={item.name}
          />
        ))}
      </div>
    </div>
  );
}


export default PropertyDetailPage;
