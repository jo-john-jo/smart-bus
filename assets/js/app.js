/* ==========================================================================
   SMART BUS TICKETING SYSTEM — MODERN REDESIGN
   ========================================================================== */

// --- Audio Feedback (Web Audio API Synthesizer) ---
function playTone(type) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.15); // G5
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } else if (type === 'beep') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch (e) {
    // Audio context may require prior user interaction
  }
}

// --- Data & Constants (loaded from the MySQL database through index.php -> window.SB_BOOT) ---
const CITIES = SB_BOOT.cities;

const CITY_DISTANCE_FROM_ADDIS = SB_BOOT.cityDistance;

const CITY_WEATHER = SB_BOOT.cityWeather;

function getRouteDistanceKm(from, to) {
  if (from === to) return 0;
  const a = CITY_DISTANCE_FROM_ADDIS[from] ?? 120;
  const b = CITY_DISTANCE_FROM_ADDIS[to] ?? 120;
  if (from === 'Addis Ababa') return b;
  if (to === 'Addis Ababa') return a;
  // If both are outside Addis, compute triangular path or average direct route
  return Math.round((a + b) * 0.85);
}

function addHoursToTime(timeStr, hoursToAdd) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec((timeStr || '06:00 AM').trim());
  if (!match) return timeStr;
  let [, h, m, period] = match;
  h = parseInt(h, 10) % 12;
  if (/pm/i.test(period)) h += 12;
  const startMinutes = h * 60 + parseInt(m, 10);
  const totalMinutes = Math.round(startMinutes + hoursToAdd * 60);
  const normalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  let outH = Math.floor(normalized / 60);
  const outM = normalized % 60;
  const outPeriod = outH >= 12 ? 'PM' : 'AM';
  outH = outH % 12;
  if (outH === 0) outH = 12;
  return `${String(outH).padStart(2, '0')}:${String(outM).padStart(2, '0')} ${outPeriod}`;
}

function formatHours(hours) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  const isAm = typeof state !== 'undefined' && state && state.lang === 'am';
  if (isAm) return m === 0 ? `${h} ሰዓት` : `${h} ሰዓት ${m} ደቂቃ`;
  return m === 0 ? `${h} hrs` : `${h}h ${m}m`;
}

// --- Bus Class Tiers ---
const BUS_CLASSES = SB_BOOT.busClasses;

// --- Bus Fleet ---
const BUS_FLEET = SB_BOOT.fleet;

const INITIAL_BOOKED_SEATS = SB_BOOT.reservedSeats;
const TOTAL_SEATS = 24;

// --- Travel Extras (Add-ons) ---
const TRAVEL_EXTRAS = SB_BOOT.travelExtras;

// --- Promo Codes ---
const PROMO_CODES = SB_BOOT.promoCodes;

// --- Payment Gateways ---
const PAYMENT_METHODS = SB_BOOT.paymentMethods;

// --- Booking policy (from the database settings) ---
const POLICY = Object.assign({ holdMinutes: 30, refundPercent: 90 }, SB_BOOT.policy || {});

// --- Multi-Language Dictionary (English & Amharic) ---
const I18N = {
  en: {
    brandName: 'Smart Bus',
    tagline: 'Next-Gen Intercity Transit',
    bookTab: 'Book Ticket',
    trackerTab: 'Live Bus Radar',
    verifyTab: 'Conductor Inspector',
    analyticsTab: 'Operator Status',
    step1Title: 'Trip Itinerary',
    step1Sub: 'Select intercity origins, destinations, and trip mode',
    step2Title: 'Bus Quality Tier',
    step2Sub: 'Choose your level of luxury, legroom, speed, and onboard amenities',
    step3Title: 'Seat Selection',
    step3Sub: 'Tap a free seat on the map. Tap it again to remove it',
    step4Title: 'Passenger Info',
    step4Sub: 'Tell us who travels, the passenger type and group size',
    step5Title: 'Extras & Review',
    step5Sub: 'Baggage, insurance, promo code and full fare breakdown',
    step6Title: 'Payment & Buy',
    step6Sub: 'Choose a payment method, check the total and buy the ticket',
    oneWay: 'One-Way',
    roundTrip: 'Round-Trip (10% Off)',
    fromCity: 'Departure City',
    toCity: 'Destination City',
    travelDate: 'Travel Date',
    returnDate: 'Return Date',
    returnDiscountNote: 'Return Date (10% Discount) *',
    passengers: 'Passengers',
    totalFare: 'Total To Pay',
    generateTicketBtn: 'Confirm & Issue Digital Boarding Pass',
    printTicket: 'Print Boarding Pass',
    boardingPassBtn: 'Boarding Pass',
    addToCalendar: 'Add to Calendar',
    shareTicket: 'Share Ticket',
    taxInvoice: 'Tax Invoice (VAT)',
    bookAnother: 'Book Another Journey',
    navBuy: 'Buy Tickets',
    navSchedule: 'Schedule',
    navTrips: 'Trips',
    navVehicles: 'Vehicles',
    navNewShort: 'Back',
    navBookShort: 'Book',
    navRadarShort: 'GPS Radar',
    navInspectorShort: 'Inspector',
    navOperatorShort: 'Operator',
    navAdminShort: 'Admin',
    yourLocation: 'Your Location',
    buyNow: 'Buy Now',
    legSold: 'Sold',
    legBooked: 'Booked',
    legSelected: 'Selected',
    legAvailable: 'Available',
    yourSeats: 'Your Seats',
    seatClass: 'Seat Class',
    startPoint: 'Starting Point',
    destination: 'Destination',
    departureTime: 'Departure Time',
    arrivalTime: 'Arrival Time',
    seatsAvail: 'Total Seats Available',
    trending: 'Related Trending Searches',
    settingsLabel: 'Settings',
    languageLabel: 'Language',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    liveLabel: 'Live',
    adminPanel: 'Admin Panel',
    sessionExpiresIn: 'Session expires in',
    newBooking: 'New booking',
    swapLabel: 'Swap',
    prevTier: 'Previous bus tier',
    nextTier: 'Next bus tier',
    departureGate: 'Main Terminal',
    seatsShort: 'seats free',
    serviceHighlights: 'Service highlights',
    instantTicket: 'Instant e-ticket & QR boarding',
    today: 'Today',
    tomorrow: 'Tomorrow',
    plus2Days: '+2 Days',
    estCorridor: 'Estimated Transit Corridor',
    forecastLabel: 'Forecast',
    perSeat: 'ETB / seat',
    selectedBadge: 'SELECTED',
    tripsWord: 'trips',
    tripDuration: 'Trip Duration',
    capacityLabel: 'Capacity',
    tierLoading: 'Loading available buses…',
    tierUnavailable: 'No bus on this date',
    tierNoTrips: 'No bus is available on this route and date. Choose another date or route.',
    tierSelectPrompt: 'Choose a bus quality tier above to view assigned coach, driver, and departure time.',
    certifiedDriver: 'Certified Driver',
    reclinersLabel: 'Recliners',
    regPlate: 'Registration Plate',
    restroomOnboard: 'Restroom onboard',
    luggageRear: 'Luggage compartment (rear)',
    farePerSeat: 'Fare per seat (ETB)',
    extrasProtection: 'Extras & protection (ETB)',
    totalDiscount: 'Total discount (ETB)',
    numSeats: 'Number of seats',
    promoPlaceholder: 'Promo code',
    applyBtn: 'Apply',
    tryPromos: 'Try:',
    sslBadge: 'Manual payment review',
    instantQr: 'QR after confirmation',
    fullNameLabel: 'Full Passenger Legal Name *',
    phoneLabel: 'Primary Phone Number *',
    emailLabel: 'Email for Digital Pass PDF (Optional)',
    emergencyLabel: 'Emergency Contact Phone (Optional)',
    genderLabel: 'Gender Preference (Seat Pairing)',
    genderNone: 'Prefer not to say',
    genderFemale: 'Female',
    genderMale: 'Male',
    partyLabel: 'Group / Family Booking',
    partySolo: 'Just me',
    partyCouple: 'Couple (2)',
    partyFamily: 'Family with children',
    partyGroup: 'Group (4 or more)',
    passengerTypeLabel: 'Passenger Type',
    ptypeAdult: 'Adult',
    ptypeChild: 'Child (2-11 years)',
    ptypeStudent: 'Student',
    ptypeSenior: 'Senior (60+)',
    ptypeInfant: 'Infant (under 2)',
    travellersLabel: 'Number of travellers',
    groupNote: 'One ticket holds all seats. The type below applies to the lead passenger.',
    reviewHeading: 'Trip Review',
    seatSummary: 'Seat summary',
    seatWord: 'Seat',
    removeSeatAria: 'Remove seat',
    seatPhotoAlt: 'Modern 2+2 coach interior seats',
    filterSeatsAria: 'Filter seats by status',
    seatViewModeAria: 'Seat layout view mode',
    driverSeatAria: 'Driver seat position',
    continueHint: 'Next: add passenger details',
    mealLabel: 'Onboard Complimentary Meal Pack',
    assistanceLabel: 'Special Terminal Assistance Request',
    extrasHeading: 'Recommended Travel Extras & Protection',
    officialAccount: 'Official Pay-In Account',
    copyBtn: 'Copy',
    transferInfo: 'Transfer the fare with your mobile banking app or USSD. Your booking stays pending until staff confirm the payment.',
    checkFieldsTitle: 'Please Check Required Fields',
    bookingConfirmedTitle: 'Booking Submitted — Payment Pending',
    bookingConfirmedSub: 'Your seat is reserved. Show this pass after staff confirm your payment.',
    playAnnouncement: 'Play Gate Announcement',
    stopAnnouncement: 'Stop Announcement',
    boardingPassTab: 'Boarding Pass',
    luggageTagsTab: 'Luggage Tags',
    myTicketsTitle: 'My Booked Digital Passes',
    myTicketsSub: 'All authenticated tickets issued on this browser session are saved securely',
    exportBackup: 'Export Backup',
    clearHistory: 'Clear History',
    searchHistoryPlaceholder: 'Search by passenger name, ticket ID, phone, or route...',
    filterStatusAll: 'ALL',
    statusConfirmed: 'CONFIRMED',
    statusBoarded: 'BOARDED',
    statusCancelled: 'CANCELLED',
    statusPendingPayment: 'PENDING PAYMENT',
    noBookingsTitle: 'No Bookings Found',
    noBookingsSub: 'You have not booked any bus tickets on this browser session yet. Start by planning your journey in the "Book Ticket" tab!',
    bookFirstBtn: 'Book Your First Ticket',
    totalFareLabel: 'Total Fare',
    liveRadarTitle: 'Live Intercity GPS Bus Radar',
    liveRadarSub: 'Real-time satellite GPS tracking of express coaches across Ethiopian national highways',
    telemetryActive: 'Telemetry Active',
    paGateCall: 'PA Terminal Gate Call',
    busHorn: 'Bus Horn',
    cruisingSpeed: 'Cruising Speed',
    routeProgress: 'Route Progress',
    remainingDist: 'Remaining Distance',
    cabinAc: 'Cabin AC Temp',
    altitudeElev: 'Altitude Elevation',
    wifiSat: 'Wi-Fi Satellite',
    fleetActiveBtn: 'Active Fleet',
    fleetFidsBtn: 'Departures FIDS Board',
    fleetMatrixBtn: 'Distance & Fares',
    fleetHeading: 'Active Intercity Fleet & Specifications',
    fleetSub: 'Maintained to European safety standards with regular telemetry tracking across Ethiopia',
    inspectorTitle: 'Conductor Ticket Inspector',
    inspectorSub: 'Validate boarding pass references & manage passenger check-in',
    simScannerBtn: 'Simulated QR Scanner',
    enterTicketId: 'Enter Passenger Ticket Reference ID',
    verifyTicketBtn: 'Verify Ticket',
    markBoarded: 'Mark Passenger as Boarded',
    undoBoarding: 'Undo Boarding',
    statsGrossRev: 'Total Gross Revenue',
    statsBookings: 'Total Bookings',
    statsRiders: 'Passengers Transported',
    statsFleetOnRoad: 'Fleet On Road',
    transitControlTitle: 'Transit Control System',
    transitControlSub: 'Manage station dispatch and review booking data exports',
    exportJsonDb: 'Export JSON Database',
    sessionClosedTitle: 'Session Closed (2:30 Timeout)',
    sessionClosedSub: 'For your security, your session was automatically closed after 2 minutes 30 seconds of inactivity.',
    sessionWarnTitle: 'Your session will expire soon',
    sessionWarnBefore: 'Your session will expire in',
    sessionWarnAfter: 'seconds.',
    sessionWarnNote: 'Click “Keep me logged in”, or press any key, to continue.',
    sessionWarnBtn: 'Keep me logged in',
    sessionBlockedTitle: 'Security Notice — Session Blocked',
    sessionBlockedSub: 'Copied session URLs cannot be reused in another browser. Start a clean session on this browser.',
    startNewSession: 'Start New Session',
    footerTitle: 'Smart Bus Ticketing System',
    footerTag1: 'Digital Boarding Pass',
    footerTag2: 'QR Verification',
    footerTag3: 'Multi-Bank Checkout',
    acBadge: 'AC',
    nonAcBadge: 'Non AC',
    bookingSteps: 'Booking steps',
    stepShortRoute: 'Route & date',
    stepShortTier: 'Bus tier',
    stepShortSeats: 'Seats',
    stepShortPassenger: 'Passenger',
    stepShortExtras: 'Extras',
    stepShortPay: 'Payment',
    statusExpired: 'EXPIRED',
    bookingReference: 'Booking reference',
    paymentReferenceLabel: 'Payment reference / transaction number',
    paymentReferenceHint: 'Payment staff check this reference before they confirm your payment.',
    heroEyebrow: '14 Ethiopian Cities · Instant Digital Boarding Pass',
    heroTitle: 'Book your next intercity seat in under a minute.',
    heroSub: 'Choose from Economy to VIP Presidential coaches with live seat selection, flexible extras, and Telebirr or bank checkout.',
    heroImageAlt: 'Scenic Ethiopian highland highway curving through misty green hills',
    staffOnlyBoarding: 'Only authorized boarding staff can mark passengers as boarded.',
    policyTitle: 'Cancellation policy',
    policyLine1: 'Cancel before departure: confirmed payments get 90% back (10% station fee).',
    policyLine2: 'Unpaid bookings expire after 30 minutes. The seats are released automatically.',
    policyLine3: 'Boarded tickets cannot be cancelled online.',
    confirmedTitle: 'Booking Confirmed',
    confirmedSub: 'Your payment is confirmed. Show this booking reference at the gate.',
    expiredTitle: 'Booking Expired',
    expiredSub: 'The unpaid booking was cancelled and its seats were released. Please book again.'
  },
  am: {
    brandName: 'ስማርት ባስ',
    tagline: 'ዘመናዊ የከተማ መካከል አውቶቡስ የጉዞና ቲኬት ሥርዓት',
    bookTab: 'ቲኬት ይግዙ',
    trackerTab: 'የቀጥታ አውቶቡስ ክትትል',
    verifyTab: 'የቲኬት ቁጥጥር',
    analyticsTab: 'የአገልግሎት አስተዳደር ማጠቃለያ',
    step1Title: 'የጉዞ መስመርና ቀን',
    step1Sub: 'የመነሻና የመድረሻ ከተማ፣ የጉዞ ቀንና የጉዞ ዓይነት ይምረጡ',
    step2Title: 'የአውቶቡስ ጥራት ደረጃ',
    step2Sub: 'የቅንጦት ደረጃ፣ የእግር ክፍተት፣ ፍጥነትና በአውቶቡስ ውስጥ ያሉ አገልግሎቶችን ይምረጡ',
    step3Title: 'የመቀመጫ ምርጫ',
    step3Sub: 'ነጻ መቀመጫ ይጫኑ። ለመሰረዝ እንደገና ይጫኑት',
    step4Title: 'የተሳፋሪ መረጃ',
    step4Sub: 'የተሳፋሪውን ስም፣ የስልክ ቁጥር፣ የተሳፋሪ ዓይነትና የቡድን ብዛት ያስገቡ',
    step5Title: 'ተጨማሪ አገልግሎቶችና ማጠቃለያ',
    step5Sub: 'የሻንጣ አገልግሎት፣ የመድን ሽፋን፣ የቅናሽ ኮድና ሙሉ የዋጋ ስሌት',
    step6Title: 'ክፍያና ማጠናቀቂያ',
    step6Sub: 'የክፍያ ዘዴ ይምረጡ፣ ጠቅላላ ዋጋውን ያረጋግጡና ቲኬቱን ይግዙ',
    oneWay: 'አንድ መንገድ',
    roundTrip: 'መመላለሻ (10% ቅናሽ)',
    fromCity: 'የመነሻ ከተማ',
    toCity: 'የመድረሻ ከተማ',
    travelDate: 'የጉዞ ቀን',
    returnDate: 'የመመለሻ ቀን',
    returnDiscountNote: 'የመመለሻ ቀን (10% ቅናሽ) *',
    passengers: 'ተሳፋሪዎች',
    totalFare: 'ጠቅላላ ክፍያ',
    generateTicketBtn: 'ያረጋግጡና የመሳፈሪያ ፓስ ያውጡ',
    printTicket: 'የመሳፈሪያ ፓስ ያትሙ',
    boardingPassBtn: 'የመሳፈሪያ ፓስ',
    addToCalendar: 'ወደ ካላንደር ያክሉ',
    shareTicket: 'ቲኬቱን ያጋሩ',
    taxInvoice: 'የታክስ ደረሰኝ (ተ.እ.ታ)',
    bookAnother: 'ሌላ ጉዞ ይያዙ',
    navBuy: 'ቲኬት ይግዙ',
    navSchedule: 'የጊዜ ሰሌዳ',
    navTrips: 'ጉዞዎቼ',
    navVehicles: 'አውቶቡሶች',
    navNewShort: 'ተመለስ',
    navBookShort: 'ቲኬት',
    navRadarShort: 'ጂፒኤስ ክትትል',
    navInspectorShort: 'ቁጥጥር',
    navOperatorShort: 'ክትትል',
    navAdminShort: 'አስተዳደር',
    yourLocation: 'የሚገኙበት ከተማ',
    buyNow: 'አሁን ይግዙ',
    legSold: 'ተሽጧል',
    legBooked: 'ተይዟል',
    legSelected: 'ተመርጧል',
    legAvailable: 'ነጻ',
    yourSeats: 'የእርስዎ መቀመጫዎች',
    seatClass: 'የመቀመጫ ደረጃ',
    startPoint: 'መነሻ',
    destination: 'መድረሻ',
    departureTime: 'የመነሻ ሰዓት',
    arrivalTime: 'የመድረሻ ሰዓት',
    seatsAvail: 'ነጻ መቀመጫዎች',
    trending: 'ተወዳጅ ፍለጋዎች',
    settingsLabel: 'ቅንብሮች',
    languageLabel: 'ቋንቋ',
    lightMode: 'ቀላል ገጽታ',
    darkMode: 'ጨለማ ገጽታ',
    liveLabel: 'ቀጥታ',
    adminPanel: 'የአስተዳደር ፓነል',
    sessionExpiresIn: 'ክፍለ ጊዜው የሚያበቃበት ጊዜ',
    newBooking: 'አዲስ ቦታ ማስያዝ',
    swapLabel: 'ተቀያይር',
    prevTier: 'የቀዳሚው የአውቶቡስ ደረጃ',
    nextTier: 'የሚቀጥለው የአውቶቡስ ደረጃ',
    departureGate: 'ዋና ተርሚናል',
    seatsShort: 'ነጻ መቀመጫዎች',
    serviceHighlights: 'የአገልግሎት ጠቀሜታዎች',
    instantTicket: 'ፈጣን ኢ-ቲኬት እና የQR መሳፈሪያ',
    today: 'ዛሬ',
    tomorrow: 'ነገ',
    plus2Days: '+2 ቀን',
    estCorridor: 'የጉዞ መስመር ግምት',
    forecastLabel: 'የአየር ሁኔታ ትንበያ',
    perSeat: 'ብር / መቀመጫ',
    selectedBadge: 'የተመረጠ',
    tripsWord: 'ጉዞዎች',
    tripDuration: 'የጉዞ ቆይታ',
    capacityLabel: 'አቅም',
    tierLoading: 'ያሉትን አውቶቡሶች በመጫን ላይ…',
    tierUnavailable: 'በዚህ ቀን አውቶቡስ የለም',
    tierNoTrips: 'በዚህ መስመርና ቀን የሚገኝ አውቶቡስ የለም። እባክዎ ሌላ ቀን ወይም መስመር ይምረጡ።',
    tierSelectPrompt: 'የተመደበውን አውቶቡስ፣ ሾፌር እና የመነሻ ሰዓት ለማየት ከላይ የአገልግሎት ደረጃ ይምረጡ።',
    certifiedDriver: 'ብቃቱ የተረጋገጠ ሹፌር',
    reclinersLabel: 'የምቾት መቀመጫዎች',
    regPlate: 'የሰሌዳ ቁጥር',
    restroomOnboard: 'በአውቶቡሱ ውስጥ መጸዳጃ ቤት',
    luggageRear: 'የሻንጣ ማስቀመጫ (ከጀርባ)',
    farePerSeat: 'የአንድ መቀመጫ ዋጋ (ብር)',
    extrasProtection: 'ተጨማሪ አገልግሎቶችና የመድን ሽፋን (ብር)',
    totalDiscount: 'ጠቅላላ ቅናሽ (ብር)',
    numSeats: 'የመቀመጫዎች ብዛት',
    promoPlaceholder: 'የቅናሽ ኮድ',
    applyBtn: 'ተግብር',
    tryPromos: 'ይሞክሩ፦',
    sslBadge: 'ክፍያው በሰራተኛ ይረጋገጣል',
    instantQr: 'ከማረጋገጫ በኋላ የQR ፓስ',
    fullNameLabel: 'የተሳፋሪው ሙሉ ስም *',
    phoneLabel: 'ዋና ስልክ ቁጥር *',
    emailLabel: 'ኢሜይል ለPDF ቲኬት (አማራጭ)',
    emergencyLabel: 'የአደጋ ጊዜ ተገናኝ ስልክ (አማራጭ)',
    genderLabel: 'የጾታ ምርጫ (ለመቀመጫ አደራደር)',
    genderNone: 'መግለጽ አልፈልግም',
    genderFemale: 'ሴት',
    genderMale: 'ወንድ',
    partyLabel: 'የቡድን / የቤተሰብ ቦታ ማስያዝ',
    partySolo: 'እኔ ብቻ',
    partyCouple: 'ሁለት ሰዎች',
    partyFamily: 'ከልጆች ጋር ያለ ቤተሰብ',
    partyGroup: 'ቡድን (ከ4 ሰዎች ጀምሮ)',
    passengerTypeLabel: 'የተሳፋሪ ዓይነት',
    ptypeAdult: 'አዋቂ',
    ptypeChild: 'ልጅ (2-11 ዓመት)',
    ptypeStudent: 'ተማሪ',
    ptypeSenior: 'አረጋዊ (ከ60 ዓመት በላይ)',
    ptypeInfant: 'ሕፃን (ከ2 ዓመት በታች)',
    travellersLabel: 'የተሳፋሪዎች ብዛት',
    groupNote: 'አንድ ቲኬት ሁሉንም መቀመጫዎች ይይዛል። ከታች ያለው ዓይነት ለዋናው ተሳፋሪ ይተገበራል።',
    reviewHeading: 'የጉዞ ማጠቃለያ',
    seatSummary: 'የመቀመጫ ማጠቃለያ',
    seatWord: 'መቀመጫ',
    removeSeatAria: 'መቀመጫ አስወግድ',
    seatPhotoAlt: 'ዘመናዊ 2+2 የአውቶቡስ ውስጠኛ መቀመጫዎች',
    filterSeatsAria: 'በሁኔታ መቀመጫዎችን አጣራ',
    seatViewModeAria: 'የመቀመጫ አቀማመጥ እይታ',
    driverSeatAria: 'የአሽከርካሪ መቀመጫ ቦታ',
    continueHint: 'ቀጣይ፦ የተሳፋሪ መረጃ ይሙሉ',
    mealLabel: 'በጉዞ ወቅት ነጻ ምግብና መጠጥ',
    assistanceLabel: 'ልዩ የመድረሻ እርዳታ ጥያቄ',
    extrasHeading: 'የሚመከሩ ተጨማሪ አገልግሎቶችና የመድን ሽፋን',
    officialAccount: 'ይፋዊ የክፍያ ሂሳብ ቁጥር',
    copyBtn: 'ቅዳ',
    transferInfo: 'ክፍያውን በሞባይል ባንኪንግ ወይም በUSSD ያስተላልፉ። ሰራተኞቻችን ክፍያውን እስኪያረጋግጡ ድረስ ቦታ ማስያዝዎ በመጠባበቅ ላይ ይቆያል።',
    checkFieldsTitle: 'እባክዎ አስፈላጊ መረጃዎችን ያሟሉ',
    bookingConfirmedTitle: 'ቦታ ማስያዝ ተመዝግቧል — ክፍያ በመጠባበቅ ላይ',
    bookingConfirmedSub: 'መቀመጫዎ ተይዟል። ሰራተኞቻችን ክፍያውን ካረጋገጡ በኋላ ይህን ፓስ ያሳዩ።',
    playAnnouncement: 'የመሳፈሪያ ጥሪ ማስታወቂያ ያጫውቱ',
    stopAnnouncement: 'ማስታወቂያውን አቁም',
    boardingPassTab: 'የመሳፈሪያ ፓስ',
    luggageTagsTab: 'የሻንጣ መለያዎች',
    myTicketsTitle: 'የተገዙ ዲጂታል ቲኬቶች',
    myTicketsSub: 'በዚህ አሳሽ የተገዙ ቲኬቶች በደህንነት ተመዝግበዋል',
    exportBackup: 'ምትኬ አውርድ',
    clearHistory: 'ታሪክ አጥፋ',
    searchHistoryPlaceholder: 'በተሳፋሪ ስም፣ በቲኬት ቁጥር፣ በስልክ ቁጥር ወይም በከተማ ይፈልጉ...',
    filterStatusAll: 'ሁሉም',
    statusConfirmed: 'ተረጋግጧል',
    statusBoarded: 'ተሳፍሯል',
    statusCancelled: 'ተሰርዟል',
    statusPendingPayment: 'ክፍያ በመጠባበቅ ላይ',
    noBookingsTitle: 'ምንም ቲኬት አልተገኘም',
    noBookingsSub: 'እስካሁን በዚህ አሳሽ ምንም ቲኬት አልገዙም። ጉዞዎን ለመጀመር "ቲኬት ይግዙ" የሚለውን ይጫኑ።',
    bookFirstBtn: 'የመጀመሪያ ቲኬትዎን ይግዙ',
    totalFareLabel: 'ጠቅላላ ክፍያ',
    liveRadarTitle: 'የቀጥታ የአውቶቡስ ጂፒኤስ ክትትል',
    liveRadarSub: 'በኢትዮጵያ ዋና ዋና አውራ ጎዳናዎች ላይ የሚጓዙ አውቶቡሶችን በቀጥታ ይከታተሉ',
    telemetryActive: 'የክትትል መረጃ ነቅቷል',
    paGateCall: 'የመሳፈሪያ ጌት ጥሪ',
    busHorn: 'የአውቶቡስ ክላክስ',
    cruisingSpeed: 'የጉዞ ፍጥነት',
    routeProgress: 'የጉዞ ሂደት',
    remainingDist: 'የቀረው ርቀት',
    cabinAc: 'የአውቶቡስ ውስጥ ሙቀት',
    altitudeElev: 'ከፍታ (ሜትር)',
    wifiSat: 'የሳተላይት ዋይፋይ',
    fleetActiveBtn: 'ንቁ አውቶቡሶች',
    fleetFidsBtn: 'የመነሻ ሰዓት ሰሌዳ',
    fleetMatrixBtn: 'ርቀትና ዋጋ',
    fleetHeading: 'ንቁ የከተማተሻጋሪ አውቶቡሶችና መግለጫ',
    fleetSub: 'በአውሮፓ የደህንነት ደረጃዎች መሠረት የተጠበቁና በቀጥታ የሚከታተሉ አውቶቡሶች',
    inspectorTitle: 'የተሳፋሪ ቲኬት መቆጣጠሪያ',
    inspectorSub: 'የቦርዲንግ ፓስ ቁጥሮችን ያረጋግጡና መሳፈርን ይመዝግቡ',
    simScannerBtn: 'የQR ስካነር ሞክሩ',
    enterTicketId: 'የቲኬት ማጣቀሻ ቁጥር ያስገቡ',
    verifyTicketBtn: 'ቲኬት ያረጋግጡ',
    markBoarded: 'ተሳፍሯል ብለው ይመዝግቡ',
    undoBoarding: 'የመሳፈር ምዝገባን ይሰርዙ',
    statsGrossRev: 'ጠቅላላ ገቢ',
    statsBookings: 'ጠቅላላ ቲኬቶች',
    statsRiders: 'የተሳፈሩ ተሳፋሪዎች',
    statsFleetOnRoad: 'በመንገድ ላይ ያሉ አውቶቡሶች',
    transitControlTitle: 'የትራንስፖርት ቁጥጥር ሥርዓት',
    transitControlSub: 'የመነሻ መረጃን ያስተዳድሩና የቲኬት መረጃ ምትኬ ያውርዱ',
    exportJsonDb: 'የJSON መረጃ ምትኬ አውርድ',
    sessionClosedTitle: 'ክፍለ ጊዜው ተዘግቷል (2:30 የጊዜ ገደብ)',
    sessionClosedSub: 'ለደህንነትዎ ሲባል ከ2 ደቂቃ 30 ሰከንድ በላይ ምንም እንቅስቃሴ ስላልነበረ ክፍለ ጊዜው በራስ-ሰር ተዘግቷል።',
    sessionWarnTitle: 'ክፍለ ጊዜዎ በቅርቡ ያበቃል',
    sessionWarnBefore: 'ክፍለ ጊዜዎ የሚያበቃው በ',
    sessionWarnAfter: 'ሰከንድ ውስጥ ነው።',
    sessionWarnNote: 'ለመቀጠል “ክፍለ ጊዜዬን አስቀጥል” ይጫኑ ወይም ማንኛውንም ቁልፍ ይጫኑ።',
    sessionWarnBtn: 'ክፍለ ጊዜዬን አስቀጥል',
    sessionBlockedTitle: 'የደህንነት ማስጠንቀቂያ — መዳረሻ ተከልክሏል',
    sessionBlockedSub: 'የተቀዳ አድራሻ (URL) በሌላ አሳሽ መጠቀም አይቻልም። እባክዎ በዚህ አሳሽ አዲስ ክፍለ ጊዜ ይጀምሩ።',
    startNewSession: 'አዲስ ክፍለ ጊዜ ይጀምሩ',
    footerTitle: 'ስማርት ባስ የቲኬት ሥርዓት',
    footerTag1: 'ዲጂታል የመሳፈሪያ ፓስ',
    footerTag2: 'የQR ማረጋገጫ',
    footerTag3: 'ብዝሃ ባንክ ክፍያ',
    acBadge: 'AC አለው',
    nonAcBadge: 'AC የለውም',
    bookingSteps: 'የቦታ ማስያዝ ደረጃዎች',
    stepShortRoute: 'መስመርና ቀን',
    stepShortTier: 'የአውቶቡስ ደረጃ',
    stepShortSeats: 'መቀመጫ',
    stepShortPassenger: 'ተሳፋሪ',
    stepShortExtras: 'ተጨማሪ',
    stepShortPay: 'ክፍያ',
    statusExpired: 'ጊዜው አልፏል',
    bookingReference: 'የቦታ ማስያዝ ማጣቀሻ',
    paymentReferenceLabel: 'የክፍያ ማጣቀሻ / የግብይት ቁጥር',
    paymentReferenceHint: 'የክፍያ ሰራተኞች ክፍያውን ከማረጋገጣቸው በፊት ይህን ማጣቀሻ ያረጋግጣሉ።',
    heroEyebrow: '14 የኢትዮጵያ ከተሞች · ፈጣን ዲጂታል የመሳፈሪያ ፓስ',
    heroTitle: 'ቀጣይ የከተማ መሃል መቀመጫዎን ከአንድ ደቂቃ ባነሰ ጊዜ ያዙ።',
    heroSub: 'ከኢኮኖሚ እስከ ቪአይፒ ፕሬዚደንሻል አውቶቡሶች ይምረጡ — ቀጥታ የመቀመጫ ምርጫ፣ ተጨማሪ አገልግሎቶች እና በቴሌብር ወይም በባንክ ክፍያ።',
    heroImageAlt: 'በአረንጓዴ ኮረብታዎች መካከል የሚዞር የኢትዮጵያ ደጋ መንገድ',
    staffOnlyBoarding: 'ተሳፋሪዎችን ተሳፍሯል ብለው የሚመዘግቡት የተፈቀደላቸው የመሳፈሪያ ሰራተኞች ብቻ ናቸው።',
    policyTitle: 'የሰረዛ መመሪያ',
    policyLine1: 'ከመነሻ በፊት ከሰረዙ፦ የተረጋገጠ ክፍያ ያለው 90% ይመለሳል (10% የጣቢያ ክፍያ)።',
    policyLine2: 'ያልተከፈሉ ቦታ ማስያዞች ከ30 ደቂቃ በኋላ ጊዜያቸው ያበቃል። መቀመጫዎቹ በራስ-ሰር ይለቀቃሉ።',
    policyLine3: 'የተሳፈሩ ቲኬቶች በመስመር ላይ ሊሰረዙ አይችሉም።',
    confirmedTitle: 'ቦታ ማስያዝ ተረጋግጧል',
    confirmedSub: 'ክፍያዎ ተረጋግጧል። ይህን የቦታ ማስያዝ ማጣቀሻ በመግቢያው ያሳዩ።',
    expiredTitle: 'ቦታ ማስያዙ ጊዜው አልፏል',
    expiredSub: 'ያልተከፈለው ቦታ ማስያዝ ተሰርዟል፤ መቀመጫዎቹም ተለቀቀዋል። እባክዎ እንደገና ይያዙ።'
  }
};

/* ==========================================================================
   STATE MANAGEMENT
   ========================================================================== */

function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function loadStorage(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    return fallback;
  }
}

function saveStorage(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {}
}

/* ==========================================================================
   SERVER API (PHP + MySQL)  — replaces the old localStorage ticket storage
   ========================================================================== */

const SB_API_URL = 'api/tickets.php';

async function apiCall(action, payload) {
  let res;
  try {
    res = await fetch(`${SB_API_URL}?action=${encodeURIComponent(action)}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': SB_BOOT.csrf },
      body: JSON.stringify(payload || {})
    });
  } catch (netErr) {
    throw new Error('Cannot reach the server. Please check your connection and try again.');
  }
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (data && data.csrf && typeof SB_BOOT === 'object' && SB_BOOT) {
    SB_BOOT.csrf = data.csrf;
  }
  if (data && (data.sessionExpired || data.blocked)) {
    lockSessionUI(data.blocked ? 'blocked' : 'expired');
    const err = new Error(data.error || 'Session closed.');
    err.status = res.status;
    throw err;
  }
  if (!res.ok || !data || data.ok === false) {
    const err = new Error((data && data.error) || `Server error (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Seats already taken (by anybody) for the selected bus + date
function isSeatTaken(num) {
  return INITIAL_BOOKED_SEATS.includes(num) || state.takenSeats.includes(num);
}

async function refreshTakenSeats(force) {
  const busId = state.selectedBus && state.selectedBus.id;
  const date = state.route.travelDate;
  if (!busId || !date) return;
  const legs = [{ date, tripId: state.selectedTripId || null }];
  if (state.tripType === 'round-trip' && state.route.returnDate) {
    legs.push({ date: state.route.returnDate, tripId: null });
  }
  const key = busId + '|' + legs.map(l => l.date + '#' + (l.tripId || '')).join(',');
  if (!force && state.takenSeatsKey === key) return;
  try {
    const results = await Promise.all(legs.map(l => apiCall('taken_seats', { busId, date: l.date, tripId: l.tripId })));
    const seats = [...new Set(results.flatMap(r => (r.seats || []).map(Number)))];
    const changed = key !== state.takenSeatsKey || JSON.stringify(seats) !== JSON.stringify(state.takenSeats);
    state.takenSeats = seats;
    state.takenSeatsKey = key;
    if (!state.issuedTicket) {
      const clash = state.selectedSeats.filter(s => seats.includes(s));
      if (clash.length) {
        state.selectedSeats = state.selectedSeats.filter(s => !seats.includes(s));
        state.validationError = `Seat ${clash.join(', ')} is no longer available — please pick another seat.`;
      }
    }
    if (changed) render();
  } catch (e) { /* offline or not installed: keep the UI usable */ }
}

/* --------------------------------------------------------------------------
 * Trip search: bookings use the same trip records as the departures board
 * ------------------------------------------------------------------------ */

let sbTripSeq = 0;

// An active bus for a tier. `preferId` keeps a bus that is already on the trip.
function fleetBusForTier(tierKey, preferId) {
  const fleet = Array.isArray(BUS_FLEET) ? BUS_FLEET : [];
  const active = fleet.filter(b => b && b.quality === tierKey && b.operationalStatus === 'ACTIVE');
  if (!active.length) return null;
  if (preferId) {
    const prefer = active.find(b => b.id === preferId);
    if (prefer) return prefer;
  }
  return active[0];
}

function firstTierWithBus(preferKey) {
  const keys = Object.keys(BUS_CLASSES || {});
  if (preferKey && keys.includes(preferKey) && fleetBusForTier(preferKey)) return preferKey;
  return keys.find(k => fleetBusForTier(k)) || preferKey || keys[0] || '';
}

function selectTripLocal(tr, tierKey) {
  if (!tr) return;
  state.selectedTripId = tr.id;
  const requested = tierKey && BUS_CLASSES[tierKey] && fleetBusForTier(tierKey) ? tierKey : '';
  const tripTier = tr.classCode && BUS_CLASSES[tr.classCode] && fleetBusForTier(tr.classCode) ? tr.classCode : '';
  const tier = requested || tripTier || firstTierWithBus(state.busClass);
  const base = tier ? fleetBusForTier(tier, tier === tr.classCode ? tr.busId : '') : null;
  if (base) {
    if (tier) state.busClass = tier;
    state.selectedBus = Object.assign({}, base, {
      departureTime: tr.departureTime,
      baseDurationHours: tr.durationHours,
      totalSeats: Number(base.totalSeats) || Number(tr.totalSeats) || 0
    });
  }
  const tierInfo = tier ? BUS_CLASSES[tier] : null;
  state.selectedTrip = Object.assign({}, tr, {
    classCode: tier || tr.classCode || '',
    className: (tierInfo && tierInfo.type) || tr.className || '',
    busId: base ? base.id : tr.busId,
    busNumber: base ? base.busNumber : (tr.busNumber || ''),
    model: base ? base.model : (tr.model || ''),
    plateNumber: base ? base.plateNumber : (tr.plateNumber || ''),
    totalSeats: base ? (Number(base.totalSeats) || 0) : (Number(tr.totalSeats) || 0),
    driverName: base ? base.driverName : (tr.driverName || ''),
    driverAvatar: base ? base.driverAvatar : (tr.driverAvatar || ''),
    rating: base ? base.rating : (tr.rating || 0),
    tripsCompleted: base ? base.tripsCompleted : (tr.tripsCompleted || 0),
    price: (tierInfo && tierInfo.price) || tr.price || 0
  });
  const maxSeats = seatCountForBus();
  state.selectedSeats = state.selectedSeats.filter(s => s >= 1 && s <= maxSeats);
}

async function refreshTrips(force) {
  const key = [state.route.from, state.route.to, state.route.travelDate].join('|');
  if (!force && state._tripsKey === key && state.availableTrips.length) return;
  const seq = ++sbTripSeq;
  state._tripsKey = key;
  state.tripsLoading = true;
  state.tripsError = null;
  if (state.activeTab === 'book' && !state.issuedTicket) render();
  try {
    const data = await apiCall('search_trips', { from: state.route.from, to: state.route.to, date: state.route.travelDate });
    if (seq !== sbTripSeq) return;
    state.availableTrips = data.trips || [];
  } catch (err) {
    if (seq !== sbTripSeq) return;
    state.availableTrips = [];
    state.tripsError = err.message || 'Could not load trips.';
  }
  state.tripsLoading = false;
  const keep = state.selectedTripId
    ? state.availableTrips.find(tr => tr.id === state.selectedTripId && tr.bookable)
    : null;
  if (keep) {
    selectTripLocal(keep, state.busClass);
  } else {
    state.selectedTripId = null;
    state.selectedTrip = null;
  }
  if (state.activeTab === 'book' && !state.issuedTicket) render();
  refreshTakenSeats(true);
}

function handlePaymentReference(val) {
  state.paymentModal.reference = val;
}

// --- Live Intercity GPS Bus Radar: uploaded corridor data, Ethiopia highway map and simulator ---
const TRACKER_RADAR_DATA = {"landmass":[{"lon":36.2,"lat":13},{"lon":37.5,"lat":13.85},{"lon":39.4,"lat":13.95},{"lon":41.1,"lat":13.1},{"lon":42.3,"lat":11.8},{"lon":43.05,"lat":10.65},{"lon":43.5,"lat":9.2},{"lon":43.25,"lat":7.6},{"lon":41.9,"lat":6.1},{"lon":39.4,"lat":5.65},{"lon":37.2,"lat":5.65},{"lon":36.05,"lat":6.6},{"lon":36,"lat":9.5},{"lon":36.1,"lat":11.5}],"lakes":[[{"lon":37.24,"lat":12.14},{"lon":37.48,"lat":12.18},{"lon":37.59,"lat":11.94},{"lon":37.5,"lat":11.71},{"lon":37.33,"lat":11.63},{"lon":37.19,"lat":11.82}],[{"lon":38.4,"lat":7.11},{"lon":38.47,"lat":7.09},{"lon":38.46,"lat":6.97},{"lon":38.39,"lat":7}],[{"lon":37.59,"lat":6.32},{"lon":37.82,"lat":6.45},{"lon":37.9,"lat":6.2},{"lon":37.64,"lat":6.07}]],"cities":[{"id":"gondar","name":"Gondar","lon":37.47,"lat":12.6,"dx":-12,"dy":-6,"anchor":"end","primary":false},{"id":"bahir-dar","name":"Bahir Dar","lon":37.39,"lat":11.59,"dx":-14,"dy":4,"anchor":"end","primary":true},{"id":"mekelle","name":"Mekelle","lon":39.47,"lat":13.5,"dx":0,"dy":-14,"anchor":"middle","primary":false},{"id":"dessie","name":"Dessie","lon":39.63,"lat":11.13,"dx":13,"dy":4,"anchor":"start","primary":false},{"id":"addis-ababa","name":"Addis Ababa","lon":38.74,"lat":9.03,"dx":-15,"dy":-10,"anchor":"end","primary":true},{"id":"bishoftu","name":"Bishoftu","lon":38.98,"lat":8.75,"dx":-13,"dy":14,"anchor":"end","primary":false},{"id":"adama","name":"Adama","lon":39.27,"lat":8.54,"dx":13,"dy":4,"anchor":"start","primary":true},{"id":"dire-dawa","name":"Dire Dawa","lon":41.86,"lat":9.59,"dx":-6,"dy":-16,"anchor":"middle","primary":true},{"id":"harar","name":"Harar","lon":42.12,"lat":9.31,"dx":-4,"dy":21,"anchor":"middle","primary":false},{"id":"jigjiga","name":"Jigjiga","lon":42.8,"lat":9.35,"dx":12,"dy":4,"anchor":"start","primary":false},{"id":"jimma","name":"Jimma","lon":36.83,"lat":7.67,"dx":-13,"dy":5,"anchor":"end","primary":false},{"id":"shashemene","name":"Shashemene","lon":38.6,"lat":7.2,"dx":14,"dy":-5,"anchor":"start","primary":false},{"id":"hawassa","name":"Hawassa","lon":38.48,"lat":7.05,"dx":0,"dy":27,"anchor":"middle","primary":true},{"id":"arba-minch","name":"Arba Minch","lon":37.55,"lat":6.03,"dx":-12,"dy":8,"anchor":"end","primary":false}],"secondaryPaths":[{"id":"net-gondar","points":[{"lon":37.39,"lat":11.59},{"lon":37.45,"lat":12.15},{"lon":37.47,"lat":12.6}]},{"id":"net-dessie-mekelle","points":[{"lon":38.74,"lat":9.03},{"lon":39.25,"lat":9.85},{"lon":39.55,"lat":10.5},{"lon":39.63,"lat":11.13},{"lon":39.58,"lat":12.3},{"lon":39.47,"lat":13.5}]},{"id":"net-harar-jigjiga","points":[{"lon":41.86,"lat":9.59},{"lon":42.12,"lat":9.31},{"lon":42.8,"lat":9.35}]},{"id":"net-jimma","points":[{"lon":38.74,"lat":9.03},{"lon":38.05,"lat":8.54},{"lon":37.42,"lat":8.1},{"lon":36.83,"lat":7.67}]},{"id":"net-arbaminch","points":[{"lon":38.48,"lat":7.05},{"lon":38.05,"lat":6.58},{"lon":37.55,"lat":6.03}]}],"corridors":[{"id":"addis-hawassa","busCode":"BUS-102","plate":"ET-3-A48219","driver":"Getachew Lemma","busClass":"VIP Express","origin":"Addis Ababa","destination":"Hawassa","highwayLabel":"Expressway Highway","highwayShield":"A7","totalDistanceKm":275,"cruisingSpeedKmh":78,"defaultProgress":0.52,"departureTime":"06:30","etaTime":"10:15","gate":"Gate 2","cabinTempC":21.4,"elevationBaseM":1680,"elevationPeakM":2355,"wifiMbps":42,"seatsOccupied":42,"capacity":45,"stops":[{"id":"s-addis","name":"Addis Ababa","lon":38.74,"lat":9.03,"kmFromOrigin":0,"elevationM":2355,"etaLabel":"06:30","isHub":true},{"id":"s-bish","name":"Bishoftu","lon":38.98,"lat":8.75,"kmFromOrigin":47,"elevationM":1920,"etaLabel":"07:10","isHub":false},{"id":"s-adama","name":"Adama","lon":39.27,"lat":8.54,"kmFromOrigin":99,"elevationM":1712,"etaLabel":"07:55","isHub":false},{"id":"s-shash","name":"Shashemene","lon":38.6,"lat":7.2,"kmFromOrigin":251,"elevationM":1915,"etaLabel":"09:50","isHub":false},{"id":"s-haw","name":"Hawassa","lon":38.48,"lat":7.05,"kmFromOrigin":275,"elevationM":1708,"etaLabel":"10:15","isHub":true}],"pathPoints":[{"lon":38.74,"lat":9.03},{"lon":38.98,"lat":8.75},{"lon":39.27,"lat":8.54},{"lon":39.02,"lat":8.15},{"lon":38.78,"lat":7.72},{"lon":38.6,"lat":7.2},{"lon":38.48,"lat":7.05}]},{"id":"addis-bahirdar","busCode":"BUS-103","plate":"ET-3-A48224","driver":"Tesfaye Bekele","busClass":"VIP Express","origin":"Addis Ababa","destination":"Bahir Dar","highwayLabel":"Blue Nile Highway","highwayShield":"A3","totalDistanceKm":492,"cruisingSpeedKmh":72,"defaultProgress":0.44,"departureTime":"06:00","etaTime":"13:20","gate":"Gate 5","cabinTempC":20.8,"elevationBaseM":1840,"elevationPeakM":2540,"wifiMbps":36,"seatsOccupied":39,"capacity":45,"stops":[{"id":"b-addis","name":"Addis Ababa","lon":38.74,"lat":9.03,"kmFromOrigin":0,"elevationM":2355,"etaLabel":"06:00","isHub":true},{"id":"b-bd","name":"Bahir Dar","lon":37.39,"lat":11.59,"kmFromOrigin":492,"elevationM":1800,"etaLabel":"13:20","isHub":true}],"pathPoints":[{"lon":38.74,"lat":9.03},{"lon":38.45,"lat":9.52},{"lon":38.08,"lat":10.02},{"lon":37.74,"lat":10.48},{"lon":37.54,"lat":11.02},{"lon":37.39,"lat":11.59}]},{"id":"addis-diredawa","busCode":"BUS-104","plate":"ET-3-B19051","driver":"Mulugeta Assefa","busClass":"VIP Express","origin":"Addis Ababa","destination":"Dire Dawa","highwayLabel":"Eastern Expressway Corridor","highwayShield":"A1","totalDistanceKm":445,"cruisingSpeedKmh":84,"defaultProgress":0.36,"departureTime":"06:15","etaTime":"12:10","gate":"Gate 4","cabinTempC":22.1,"elevationBaseM":1210,"elevationPeakM":2355,"wifiMbps":39,"seatsOccupied":35,"capacity":45,"stops":[{"id":"d-addis","name":"Addis Ababa","lon":38.74,"lat":9.03,"kmFromOrigin":0,"elevationM":2355,"etaLabel":"06:15","isHub":true},{"id":"d-bish","name":"Bishoftu","lon":38.98,"lat":8.75,"kmFromOrigin":47,"elevationM":1920,"etaLabel":"06:55","isHub":false},{"id":"d-adama","name":"Adama","lon":39.27,"lat":8.54,"kmFromOrigin":99,"elevationM":1712,"etaLabel":"07:40","isHub":false},{"id":"d-dd","name":"Dire Dawa","lon":41.86,"lat":9.59,"kmFromOrigin":445,"elevationM":1204,"etaLabel":"12:10","isHub":true}],"pathPoints":[{"lon":38.74,"lat":9.03},{"lon":38.98,"lat":8.75},{"lon":39.27,"lat":8.54},{"lon":39.92,"lat":8.85},{"lon":40.68,"lat":9.15},{"lon":41.32,"lat":9.4},{"lon":41.86,"lat":9.59}]},{"id":"addis-adama","busCode":"BUS-105","plate":"ET-3-B19044","driver":"Birhanu Worku","busClass":"Standard Coach","origin":"Addis Ababa","destination":"Adama","highwayLabel":"Addis–Adama Expressway","highwayShield":"E1","totalDistanceKm":99,"cruisingSpeedKmh":92,"defaultProgress":0.64,"departureTime":"08:00","etaTime":"09:15","gate":"Gate 1","cabinTempC":21,"elevationBaseM":1712,"elevationPeakM":2355,"wifiMbps":48,"seatsOccupied":48,"capacity":53,"stops":[{"id":"a-addis","name":"Addis Ababa","lon":38.74,"lat":9.03,"kmFromOrigin":0,"elevationM":2355,"etaLabel":"08:00","isHub":true},{"id":"a-bish","name":"Bishoftu","lon":38.98,"lat":8.75,"kmFromOrigin":47,"elevationM":1920,"etaLabel":"08:38","isHub":false},{"id":"a-adama","name":"Adama","lon":39.27,"lat":8.54,"kmFromOrigin":99,"elevationM":1712,"etaLabel":"09:15","isHub":true}],"pathPoints":[{"lon":38.74,"lat":9.03},{"lon":38.98,"lat":8.75},{"lon":39.27,"lat":8.54}]}]};

const trackerRadar = {
  corridor: null,
  progress: 0,
  playing: false,
  simSpeed: 1,
  rafId: 0,
  lastTs: 0,
  activePathEl: null,
  audioCtx: null,
  statusSig: '',
  lastTr: 0
};

const RADAR_SVG_NS = 'http://www.w3.org/2000/svg';
const RADAR_MAP_WIDTH = 1000;
const RADAR_MAP_HEIGHT = 640;
const RADAR_LON_MIN = 35.95;
const RADAR_LON_MAX = 43.65;
const RADAR_LAT_MIN = 5.55;
const RADAR_LAT_MAX = 14.05;
const RADAR_LOGO_SRC = 'assets/img/smart_bus_emblem.jpg?v=3';

function radarProject(lon, lat) {
  const padX = 76;
  const padY = 50;
  const usableW = RADAR_MAP_WIDTH - padX * 2;
  const usableH = RADAR_MAP_HEIGHT - padY * 2;
  return {
    x: padX + ((lon - RADAR_LON_MIN) / (RADAR_LON_MAX - RADAR_LON_MIN)) * usableW,
    y: padY + ((RADAR_LAT_MAX - lat) / (RADAR_LAT_MAX - RADAR_LAT_MIN)) * usableH
  };
}

function radarSmoothPath(points) {
  if (!points || points.length < 2) return '';
  const pts = points.map(p => radarProject(p.lon, p.lat));
  let d = 'M ' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    d += ' Q ' + pts[i].x.toFixed(2) + ' ' + pts[i].y.toFixed(2) + ' ' + mx.toFixed(2) + ' ' + my.toFixed(2);
  }
  const last = pts[pts.length - 1];
  return d + ' L ' + last.x.toFixed(2) + ' ' + last.y.toFixed(2);
}

function radarClosedPath(points) {
  const pts = points.map(p => radarProject(p.lon, p.lat));
  return pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ') + ' Z';
}

function radarInterpolateGeo(points, t) {
  const c = Math.max(0, Math.min(1, t));
  if (points.length <= 1) return points[0];
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].lon - points[i].lon, points[i + 1].lat - points[i].lat);
    segs.push(len);
    total += len;
  }
  let target = c * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const lt = segs[i] > 0 ? target / segs[i] : 0;
      return {
        lon: points[i].lon + (points[i + 1].lon - points[i].lon) * lt,
        lat: points[i].lat + (points[i + 1].lat - points[i].lat) * lt
      };
    }
    target -= segs[i];
  }
  return points[points.length - 1];
}

function radarEl(tag, attrs, parent) {
  const node = document.createElementNS(RADAR_SVG_NS, tag);
  if (attrs) {
    Object.keys(attrs).forEach(k => node.setAttribute(k, String(attrs[k])));
  }
  if (parent) parent.appendChild(node);
  return node;
}

function radarById(id) {
  return document.getElementById('sbz' + id);
}

function radarActiveCorridor() {
  const list = TRACKER_RADAR_DATA.corridors;
  return list.find(c => c.id === state.trackerCorridor) || list[0];
}

function getRadarAudioCtx() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!trackerRadar.audioCtx) trackerRadar.audioCtx = new Ctx();
  if (trackerRadar.audioCtx.state === 'suspended') {
    trackerRadar.audioCtx.resume().catch(() => {});
  }
  return trackerRadar.audioCtx;
}

function playRadarHorn() {
  const ctx = getRadarAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [
    { start: 0, dur: 0.2 },
    { start: 0.28, dur: 0.34 }
  ].forEach(b => {
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now + b.start);
    gain.gain.setValueAtTime(0.0001, now + b.start);
    gain.gain.linearRampToValueAtTime(0.11, now + b.start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + b.start + b.dur);
    [185, 233].forEach(freq => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + b.start);
      osc.connect(filter);
      osc.start(now + b.start);
      osc.stop(now + b.start + b.dur + 0.02);
    });
    filter.connect(gain);
    gain.connect(ctx.destination);
  });
}

function playRadarPaCall(corridor, onDone) {
  const ctx = getRadarAudioCtx();
  if (ctx) {
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const t = now + idx * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        'Attention Smart Bus Express passengers. Coach ' +
          corridor.busCode +
          ' from ' +
          corridor.origin +
          ' to ' +
          corridor.destination +
          ' is now boarding at ' +
          corridor.gate +
          '.'
      );
      utter.rate = 0.96;
      utter.onend = onDone;
      utter.onerror = onDone;
      window.setTimeout(() => window.speechSynthesis.speak(utter), 420);
      return;
    } catch (err) {
      // fall through to timeout
    }
  }
  window.setTimeout(onDone, 1400);
}

function renderTrackerTab() {
  return `
  <div id="sbTrackerRoot" class="sbz-radar-page sbz-radar-embed">
    <iframe id="sbzRadarFrame" src="gps-radar/" title="Live Intercity GPS Bus Radar" allow="fullscreen" loading="eager"></iframe>
  </div>`;
}

// The embedded GPS Radar page sends its document height so the tab grows to fit it.
window.addEventListener('message', function (event) {
  if (event.origin !== window.location.origin) return;
  var data = event.data || {};
  if (data.type === 'sbRadarHeight') {
    var frame = document.getElementById('sbzRadarFrame');
    if (frame) {
      var h = Number(data.height);
      if (isFinite(h) && h > 0) frame.style.height = Math.max(720, h) + 'px';
    }
  }
});

function renderRadarMapDom() {
  const svg = document.getElementById('sbzHighwaySvg');
  if (!svg) return;
  const corridor = trackerRadar.corridor;
  const DATA = TRACKER_RADAR_DATA;
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const defs = radarEl('defs', null, svg);

  const minor = radarEl('pattern', { id: 'sbzGridMinor', width: 50, height: 50, patternUnits: 'userSpaceOnUse' }, defs);
  radarEl('path', { d: 'M 50 0 L 0 0 0 50', fill: 'none', stroke: '#132233', 'stroke-width': 0.9 }, minor);

  const major = radarEl('pattern', { id: 'sbzGridMajor', width: 200, height: 200, patternUnits: 'userSpaceOnUse' }, defs);
  radarEl('rect', { width: 200, height: 200, fill: 'url(#sbzGridMinor)' }, major);
  radarEl('path', { d: 'M 200 0 L 0 0 0 200', fill: 'none', stroke: '#1A2E44', 'stroke-width': 1.2 }, major);

  const hubGlow = radarEl('radialGradient', { id: 'sbzHubGlow', cx: '50%', cy: '50%', r: '50%' }, defs);
  radarEl('stop', { offset: '0%', 'stop-color': '#F59E0B', 'stop-opacity': 0.24 }, hubGlow);
  radarEl('stop', { offset: '100%', 'stop-color': '#F59E0B', 'stop-opacity': 0 }, hubGlow);

  const busHalo = radarEl('radialGradient', { id: 'sbzBusHalo', cx: '50%', cy: '50%', r: '50%' }, defs);
  radarEl('stop', { offset: '0%', 'stop-color': '#F59E0B', 'stop-opacity': 0.48 }, busHalo);
  radarEl('stop', { offset: '65%', 'stop-color': '#F59E0B', 'stop-opacity': 0.14 }, busHalo);
  radarEl('stop', { offset: '100%', 'stop-color': '#F59E0B', 'stop-opacity': 0 }, busHalo);

  const clip = radarEl('clipPath', { id: 'sbzBusLogoClip' }, defs);
  radarEl('circle', { cx: 0, cy: 0, r: 19 }, clip);

  radarEl('rect', { width: RADAR_MAP_WIDTH, height: RADAR_MAP_HEIGHT, fill: 'url(#sbzGridMajor)' }, svg);
  radarEl('path', { d: radarClosedPath(DATA.landmass), fill: '#0E1B2A', stroke: '#1F354D', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, svg);

  const addis = radarProject(38.74, 9.03);
  radarEl('ellipse', { cx: addis.x - 10, cy: addis.y - 10, rx: 170, ry: 120, fill: 'none', stroke: '#172A3E', 'stroke-dasharray': '4 6' }, svg);
  radarEl('ellipse', { cx: addis.x + 10, cy: addis.y + 10, rx: 285, ry: 195, fill: 'none', stroke: '#132436' }, svg);

  DATA.lakes.forEach(pts => {
    radarEl('path', { d: radarClosedPath(pts), fill: '#103044', stroke: '#1B4F6E', 'stroke-width': 1, 'stroke-linejoin': 'round' }, svg);
  });

  [13, 11, 9, 7].forEach(lat => {
    const p = radarProject(RADAR_LON_MIN, lat);
    const t = radarEl('text', { x: 14, y: p.y + 4, fill: '#475D73', 'font-size': 10, 'font-family': 'ui-monospace, monospace' }, svg);
    t.textContent = lat + '°N';
  });
  [37, 39, 41, 43].forEach(lon => {
    const p = radarProject(lon, RADAR_LAT_MIN);
    const t = radarEl('text', { x: p.x, y: RADAR_MAP_HEIGHT - 10, 'text-anchor': 'middle', fill: '#475D73', 'font-size': 10, 'font-family': 'ui-monospace, monospace' }, svg);
    t.textContent = lon + '°E';
  });

  DATA.corridors
    .filter(c => c.id !== corridor.id)
    .forEach(c => {
      const g = radarEl('g', { class: 'sbz-clickable', opacity: 0.6 }, svg);
      const d = radarSmoothPath(c.pathPoints);
      radarEl('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 18 }, g);
      radarEl('path', { d, fill: 'none', stroke: '#1E293B', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, g);
      radarEl('path', { d, fill: 'none', stroke: '#475569', 'stroke-width': 1.25, 'stroke-dasharray': '6 6', 'stroke-linecap': 'round' }, g);
      g.addEventListener('click', () => handleSelectTrackerCorridor(c.id));
    });

  DATA.secondaryPaths.forEach(seg => {
    radarEl('path', {
      d: radarSmoothPath(seg.points),
      fill: 'none',
      stroke: '#20394E',
      'stroke-width': 2.2,
      'stroke-dasharray': '5 6',
      'stroke-linecap': 'round'
    }, svg);
  });

  const activeD = radarSmoothPath(corridor.pathPoints);
  radarEl('path', { d: activeD, fill: 'none', stroke: '#11161D', 'stroke-width': 9.5, 'stroke-linecap': 'round' }, svg);
  trackerRadar.activePathEl = radarEl('path', { d: activeD, fill: 'none', stroke: '#B45309', 'stroke-width': 4.5, 'stroke-linecap': 'round' }, svg);
  radarEl('path', { d: activeD, fill: 'none', stroke: '#FDE68A', 'stroke-width': 1.2, 'stroke-dasharray': '5 7', opacity: 0.55 }, svg);
  radarEl('path', { id: 'sbzCompletedTrail', d: activeD, fill: 'none', stroke: '#F59E0B', 'stroke-width': 5.5, 'stroke-linecap': 'round' }, svg);

  const shieldIdx = Math.max(1, Math.floor((corridor.pathPoints.length - 1) * 0.6));
  const sp = radarProject(corridor.pathPoints[shieldIdx].lon, corridor.pathPoints[shieldIdx].lat);
  const sg = radarEl('g', { transform: 'translate(' + (sp.x - 28) + ',' + (sp.y - 12) + ')' }, svg);
  radarEl('rect', { x: -14, y: -10, width: 28, height: 20, rx: 5, fill: '#151B23', stroke: '#F59E0B', 'stroke-width': 1.2 }, sg);
  const st = radarEl('text', { x: 0, y: 3.5, 'text-anchor': 'middle', fill: '#FEF3C7', 'font-size': 10, 'font-weight': 700 }, sg);
  st.textContent = corridor.highwayShield;

  const activeNames = new Set(corridor.stops.map(s => s.name));
  DATA.cities
    .filter(c => !activeNames.has(c.name))
    .forEach(city => {
      const p = radarProject(city.lon, city.lat);
      const linked = DATA.corridors.find(cor => cor.destination === city.name || cor.origin === city.name);
      const g = radarEl('g', linked ? { class: 'sbz-clickable' } : null, svg);
      radarEl('circle', {
        cx: p.x,
        cy: p.y,
        r: city.primary ? 5.5 : 4.2,
        fill: '#0E1B2A',
        stroke: city.primary ? '#FBBF24' : '#3E607A',
        'stroke-width': city.primary ? 2 : 1.6
      }, g);
      const label = radarEl('text', {
        x: p.x + city.dx,
        y: p.y + city.dy,
        'text-anchor': city.anchor,
        fill: city.primary ? '#C0D0DC' : '#8EA4B8',
        'font-size': city.primary ? 13 : 12,
        'font-weight': city.primary ? 600 : 500,
        stroke: '#0A131E',
        'stroke-width': 4.5,
        'paint-order': 'stroke'
      }, g);
      label.textContent = city.name;
      if (linked) g.addEventListener('click', () => handleSelectTrackerCorridor(linked.id));
    });

  corridor.stops
    .filter(s => !s.isHub)
    .forEach(stop => {
      const p = radarProject(stop.lon, stop.lat);
      const ref = DATA.cities.find(c => c.name === stop.name) || { dx: 12, dy: 4, anchor: 'start' };
      const g = radarEl('g', { class: 'sbz-clickable' }, svg);
      radarEl('circle', {
        cx: p.x,
        cy: p.y,
        r: 5.5,
        fill: '#0D1117',
        stroke: '#FBBF24',
        'stroke-width': 2,
        'data-stop-km': stop.kmFromOrigin
      }, g);
      const label = radarEl('text', {
        x: p.x + ref.dx,
        y: p.y + ref.dy,
        'text-anchor': ref.anchor,
        fill: '#E2E8F0',
        'font-size': 12.5,
        'font-weight': 600,
        stroke: '#0A131E',
        'stroke-width': 4.5,
        'paint-order': 'stroke'
      }, g);
      label.textContent = stop.name;
      g.addEventListener('click', () => {
        radarSetProgress(Math.max(0, Math.min(1, stop.kmFromOrigin / corridor.totalDistanceKm)));
      });
    });

  const origin = corridor.stops[0];
  const dest = corridor.stops[corridor.stops.length - 1];
  const op = radarProject(origin.lon, origin.lat);
  const dp = radarProject(dest.lon, dest.lat);

  radarEl('circle', { cx: op.x, cy: op.y, r: 28, fill: 'url(#sbzHubGlow)' }, svg);
  radarEl('circle', { cx: op.x, cy: op.y, r: 9.5, fill: '#F59E0B', stroke: '#FFFFFF', 'stroke-width': 3 }, svg);
  const ot = radarEl('text', { x: op.x - 16, y: op.y - 12, 'text-anchor': 'end', fill: '#FFFFFF', 'font-size': 15, 'font-weight': 700, stroke: '#0D1117', 'stroke-width': 5, 'paint-order': 'stroke' }, svg);
  ot.textContent = origin.name;

  radarEl('circle', { cx: dp.x, cy: dp.y, r: 9.5, fill: '#EF4444', stroke: '#FFFFFF', 'stroke-width': 3 }, svg);
  const dt = radarEl('text', { x: dp.x, y: dp.y + 28, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-size': 15, 'font-weight': 700, stroke: '#0D1117', 'stroke-width': 5, 'paint-order': 'stroke' }, svg);
  dt.textContent = dest.name;

  const busGroup = radarEl('g', { id: 'sbzBusBeacon' }, svg);
  radarEl('circle', { cx: 0, cy: 0, r: 42, fill: 'url(#sbzBusHalo)' }, busGroup);
  const pointer = radarEl('g', { id: 'sbzBusPointer' }, busGroup);
  radarEl('path', { d: 'M 27 0 L 18 -6.5 L 20 0 L 18 6.5 Z', fill: '#FBBF24' }, pointer);
  radarEl('circle', { cx: 0, cy: 0, r: 21, fill: '#0D1117', stroke: '#F59E0B', 'stroke-width': 2.5 }, busGroup);
  const img = radarEl('image', { x: -19, y: -19, width: 38, height: 38, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#sbzBusLogoClip)' }, busGroup);
  img.setAttribute('href', RADAR_LOGO_SRC);
  const tag = radarEl('g', { transform: 'translate(28,-4)' }, busGroup);
  radarEl('rect', { x: 0, y: -12, width: 74, height: 22, rx: 6, fill: '#11161D', stroke: '#F59E0B', 'stroke-width': 1 }, tag);
  const tagText = radarEl('text', { x: 37, y: 3, 'text-anchor': 'middle', fill: '#FEF3C7', 'font-size': 11, 'font-weight': 700, 'font-family': 'ui-monospace, monospace' }, tag);
  tagText.textContent = corridor.busCode;

  const cg = radarEl('g', { transform: 'translate(' + (RADAR_MAP_WIDTH - 44) + ',44)' }, svg);
  radarEl('circle', { r: 19, fill: '#11161D', stroke: '#2B3544', 'stroke-width': 1 }, cg);
  radarEl('path', { d: 'M 0 -12 L 4 0 L 0 -2 L -4 0 Z', fill: '#FBBF24' }, cg);
  radarEl('path', { d: 'M 0 12 L 3.5 0 L 0 2 L -3.5 0 Z', fill: '#475D73' }, cg);
  const nt = radarEl('text', { y: -15, 'text-anchor': 'middle', fill: '#94A3B8', 'font-size': 8.5, 'font-weight': 700 }, cg);
  nt.textContent = 'N';
}

function updateRadarUI() {
  const corridor = trackerRadar.corridor;
  if (!corridor || !document.getElementById('sbTrackerRoot')) return;
  const progress = Math.max(0, Math.min(1, trackerRadar.progress));
  const playing = trackerRadar.playing;
  const pct = Math.round(progress * 100);
  const completedKm = Math.round(corridor.totalDistanceKm * progress);
  const remainingKm = Math.max(0, corridor.totalDistanceKm - completedKm);
  const speed = playing
    ? Math.max(52, Math.round(corridor.cruisingSpeedKmh + Math.sin(progress * Math.PI * 10) * 3))
    : corridor.cruisingSpeedKmh;
  const wave = Math.sin(progress * Math.PI);
  const elev = Math.round((corridor.elevationBaseM + (corridor.elevationPeakM - corridor.elevationBaseM) * 0.28 * (1 - wave)) / 10) * 10;
  const temp = playing ? (corridor.cabinTempC + Math.sin(progress * Math.PI * 4) * 0.2).toFixed(1) : corridor.cabinTempC.toFixed(1);

  const etaMin = Math.max(1, Math.round((remainingKm / Math.max(40, speed)) * 60));
  const etaStr = Math.floor(etaMin / 60) > 0
    ? Math.floor(etaMin / 60) + 'h ' + String(etaMin % 60).padStart(2, '0') + 'm'
    : etaMin + ' min';

  const nextStop = corridor.stops.find(s => s.kmFromOrigin > completedKm) || corridor.stops[corridor.stops.length - 1];
  const distNext = Math.max(0, nextStop.kmFromOrigin - completedKm);

  let angle = 110;
  if (trackerRadar.activePathEl) {
    const len = trackerRadar.activePathEl.getTotalLength();
    const d = Math.max(0, Math.min(len, len * progress));
    const pt = trackerRadar.activePathEl.getPointAtLength(d);
    const ahead = trackerRadar.activePathEl.getPointAtLength(Math.min(len, d + 2.5));
    const behind = trackerRadar.activePathEl.getPointAtLength(Math.max(0, d - 2.5));
    angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
    const trail = document.getElementById('sbzCompletedTrail');
    if (trail) trail.setAttribute('stroke-dasharray', Math.max(0, len * progress) + ' ' + len);
    const beacon = document.getElementById('sbzBusBeacon');
    if (beacon) beacon.setAttribute('transform', 'translate(' + pt.x + ',' + pt.y + ')');
    const pointer = document.getElementById('sbzBusPointer');
    if (pointer) pointer.setAttribute('transform', 'rotate(' + angle + ')');
  }

  const svg = document.getElementById('sbzHighwaySvg');
  if (svg) {
    svg.querySelectorAll('circle[data-stop-km]').forEach(node => {
      const km = Number(node.getAttribute('data-stop-km'));
      const passed = completedKm >= km;
      node.setAttribute('fill', passed ? '#F59E0B' : '#0D1117');
      node.setAttribute('stroke', passed ? '#FEF3C7' : '#FBBF24');
    });
  }

  const deg = (angle + 90 + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const heading = dirs[Math.round(deg / 45) % 8] + ' · ' + Math.round(deg) + '°';
  const geo = radarInterpolateGeo(corridor.pathPoints, progress);

  const setText = (id, val) => {
    const node = radarById(id);
    if (node) node.textContent = val;
  };

  setText('MetricSpeed', String(speed));
  setText('MetricProgress', pct + '%');
  setText('MetricProgressSub', completedKm + ' / ' + corridor.totalDistanceKm + ' km');
  setText('MetricRemaining', String(remainingKm));
  setText('MetricTemp', temp + '°C');
  setText('MetricAltitude', elev.toLocaleString('en-US') + ' m');
  setText('MetricWifi', corridor.wifiMbps + ' Mbps');

  setText('MapBusCode', corridor.busCode + ' (' + corridor.highwayShield + ')');
  setText('MapSubtitle', corridor.origin + ' → ' + corridor.destination + ' · ' + corridor.highwayLabel);
  setText('LiveSpeedBadge', (playing ? 'LIVE' : 'LOCKED') + ' · ' + speed + ' KM/H');
  setText('TelemetryStatus', playing ? 'Telemetry active · Live' : 'Telemetry active');
  const liveDot = radarById('LiveDot');
  if (liveDot) liveDot.classList.toggle('sbz-is-pulsing', playing);

  const scrubber = radarById('ProgressScrubber');
  if (scrubber) scrubber.value = String(pct);
  setText('ScrubKm', completedKm + ' km');
  setText('ScrubPct', pct + '% of ' + corridor.totalDistanceKm + ' km');
  setText('LegendCoach', 'Coach ' + corridor.busCode);
  setText('LiveCoords', geo.lat.toFixed(4) + '°N, ' + geo.lon.toFixed(4) + '°E');

  setText('CoachTitle', 'Coach ' + corridor.busCode);
  setText('CoachPlate', corridor.plate);
  setText('CoachClass', corridor.busClass);
  setText('CoachDriver', corridor.driver);
  setText('CoachGate', corridor.gate);
  setText('CoachHeading', heading);
  setText('CoachNextStop', nextStop.name + ' · ' + distNext + ' km');
  setText('CoachEtaLeft', etaStr);
  setText('CoachPassengers', corridor.seatsOccupied + ' / ' + corridor.capacity);
  setText('CoachDeparted', corridor.departureTime);
  setText('CoachArrival', corridor.etaTime);

  setText('WaypointsSubtitle', corridor.busCode + ' · ' + corridor.origin + ' → ' + corridor.destination + ' · Click any waypoint to jump the radar');
  setText('WaypointsCount', corridor.stops.length + ' waypoints · ' + corridor.totalDistanceKm + ' km total');

  const statuses = corridor.stops.map((stop, idx) => {
    const isOrigin = idx === 0;
    const isDest = idx === corridor.stops.length - 1;
    const passed = completedKm >= stop.kmFromOrigin;
    const isNext = stop.id === nextStop.id && !passed;
    return isOrigin ? 'Departed' : passed ? (isDest ? 'Arrived' : 'Passed') : isNext ? 'Next stop' : isDest ? 'Destination' : 'En route';
  });
  const sig = corridor.id + '|' + statuses.join('|');
  const body = radarById('WaypointsBody');
  if (body && sig !== trackerRadar.statusSig) {
    trackerRadar.statusSig = sig;
    renderRadarWaypoints(body, corridor, completedKm, nextStop, statuses);
    if (state.lang === 'am' && window.sbTranslateDOM) window.sbTranslateDOM(body, 'am');
  }

  state.trackerProgress = progress;

  if (state.lang === 'am' && window.sbTranslateDOM) {
    const now = performance.now();
    if (now - trackerRadar.lastTr > 600) {
      trackerRadar.lastTr = now;
      const root = document.getElementById('sbTrackerRoot');
      if (root) window.sbTranslateDOM(root, 'am');
    }
  }
}

function renderRadarWaypoints(body, corridor, completedKm, nextStop, statuses) {
  while (body.firstChild) body.removeChild(body.firstChild);
  corridor.stops.forEach((stop, idx) => {
    const isOrigin = idx === 0;
    const isDest = idx === corridor.stops.length - 1;
    const passed = completedKm >= stop.kmFromOrigin;
    const isNext = stop.id === nextStop.id && !passed;
    const status = statuses[idx];
    const statusClass = passed || isOrigin ? 'sbz-text-emerald' : isNext ? 'sbz-text-amber' : isDest ? 'sbz-text-danger' : '';

    const tr = document.createElement('tr');
    if (isNext) tr.className = 'sbz-is-next';

    const cells = [
      { text: '0' + (idx + 1), cls: 'sbz-mono' },
      { text: stop.name, cls: '', bold: true },
      { text: stop.kmFromOrigin + ' km', cls: 'sbz-align-right sbz-tabular-nums' },
      { text: stop.elevationM.toLocaleString('en-US') + ' m', cls: 'sbz-align-right sbz-tabular-nums' },
      { text: stop.etaLabel, cls: 'sbz-align-right sbz-tabular-nums', bold: true },
      { text: status, cls: 'sbz-align-right ' + statusClass, bold: true }
    ];

    cells.forEach(c => {
      const td = document.createElement('td');
      if (c.cls) td.className = c.cls;
      if (c.bold) td.style.fontWeight = '600';
      td.textContent = c.text;
      tr.appendChild(td);
    });

    tr.addEventListener('click', () => {
      radarSetProgress(Math.max(0, Math.min(1, stop.kmFromOrigin / corridor.totalDistanceKm)));
    });
    body.appendChild(tr);
  });
}

function initTrackerRadar() {
  if (document.getElementById('sbzRadarFrame')) return;
  const corridor = radarActiveCorridor();
  trackerRadar.corridor = corridor;
  const stored = state.trackerProgress;
  trackerRadar.progress = typeof stored === 'number' && isFinite(stored)
    ? Math.max(0, Math.min(1, stored))
    : corridor.defaultProgress;
  trackerRadar.playing = !!state.trackerPlaying;
  trackerRadar.simSpeed = state.trackerSpeed === 2 ? 2 : 1;
  trackerRadar.lastTs = 0;
  trackerRadar.statusSig = '';
  trackerRadar.lastTr = 0;

  if (trackerRadar.rafId) {
    cancelAnimationFrame(trackerRadar.rafId);
    trackerRadar.rafId = 0;
  }

  renderRadarMapDom();

  const playLabel = document.getElementById('sbzPlayToggleLabel');
  if (playLabel) playLabel.textContent = trackerRadar.playing ? 'Pause' : 'Simulate';
  const speedBtn = document.getElementById('sbzSpeedBtn');
  if (speedBtn) speedBtn.textContent = trackerRadar.simSpeed + '×';

  updateRadarUI();
  if (state.lang === 'am' && window.sbTranslateDOM) {
    const root = document.getElementById('sbTrackerRoot');
    if (root) window.sbTranslateDOM(root, 'am');
    trackerRadar.lastTr = performance.now();
  }

  if (trackerRadar.playing && state.activeTab === 'tracker' && !state.sessionLocked) {
    trackerRadar.lastTs = performance.now();
    trackerRadar.rafId = requestAnimationFrame(radarTick);
  }
}

function radarTick(now) {
  if (!document.getElementById('sbzHighwaySvg')) {
    trackerRadar.rafId = 0;
    return;
  }
  if (!trackerRadar.playing || state.activeTab !== 'tracker' || state.sessionLocked) {
    trackerRadar.rafId = 0;
    return;
  }
  const dt = Math.min(0.1, (now - trackerRadar.lastTs) / 1000);
  trackerRadar.lastTs = now;
  trackerRadar.progress += (dt / 75) * trackerRadar.simSpeed;
  if (trackerRadar.progress >= 1) trackerRadar.progress = 0.04;
  updateRadarUI();
  trackerRadar.rafId = requestAnimationFrame(radarTick);
}

function radarSetProgress(p) {
  trackerRadar.progress = Math.max(0, Math.min(1, Number(p) || 0));
  state.trackerProgress = trackerRadar.progress;
  updateRadarUI();
}

function handleSelectTrackerCorridor(id) {
  const next = TRACKER_RADAR_DATA.corridors.find(c => c.id === id);
  if (!next) return;
  state.trackerCorridor = id;
  state.trackerProgress = next.defaultProgress;
  render();
}

function handleTrackerProgress(val) {
  radarSetProgress((parseFloat(val) || 0) / 100);
}

function handleTrackerJump(idx) {
  const corridor = trackerRadar.corridor || radarActiveCorridor();
  const stop = corridor.stops[idx];
  if (!stop) return;
  radarSetProgress(stop.kmFromOrigin / corridor.totalDistanceKm);
}

function handleTrackerTogglePlay() {
  trackerRadar.playing = !trackerRadar.playing;
  state.trackerPlaying = trackerRadar.playing;
  const label = document.getElementById('sbzPlayToggleLabel');
  if (label) label.textContent = trackerRadar.playing ? 'Pause' : 'Simulate';
  if (state.lang === 'am' && window.sbTranslateDOM) {
    if (label) window.sbTranslateDOM(label.parentElement || label, 'am');
    else updateRadarUI();
  }
  if (trackerRadar.playing) {
    trackerRadar.lastTs = performance.now();
    cancelAnimationFrame(trackerRadar.rafId);
    trackerRadar.rafId = requestAnimationFrame(radarTick);
  } else {
    cancelAnimationFrame(trackerRadar.rafId);
    trackerRadar.rafId = 0;
  }
  updateRadarUI();
}

function handleTrackerCycleSpeed() {
  trackerRadar.simSpeed = trackerRadar.simSpeed === 1 ? 2 : 1;
  state.trackerSpeed = trackerRadar.simSpeed;
  const btn = document.getElementById('sbzSpeedBtn');
  if (btn) btn.textContent = trackerRadar.simSpeed + '×';
}

function handleTrackerReset() {
  const corridor = trackerRadar.corridor || radarActiveCorridor();
  radarSetProgress(corridor.defaultProgress);
}

function handleTrackerPaCall() {
  const btn = document.getElementById('sbzPaCallBtn');
  const label = document.getElementById('sbzPaCallLabel');
  const corridor = trackerRadar.corridor || radarActiveCorridor();
  if (trackerRadar.paBusy) return;
  trackerRadar.paBusy = true;
  if (btn) btn.classList.add('sbz-is-active');
  if (label) label.textContent = 'Announcing gate...';
  playRadarPaCall(corridor, () => {
    trackerRadar.paBusy = false;
    if (btn) btn.classList.remove('sbz-is-active');
    if (label) label.textContent = 'PA Terminal Gate Call';
    if (state.lang === 'am' && window.sbTranslateDOM && label) window.sbTranslateDOM(label, 'am');
  });
}

function handleTrackerHorn() {
  const btn = document.getElementById('sbzHornBtn');
  const label = document.getElementById('sbzHornLabel');
  if (btn) btn.classList.add('sbz-is-active');
  if (label) label.textContent = 'Horn sounded';
  playRadarHorn();
  window.setTimeout(() => {
    if (btn) btn.classList.remove('sbz-is-active');
    if (label) label.textContent = 'Bus Horn';
    if (state.lang === 'am' && window.sbTranslateDOM && label) window.sbTranslateDOM(label, 'am');
  }, 680);
}

// --- Terminal Departure Audio Announcement (Play / Stop toggle) ---
function sbResetAnnounceButtons() {
  document.querySelectorAll('.sb-announce-toggle').forEach(function (btn) {
    btn.classList.remove('is-playing');
    btn.setAttribute('aria-pressed', 'false');
    const label = btn.querySelector('[data-announce-label]');
    if (label) label.textContent = t('playAnnouncement');
    if (btn.classList.contains('sb-announce-icon')) btn.title = t('playAnnouncement');
  });
}
function sbStopAnnouncement() {
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  } catch (e) {}
  sbResetAnnounceButtons();
}
function playTerminalAnnouncement(ticket) {
  playTone('success');
  if (!('speechSynthesis' in window)) return;
  setTimeout(() => {
    try {
      const from = tr((ticket && ticket.from) || 'Addis Ababa');
      const to = tr((ticket && ticket.to) || 'Bahir Dar');
      const bus = (ticket && ticket.busNumber) || 'Smart Express';
      const dep = (ticket && ticket.departureTime) || 'immediate schedule';
      const text = state.lang === 'am'
        ? `ትኩረት ተሳፋሪዎች። ከ${from} ወደ ${to} የሚሄደው የስማርት ባስ ኤክስፕረስ አውቶቡስ ${bus} አሁን በበር 4 ላይ እየተሳፈረ ነው። የተያዘው የመነሻ ሰዓት ${dep} ነው። እባክዎ ዲጂታል QR ቲኬትዎን አዘጋጅተው ይቅረቡ። መልካም ጉዞ።`
        : `Attention passengers. Smart Bus Express coach service from ${from} to ${to}, coach ${bus}, is now boarding at Bay 4. Scheduled departure is ${dep}. Please have your digital QR boarding pass ready. Have a pleasant journey!`;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.05;
      utterance.onend = sbResetAnnounceButtons;
      utterance.onerror = sbResetAnnounceButtons;
      window.speechSynthesis.speak(utterance);
    } catch (e) {}
  }, 350);
}
function toggleTerminalAnnouncement(ticket, btn) {
  if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
    sbStopAnnouncement();
    return;
  }
  if (btn) {
    sbResetAnnounceButtons();
    btn.classList.add('is-playing');
    btn.setAttribute('aria-pressed', 'true');
    const label = btn.querySelector('[data-announce-label]');
    if (label) label.textContent = t('stopAnnouncement');
  }
  playTerminalAnnouncement(ticket);
}

const FALLBACK_BUS = {
  id: 'BUS-101',
  busNumber: 'BUS-101 (EthioExpress One)',
  model: 'Scania Marcopolo G8',
  plateNumber: 'AA-3-B-12345',
  driverName: 'Ermiyas Getaneh',
  driverPhone: '',
  driverAvatar: '',
  rating: 4.9,
  tripsCompleted: 482,
  totalSeats: 24,
  quality: Object.keys(BUS_CLASSES)[0] || 'Economy',
  departureTime: '06:00 AM',
  baseDurationHours: 8,
  wifi: false,
  airConditioning: true,
  powerOutlets: true,
  refreshments: false,
  restroom: false
};

function defaultPaymentKey() {
  return '';
}

function getInitialTheme() {
  const saved = loadStorage('smart_bus_theme', null);
  if (saved === 'dark' || saved === 'light') return saved;
  return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}

function getInitialLang() {
  const saved = loadStorage('smart_bus_lang', 'en');
  return saved === 'am' ? 'am' : 'en';
}

const initialTier = BUS_FLEET[0] && BUS_FLEET[0].quality;
const initialBus = BUS_FLEET.find(b => b && b.operationalStatus === 'ACTIVE' && b.quality === initialTier)
  || BUS_FLEET.find(b => b && b.operationalStatus === 'ACTIVE')
  || BUS_FLEET[0] || FALLBACK_BUS;
const initialPayKey = defaultPaymentKey();

const state = {
  theme: getInitialTheme(),
  lang: getInitialLang(),
  activeTab: 'book',
  tripType: 'one-way',
  route: {
    from: CITIES[0] || 'Addis Ababa',
    to: CITIES[1] || CITIES[0] || 'Bahir Dar',
    travelDate: (typeof SB_BOOT.defaultDate === 'string' && SB_BOOT.defaultDate) ? SB_BOOT.defaultDate : todayStr(0),
    returnDate: todayStr(3),
    passengersCount: 1
  },
  passenger: {
    fullName: '',
    phone: '',
    email: '',
    emergencyContact: '',
    gender: 'Unspecified',
    meal: 'Standard Highland Snack & Coffee',
    assistance: 'None',
    passengerType: 'Adult',
    party: 'Solo',
    travellers: 1,
    names: ['']
  },
  passengerErrors: {},
  selectedBus: initialBus,
  busClass: initialBus.quality,
  selectedSeats: [],
  seatFilter: 'all',
  seatViewMode: '3d',
  addOns: {
    luggage: false,
    insurance: false,
    priority: false,
    snack: false
  },
  promoInput: '',
  appliedPromo: null,
  promoMessage: null,
  paymentMethod: initialPayKey,
  paymentAccount: (initialPayKey && PAYMENT_METHODS[initialPayKey]) ? PAYMENT_METHODS[initialPayKey].defaultAccount : '',
  validationError: null,
  issuedTicket: null,
  availableTrips: [],
  tripsLoading: false,
  tripsError: null,
  selectedTripId: null,
  selectedTrip: null,
  ticketsHistory: SB_BOOT.tickets || [],
  historySearch: '',
  historyFilter: 'ALL',
  verifyInput: '',
  verifyResult: null,
  verifyHasSearched: false,
  scannerModal: false,
  shareModal: false,
  ticketViewMode: 'pass', // 'pass' or 'baggage'
  trackerCorridor: 'addis-hawassa',
  trackerProgress: 0.52, // 0..1 progress along the active corridor
  trackerPlaying: true,
  trackerSpeed: 1, // 1x, 2x, 4x simulation speed
  fleetViewMode: 'fleet', // 'fleet', 'departures', 'matrix'
  matrixCityA: CITIES[0] || 'Addis Ababa',
  matrixCityB: CITIES[2] || CITIES[1] || 'Hawassa',
  reviewModal: { open: false, ticketId: null, rating: 5, comment: '', selectedTags: [] },
  paymentModal: { open: false, pendingTicket: null, pin: '', reference: '' },
  rescheduleModal: { open: false, ticketId: null, newDate: '' },
  cancelModal: { open: false, ticketId: null, refundAmount: 0 },
  takenSeats: [],
  takenSeatsKey: '',
  settingsOpen: false,
  sessionLocked: false,
  sessionLockReason: 'expired',
  sessionWarning: false,
  sessionSecondsLeft: Number(SB_BOOT.sessionTimeout) || 150,
  _lastConfettiId: null
};

// Apply initial dark theme cleanly synced with state.theme
function applyThemeClass() {
  if (state.theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}
applyThemeClass();

// Apply the active language to <html> so CSS can load the Ethiopic font for Amharic
function applyLangClass() {
  document.documentElement.lang = state.lang;
  document.documentElement.classList.toggle('lang-am', state.lang === 'am');
  document.title = state.lang === 'am'
    ? 'ስማርት ባስ ኤክስፕረስ — ዘመናዊ ኢ-ቲኬትና የአውቶቡስ የጉዞ ሥርዓት'
    : 'Smart Bus Express — Modern E-Ticketing & Transit System';
}
applyLangClass();

/* ==========================================================================
   PRICE CALCULATOR
   ========================================================================== */

function calculateFareBreakdown() {
  const tier = BUS_CLASSES[state.busClass] || Object.values(BUS_CLASSES)[0] || { price: 0 };
  const unitPrice = tier.price || 0;
  const seatCount = Math.max(state.selectedSeats.length, 1);
  const isRoundTrip = state.tripType === 'round-trip';
  const tripMultiplier = isRoundTrip ? 1.9 : 1.0; // 10% discount on return leg

  const baseFare = unitPrice * seatCount * tripMultiplier;

  // Add-ons
  let extrasTotal = 0;
  Object.keys(state.addOns).forEach(key => {
    if (state.addOns[key] && TRAVEL_EXTRAS[key]) {
      extrasTotal += TRAVEL_EXTRAS[key].price * seatCount;
    }
  });

  const subtotal = baseFare + extrasTotal;

  // Discounts
  let discountAmount = 0;
  if (state.appliedPromo) {
    if (state.appliedPromo.discountPercent > 0) {
      discountAmount += (subtotal * state.appliedPromo.discountPercent) / 100;
    }
    if (state.appliedPromo.flatDiscount > 0) {
      discountAmount += state.appliedPromo.flatDiscount;
    }
  }

  const netTotal = Math.max(0, Math.round(subtotal - discountAmount));

  return {
    unitPrice,
    seatCount,
    isRoundTrip,
    baseFare: Math.round(baseFare),
    extrasTotal: Math.round(extrasTotal),
    subtotal: Math.round(subtotal),
    discountAmount: Math.round(discountAmount),
    netTotal
  };
}

/* ==========================================================================
   RENDER CORE
   ========================================================================== */

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function money(n) {
  return (n || 0).toLocaleString('en-US');
}

function icon(name, cls) {
  return `<i data-lucide="${name}" class="${cls || ''}"></i>`;
}

function t(key) {
  const lang = I18N[state.lang] || I18N.en;
  return lang[key] || I18N.en[key] || key;
}

// Translate a plain English string for the active language (used for alerts and similar text).
function tr(text) {
  return window.sbTr ? window.sbTr(text, state.lang) : text;
}

/* ==========================================================================
   360° TURNTABLE VIEWER (ported from reference React app)
   ========================================================================== */
const TT = { tier: null, yaw: 0, pitch: 0, rotating: false, raf: null, start: null, vel: 0 };

function ttNorm(d) { return ((d % 360) + 360) % 360; }
function ttSmooth(e0, e1, x) { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }

function ttBlend(tier) {
  const t = TURNABLES[tier]; if (!t) return null;
  const frames = t.yawFrames; const hasTop = !!t.top; const hasBottom = !!t.bottom;
  const yaw = TT.yaw; const pitch = TT.pitch;
  const normalizedYaw = ttNorm(yaw);
  let prevIdx = frames.length - 1, nextIdx = 0;
  for (let i = 0; i < frames.length; i++) {
    const curr = frames[i].angle; const next = frames[(i + 1) % frames.length].angle;
    const span = ttNorm(next - curr); const offset = ttNorm(normalizedYaw - curr);
    if (offset <= span || span === 0) { prevIdx = i; nextIdx = (i + 1) % frames.length; break; }
  }
  const prevAngle = frames[prevIdx].angle; const nextAngle = frames[nextIdx].angle;
  const span = ttNorm(nextAngle - prevAngle) || 1; const offset = ttNorm(normalizedYaw - prevAngle);
  const rawT = Math.max(0, Math.min(1, offset / span));
  const secondaryWeight = ttSmooth(0.08, 0.92, rawT);
  const topWeight = hasTop ? ttSmooth(14, 34, pitch) : 0;
  const bottomWeight = hasBottom ? ttSmooth(14, 34, -pitch) : 0;
  let viewLabel = secondaryWeight < 0.5 ? frames[prevIdx].label : frames[nextIdx].label;
  if (topWeight > 0.45) viewLabel = 'Top View';
  else if (bottomWeight > 0.45) viewLabel = 'Bottom View';
  else if (!hasTop && pitch > 18) viewLabel = 'Top Tilt';
  else if (!hasBottom && pitch < -18) viewLabel = 'Bottom Tilt';
  return { prevIdx, nextIdx, secondaryWeight, topWeight, bottomWeight, normalizedYaw, viewLabel, hasTop, hasBottom };
}

function ttStopInertia() { if (TT.raf !== null) { cancelAnimationFrame(TT.raf); TT.raf = null; } }

function ttSync() {
  const el = document.getElementById('sb-turntable'); if (!el) return;
  const tier = el.dataset.tier; if (!tier || !TURNABLES[tier]) return;
  if (TT.tier !== tier) { TT.tier = tier; TT.yaw = 0; TT.pitch = 0; ttStopInertia(); }
  const t = TURNABLES[tier]; const frames = t.yawFrames;
  const blend = ttBlend(tier);
  const horizontal = Math.max(0, 1 - Math.max(blend.topWeight, blend.bottomWeight));
  // update image opacities
  el.querySelectorAll('img[data-tt]').forEach(img => {
    const idx = parseInt(img.getAttribute('data-idx'), 10);
    const kind = img.getAttribute('data-kind');
    let op = 0;
    if (kind === 'yaw') {
      if (idx === blend.prevIdx) op = horizontal;
      else if (idx === blend.nextIdx && blend.nextIdx !== blend.prevIdx) op = blend.secondaryWeight * horizontal;
    } else if (kind === 'top') {
      op = blend.topWeight;
    } else if (kind === 'bottom') {
      op = blend.bottomWeight;
    }
    img.style.opacity = String(op);
  });
  // stage transform (subtle micro-tilt)
  const stage = el.querySelector('.tt-stage');
  if (stage) {
    const norm = ttNorm(TT.yaw);
    let bestDelta = 180;
    for (const f of frames) { let d = norm - f.angle; if (d > 180) d -= 360; if (d < -180) d += 360; if (Math.abs(d) < Math.abs(bestDelta)) bestDelta = d; }
    const stageY = Math.max(-4.5, Math.min(4.5, bestDelta * 0.14));
    const topFade = 1 - ttSmooth(16, 36, Math.abs(TT.pitch));
    const hasTop = !!t.top, hasBottom = !!t.bottom;
    let microX;
    if (!hasTop && TT.pitch > 0) microX = Math.max(-22, Math.min(22, -TT.pitch * 0.46));
    else if (!hasBottom && TT.pitch < 0) microX = Math.max(-22, Math.min(22, -TT.pitch * 0.46));
    else microX = Math.max(-10, Math.min(10, -TT.pitch * 0.34)) * topFade;
    stage.style.transform = 'rotateY(' + stageY + 'deg) rotateX(' + microX + 'deg)';
  }
  // sheen
  const sheen = el.querySelector('.tt-sheen');
  if (sheen) {
    const rad = (TT.yaw * Math.PI) / 180;
    const x = 50 + Math.sin(rad) * 58;
    const y = 50 - (TT.pitch / 44) * 35; // approx
    sheen.style.background = 'radial-gradient(circle at ' + x + '% ' + y + '%, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0) 58%)';
  }
  // label
  const label = el.querySelector('.tt-label');
  if (label) {
    const show = TT.rotating || Math.round(blend.normalizedYaw) !== 0 || blend.topWeight > 0.1 || blend.bottomWeight > 0.1;
    label.textContent = show ? (blend.viewLabel + ' · ' + Math.round(blend.normalizedYaw) + '°') : '360° · Drag to rotate';
  }
  // ground shadow responds to vertical tilt (signed, matching the reference)
  const shadow = el.querySelector('.tt-shadow');
  if (shadow) {
    const p = TT.pitch;
    let op, offY;
    if (p <= 0) {
      op = 0.08 + ((p + 44) / 44) * 0.16;
      offY = 16 - (p / 44) * 18;
    } else {
      op = 0.24 + (p / 44) * 0.12;
      offY = 16 - (p / 44) * 12;
    }
    shadow.style.opacity = String(Math.max(0.08, Math.min(0.36, op)));
    shadow.style.transform = 'translateY(' + offY.toFixed(1) + 'px)';
  }
}

function initTurntable() {
  const el = document.getElementById('sb-turntable'); if (!el) return;
  const tier = el.dataset.tier; if (!tier || !TURNABLES[tier]) return;
  if (TT.tier && TT.tier !== tier) { TT.yaw = 0; TT.pitch = 0; ttStopInertia(); }
  TT.tier = tier;

  const t = TURNABLES[tier]; const frames = t.yawFrames;
  // build unique sources list for imgs
  const imgs = [];
  frames.forEach((f, i) => {
    imgs.push({ kind: 'yaw', idx: i, src: f.src, flip: !!f.flipX, alt: tier + ' ' + f.label });
  });
  if (t.top) imgs.push({ kind: 'top', idx: -1, src: t.top, flip: false, alt: tier + ' Top View' });
  if (t.bottom) imgs.push({ kind: 'bottom', idx: -2, src: t.bottom, flip: false, alt: tier + ' Bottom View' });

  let html = '<div class="tt-stage absolute inset-0 will-change-transform" style="transform-style:preserve-3d">';
  imgs.forEach((im) => {
    html += '<img data-tt="1" data-kind="' + im.kind + '" data-idx="' + im.idx + '" src="' + im.src + '" alt="' + im.alt + '" draggable="false" referrerpolicy="no-referrer" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;pointer-events:none;user-select:none;opacity:0;' + (im.flip ? 'transform:scaleX(-1);' : '') + '" onerror="this.style.display=\'none\'" />';
  });
  html += '<div class="tt-sheen pointer-events-none absolute inset-0 mix-blend-soft-light"></div>';
  html += '</div>';
  html += '<div class="tt-shadow pointer-events-none absolute bottom-10 w-[76%] h-10 rounded-full bg-[#071f14] blur-2xl" style="left:12%;opacity:0.24"></div>';
  html += '<div class="pointer-events-none absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-white/90 dark:bg-black/[0.48] text-[#183326] dark:text-white/95 border border-[#cde1d5] dark:border-white/15"><span class="tt-hint-icon">⟳</span><span class="tt-label">360° · Drag to rotate</span></div>';
  html += '<div class="pointer-events-none absolute inset-x-0 bottom-0 h-14 sm:h-16 bg-gradient-to-t from-[#081c13]/[0.68] via-[#081c13]/[0.24] to-transparent flex items-end justify-between px-5 pb-3"><div class="flex items-center gap-2 text-white/95 text-[12.5px] font-medium"><span>' + tier + ' Service</span></div><span class="font-mono text-[12px] text-white/90 tabular-nums">Drag to rotate</span></div>';
  el.innerHTML = html;

  // attach pointer handlers once
  if (!el.__ttBound) {
    el.__ttBound = true;
    el.addEventListener('pointerdown', ttPointerDown);
    el.addEventListener('pointermove', ttPointerMove);
    el.addEventListener('pointerup', ttPointerUp);
    el.addEventListener('pointercancel', ttPointerUp);
    el.addEventListener('dblclick', () => { ttStopInertia(); TT.yaw = 0; TT.pitch = 0; ttSync(); });
  }
  ttSync();
}

function ttPointerDown(e) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  ttStopInertia();
  e.currentTarget.setPointerCapture(e.pointerId);
  TT.rotating = true;
  const now = performance.now();
  TT.start = { x: e.clientX, y: e.clientY, startYaw: TT.yaw, startPitch: TT.pitch, lastX: e.clientX, lastTime: now, velocityX: 0 };
  const el = document.getElementById('sb-turntable'); if (el) el.classList.add('cursor-grabbing');
  ttSync();
}

function ttPointerMove(e) {
  if (!TT.start) return;
  const dx = e.clientX - TT.start.x;
  const dy = e.clientY - TT.start.y;
  const now = performance.now();
  const dt = Math.max(8, now - TT.start.lastTime);
  const instantVel = ((e.clientX - TT.start.lastX) / dt) * 16.67;
  TT.start.velocityX = TT.start.velocityX * 0.55 + instantVel * 0.45;
  TT.start.lastX = e.clientX; TT.start.lastTime = now;
  TT.yaw = TT.start.startYaw + dx * 0.34;
  TT.pitch = Math.max(-42, Math.min(42, TT.start.startPitch + dy * 0.19));
  ttSync();
}

function ttPointerUp(e) {
  if (e && e.currentTarget && e.currentTarget.hasPointerCapture && e.pointerId != null && e.currentTarget.hasPointerCapture(e.pointerId)) {
    e.currentTarget.releasePointerCapture(e.pointerId);
  }
  const vel = TT.start ? TT.start.velocityX : 0;
  TT.start = null; TT.rotating = false;
  const el = document.getElementById('sb-turntable'); if (el) el.classList.remove('cursor-grabbing');
  if (Math.abs(vel) > 0.65) {
    let currentVel = Math.max(-10, Math.min(10, vel * 0.32));
    const coast = () => {
      currentVel *= 0.9;
      if (Math.abs(currentVel) < 0.08) { TT.raf = null; ttSync(); return; }
      TT.yaw += currentVel; ttSync(); TT.raf = requestAnimationFrame(coast);
    };
    TT.raf = requestAnimationFrame(coast);
  } else {
    ttSync();
  }
}

function render() {
  const active = document.activeElement;
  const activeId = active && active.id ? active.id : null;
  // Preserve the hero video element across re-renders: move it (and poster) into a
  // persistent holder outside #root so they stay in the document while #root is
  // wiped, then move them back. Playback stays continuous; currentTime untouched.
  const _oldHero = document.getElementById('sb-hero-video');
  const _oldPoster = document.getElementById('sb-hero-poster');
  let _holder = document.getElementById('sb-hero-holder');
  if (!_holder) {
    _holder = document.createElement('div');
    _holder.id = 'sb-hero-holder';
    _holder.setAttribute('aria-hidden', 'true');
    _holder.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none;z-index:-1;';
    document.body.appendChild(_holder);
  }
  if (_oldHero) _holder.appendChild(_oldHero);
  if (_oldPoster) _holder.appendChild(_oldPoster);
  const _heroTime = _oldHero ? (_oldHero.currentTime || 0) : 0;
  const _heroPaused = (window.__sbHeroUserPaused === true);
  if (_heroTime > 0.05) window.__sbHeroLastTime = _heroTime;
  const _restoreTime = (_heroTime > 0.05) ? _heroTime : (window.__sbHeroLastTime || 0);
  const selStart = active && 'selectionStart' in active ? active.selectionStart : null;
  const selEnd = active && 'selectionEnd' in active ? active.selectionEnd : null;

  const root = document.getElementById('root');
  if (!root) return;

  root.innerHTML = `
    ${renderHeader()}
    ${renderMain()}
    ${renderFooter()}
    ${renderModals()}
  `;

  // Move the live hero nodes back, replacing the placeholder nodes so playback
  // continues without a reset or time jump.
  const _heroPlaceholder = document.getElementById('sb-hero-video');
  if (_oldHero && _heroPlaceholder && _heroPlaceholder.parentNode) {
    _heroPlaceholder.parentNode.replaceChild(_oldHero, _heroPlaceholder);
  }
  const _posterPlaceholder = document.getElementById('sb-hero-poster');
  if (_oldPoster && _posterPlaceholder && _posterPlaceholder.parentNode) {
    _posterPlaceholder.parentNode.replaceChild(_oldPoster, _posterPlaceholder);
  }

  if (window.lucide) lucide.createIcons();
  const _heroNow = document.getElementById('sb-hero-video');
  if (_heroNow) {
    const _onBookTab = (state.activeTab === 'book');
    if (!_heroPaused && _onBookTab) { try { _heroNow.play().catch(() => {}); } catch (e) {} }
    else { try { _heroNow.pause(); } catch (e) {} }
    try { if (typeof sbHeroSync === 'function') sbHeroSync(!_heroPaused && _onBookTab); } catch (e) {}
    window.__sbHeroEl = _heroNow;
  }
  // Fallback for first render / missing live node: restore saved time.
  if (!_oldHero && _heroNow && _restoreTime > 0.5) {
    try { _heroNow.currentTime = _restoreTime; } catch (e) {}
    if (!_heroPaused) { try { _heroNow.play().catch(() => {}); } catch (e) {} }
  }
  if (window.sbTranslateDOM) window.sbTranslateDOM(root, state.lang);
  if (state.activeTab === 'tracker') initTrackerRadar();
  if (state.activeTab === 'book') { try { initTurntable(); } catch (e) {} }

  // Restore focus seamlessly
  if (activeId) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (selStart != null && el.setSelectionRange) {
        try { el.setSelectionRange(selStart, selEnd); } catch (e) {}
      }
    }
  }

  updateLiveClock();

  // Generate QR if issued ticket is visible
  if (state.activeTab === 'book' && state.issuedTicket) {
    generateQR(state.issuedTicket);
    if (state._lastConfettiId !== state.issuedTicket.ticketId) {
      state._lastConfettiId = state.issuedTicket.ticketId;
      try {
        if (window.confetti) {
          confetti({
            particleCount: 70,
            spread: 80,
            origin: { y: 0.6 },
            colors: ['#151b23', '#d97706', '#f59e0b', '#64748b']
          });
        }
      } catch (e) {}
    }
  }
}

function updateLiveClock() {
  const el = document.getElementById('header-live-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
setInterval(updateLiveClock, 1000);

/* ==========================================================================
   HEADER COMPONENT
   ========================================================================== */

function renderHeader() {
  const f = state.activeTab === 'fleet';
  const navItems = [
    { key: 'book', label: t('navBuy'), active: state.activeTab === 'book', count: 0 },
    { key: 'schedule', label: t('navSchedule'), active: f && state.fleetViewMode !== 'fleet', count: 0 },
    { key: 'trips', label: t('navTrips'), active: state.activeTab === 'history', count: state.ticketsHistory.length },
    { key: 'vehicles', label: t('navVehicles'), active: f && state.fleetViewMode === 'fleet', count: 0 },
    { key: 'tracker', label: t('navRadarShort') || 'Live Radar', active: state.activeTab === 'tracker', count: 0 },
  ].map(p => `
    <button type="button" onclick="handleNav('${p.key}')" ${p.active ? 'aria-current="page"' : ''} class="sb-nav-link${p.active ? ' is-active' : ''}">
      <span>${esc(p.label)}</span>${p.count > 0 ? `<span class="sb-nav-count">${p.count}</span>` : ''}
    </button>`).join('');

  const langBtn = (code, label) => `<button type="button" onclick="handleLangChange('${code}')" class="flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition ${state.lang === code ? 'bg-brand-700 dark:bg-amber-500 text-white dark:text-slate-950 border-brand-700 dark:border-amber-500' : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}">${label}</button>`;

  const settings = state.settingsOpen ? `
    <div class="fixed inset-0 z-40" onclick="handleToggleSettings()"></div>
    <div class="sb-popover space-y-2.5 animate-fade-in">
      <div class="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">${esc(t('languageLabel'))}</div>
      <div class="flex items-center gap-2">${langBtn('en', 'English')}${langBtn('am', 'አማርኛ')}</div>

      <div class="h-px bg-slate-200 dark:bg-slate-800 my-1"></div>

      <button type="button" onclick="handleNav('verify')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition ${state.activeTab === 'verify' ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 font-semibold' : ''}">
        ${icon('user-check', 'w-4 h-4')} <span>${esc(t('inspectorTitle'))}</span>
      </button>
      <button type="button" onclick="handleNav('analytics')" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition ${state.activeTab === 'analytics' ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 font-semibold' : ''}">
        ${icon('bar-chart-3', 'w-4 h-4')} <span>${esc(t('analyticsTab'))}</span>
      </button>
      <button type="button" onclick="handleToggleTheme()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition">
        ${icon(state.theme === 'dark' ? 'sun' : 'moon', 'w-4 h-4 text-amber-500')} <span>${esc(state.theme === 'dark' ? t('lightMode') : t('darkMode'))}</span>
      </button>

      <div class="h-px bg-slate-200 dark:bg-slate-800 my-1"></div>

      <div class="flex items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span>${esc(t('liveLabel'))}</span>
        <span id="header-live-clock" class="font-mono text-slate-800 dark:text-slate-200 tabular-nums">--:--:--</span>
      </div>
      <div class="flex items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
        <span>${esc(t('sessionExpiresIn'))}</span>
        <span id="sb-session-countdown" class="font-mono tabular-nums ${state.sessionSecondsLeft <= 15 ? 'text-red-500' : 'text-amber-600 dark:text-amber-400'}">${state.sessionSecondsLeft}s</span>
      </div>

      <a href="/admin/" class="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#151B23] hover:bg-[#0D1117] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-sm font-semibold transition">
        ${icon('layout-dashboard', 'w-4 h-4')} ${esc(t('adminPanel'))}
      </a>
    </div>` : '';

  const mobileBtn = (key, ic, label, active) => `
    <button type="button" onclick="handleNav('${key}')" ${active ? 'aria-current="page"' : ''} class="sb-bottom-nav-btn${active ? ' is-active' : ''}">
      ${icon(ic, 'w-4 h-4')}
      <span>${esc(label)}</span>
    </button>`;

  return `
    <header class="sb-topbar no-print">
      <div class="sb-topbar-inner">
        <a href="index.php" class="sb-brand" aria-label="${esc(t('brandName'))} — home page">
          <img src="assets/img/smart_bus_emblem.jpg?v=3" alt="Smart Bus Express" class="sb-brand-mark" />
          <span class="sb-brand-name">${esc(t('brandName'))}</span>
        </a>

        <nav class="sb-nav" aria-label="Primary navigation">${navItems}</nav>

        <div class="relative flex items-center gap-2 shrink-0">
          <button type="button" onclick="handleToggleTheme()" class="sb-round" title="${esc(state.theme === 'dark' ? t('lightMode') : t('darkMode'))}" aria-label="${esc(state.theme === 'dark' ? t('lightMode') : t('darkMode'))}">
            ${icon(state.theme === 'dark' ? 'sun' : 'moon', 'w-4 h-4 text-amber-500')}
          </button>
          <button type="button" onclick="handleToggleSettings()" class="sb-round" title="${esc(t('settingsLabel'))}" aria-label="${esc(t('settingsLabel'))}" aria-expanded="${state.settingsOpen ? 'true' : 'false'}">
            ${icon('sliders-horizontal', 'w-4 h-4')}
          </button>
          <a href="/admin/" class="sb-header-cta hidden sm:inline-flex">
            ${icon('layout-dashboard', 'w-3.5 h-3.5')}
            <span>${esc(t('navAdminShort') || 'Admin')}</span>
          </a>
          ${settings}
        </div>
      </div>
    </header>

    <!-- compact mobile bottom navigation -->
    <nav class="sb-bottom-nav no-print" aria-label="Mobile navigation">
      ${mobileBtn('book', 'ticket', t('navBookShort') || 'Book', state.activeTab === 'book')}
      ${mobileBtn('schedule', 'calendar-days', t('navSchedule') || 'Schedule', f && state.fleetViewMode !== 'fleet')}
      ${mobileBtn('trips', 'history', t('navTrips') || 'Trips', state.activeTab === 'history')}
      ${mobileBtn('tracker', 'map-pin', t('navRadarShort') || 'Radar', state.activeTab === 'tracker')}
      ${mobileBtn('verify', 'user-check', t('navInspectorShort') || 'Check', state.activeTab === 'verify')}
    </nav>
  `;
}

/* ==========================================================================
   MEDIA HELPERS — Studio fleet photography & resilient avatar fallback
   ========================================================================== */

const BUS_PHOTOS = {
  'Economy': 'assets/img/tier_economy_modern.jpg',
  'Standard': 'assets/img/tier_standard_express.jpg',
  'Luxury': 'assets/img/tier_luxury_liner.jpg',
  'VIP Premium': 'assets/img/tier_vip_executive.jpg',
  'Fastest': 'assets/img/tier_fastest_bullet.jpg'
};

const BUS_CABIN_PHOTOS = {
  'Economy': 'assets/img/cabin_economy_obsidian.jpg',
  'Standard': 'assets/img/cabin_economy_obsidian.jpg',
  'Luxury': 'assets/img/coach_interior_lounge.jpg',
  'VIP Premium': 'assets/img/cabin_vip_obsidian.jpg',
  'Fastest': 'assets/img/cabin_express_cockpit.jpg'
};

function busMediaSrc(tierKey, view) {
  const mode = view || state.showcaseView || 'exterior';
  if (mode === 'interior') return BUS_CABIN_PHOTOS[tierKey] || BUS_CABIN_PHOTOS['Economy'];
  return BUS_PHOTOS[tierKey] || BUS_PHOTOS['Economy'];
}

function busMediaCaption(tierKey, view) {
  const mode = view || state.showcaseView || 'exterior';
  if (mode === 'interior') {
    return tierKey === 'Fastest' ? 'Fastest Express Cockpit & Lounge' : `${tierKey} Cabin Lounge`;
  }
  return `${tierKey} Studio Exterior`;
}

function handleShowcaseView(mode) {
  state.showcaseView = mode === 'interior' ? 'interior' : 'exterior';
  render();
}

function driverInitials(name) {
  const parts = String(name || 'SB').trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || 'S') + (parts[1]?.[0] || parts[0]?.[1] || 'B');
}

function driverAvatarHtml(src, name, sizeClass = 'w-9 h-9 rounded-full') {
  const initials = esc(driverInitials(name).toUpperCase());
  const alt = esc(name || 'Licensed driver');
  if (src) {
    return `<span class="relative inline-flex ${sizeClass} overflow-hidden shrink-0 sb-avatar-initials" aria-label="${alt}">${initials}<img src="${esc(src)}" alt="${alt}" loading="lazy" referrerpolicy="no-referrer" class="absolute inset-0 w-full h-full object-cover" onerror="this.remove()" /></span>`;
  }
  return `<span class="${sizeClass} sb-avatar-initials" aria-label="${alt}">${initials}</span>`;
}

// 360-degree turntable frame data per service tier (ported from the reference React app).
const TURNABLES = {
  'Economy': {
    yawFrames: [
      { angle: 0,   src: 'assets/img/turntable/bus_economy_1797883433135.jpg', label: 'Front Right' },
      { angle: 48,  src: 'assets/img/turntable/econ_angle_side_right_1797938997166.jpg', label: 'Right Side' },
      { angle: 112, src: 'assets/img/turntable/econ_angle_rear_right_1797938999303.jpg', label: 'Rear Right', flipX: true },
      { angle: 170, src: 'assets/img/turntable/econ_angle_rear_1797938998801.jpg', label: 'Rear View' },
      { angle: 222, src: 'assets/img/turntable/econ_angle_rear_right_1797938999303.jpg', label: 'Rear Left' },
      { angle: 278, src: 'assets/img/turntable/econ_angle_side_left_1797938998154.jpg', label: 'Left Side' },
      { angle: 322, src: 'assets/img/turntable/bus_economy_1797883433135.jpg', label: 'Front Left', flipX: true }
    ],
    top: 'assets/img/turntable/econ_angle_top_1797939000356.jpg',
    bottom: 'assets/img/turntable/econ_angle_bottom_1797939001291.jpg'
  },
  'Standard': {
    yawFrames: [
      { angle: 0,   src: 'assets/img/turntable/bus_standard_1797883431704.jpg', label: 'Front Left' },
      { angle: 90,  src: 'assets/img/turntable/standard_angle_rear_1797939837444.jpg', label: 'Rear Left' },
      { angle: 180, src: 'assets/img/turntable/standard_angle_rear_1797939837444.jpg', label: 'Rear Right', flipX: true },
      { angle: 270, src: 'assets/img/turntable/bus_standard_1797883431704.jpg', label: 'Front Right', flipX: true }
    ],
    top: 'assets/img/turntable/standard_angle_top_1797939841849.jpg',
    bottom: 'assets/img/turntable/standard_angle_bottom_1797939840197.jpg'
  },
  'Luxury': {
    yawFrames: [
      { angle: 0,   src: 'assets/img/turntable/bus_luxury_1797883434509.jpg', label: 'Front Left' },
      { angle: 90,  src: 'assets/img/turntable/luxury_angle_rear_1797939837098.jpg', label: 'Rear Left' },
      { angle: 180, src: 'assets/img/turntable/luxury_angle_rear_1797939837098.jpg', label: 'Rear Right', flipX: true },
      { angle: 270, src: 'assets/img/turntable/bus_luxury_1797883434509.jpg', label: 'Front Right', flipX: true }
    ]
  },
  'VIP Premium': {
    yawFrames: [
      { angle: 0,   src: 'assets/img/turntable/bus_vip_premium_1797883432380.jpg', label: 'Front Left' },
      { angle: 90,  src: 'assets/img/turntable/vip_angle_rear_1797939840227.jpg', label: 'Rear Left' },
      { angle: 180, src: 'assets/img/turntable/vip_angle_rear_1797939840227.jpg', label: 'Rear Right', flipX: true },
      { angle: 270, src: 'assets/img/turntable/bus_vip_premium_1797883432380.jpg', label: 'Front Right', flipX: true }
    ]
  },
  'Fastest': {
    yawFrames: [
      { angle: 0,   src: 'assets/img/turntable/bus_fastest_1797883434246.jpg', label: 'Front Left' },
      { angle: 90,  src: 'assets/img/turntable/fastest_angle_rear_1797939838493.jpg', label: 'Rear Left' },
      { angle: 180, src: 'assets/img/turntable/fastest_angle_rear_1797939838493.jpg', label: 'Rear Right', flipX: true },
      { angle: 270, src: 'assets/img/turntable/bus_fastest_1797883434246.jpg', label: 'Front Right', flipX: true }
    ]
  }
};

function busPhoto(quality) {
  const src = BUS_PHOTOS[quality] || BUS_PHOTOS['Economy'];
  return `<img src="${esc(src)}" alt="${esc(quality)} Smart Bus Express coach" width="1344" height="756" loading="eager" decoding="async"
    class="sb-bus-photo block w-full h-auto aspect-[16/9] object-cover rounded-2xl"
    onerror="this.parentNode.innerHTML = busIllustration(this.dataset.q)" data-q="${esc(quality)}" />`;
}

function busIllustration(quality) {
  const pal = {
    'Economy': ['#1e2530', '#f59e0b', '#d97706'],
    'Standard': ['#eff6ff', '#60a5fa', '#0284c7'],
    'Luxury': ['#fffbeb', '#fbbf24', '#d97706'],
    'VIP Premium': ['#f5f3ff', '#a78bfa', '#7c3aed'],
    'Fastest': ['#fff1f2', '#fb7185', '#e11d48']
  };
  const [base, accent, stripe] = pal[quality] || pal['Economy'];
  const wheel = cx => `
    <circle cx="${cx}" cy="236" r="52" fill="#111921"/>
    <circle cx="${cx}" cy="236" r="42" fill="#1f2937"/>
    <circle cx="${cx}" cy="236" r="28" fill="#e2e8f0"/>
    <circle cx="${cx}" cy="236" r="20" fill="#cbd5e1"/>
    <circle cx="${cx}" cy="236" r="8" fill="#64748b"/>
    ${[0,72,144,216,288].map(a => `<circle cx="${cx + 14 * Math.cos(a * Math.PI / 180)}" cy="${236 + 14 * Math.sin(a * Math.PI / 180)}" r="2.5" fill="#475569"/>`).join('')}`;
  const pillars = [262, 392, 522, 652, 782].map(x => `<rect x="${x}" y="78" width="7" height="74" fill="${base}"/>`).join('');
  const bays = [330, 470, 610].map(x => `<rect x="${x}" y="172" width="120" height="42" rx="6" fill="none" stroke="rgba(15,23,42,.14)" stroke-width="2"/>`).join('');
  return `
  <svg viewBox="0 0 940 305" class="sb-bus w-full h-auto max-h-[250px]" role="img" aria-label="Smart Bus Express coach">
    <defs>
      <linearGradient id="sbBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${base}"/></linearGradient>
      <linearGradient id="sbAcc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${base}"/><stop offset="0.6" stop-color="${accent}"/><stop offset="1" stop-color="${stripe}"/></linearGradient>
      <linearGradient id="sbGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset="1" stop-color="#1e3a5f"/></linearGradient>
    </defs>
    <ellipse cx="480" cy="285" rx="415" ry="14" fill="rgba(15,42,26,.22)"/>
    <rect x="236" y="46" width="136" height="16" rx="8" fill="#1e293b"/>
    <rect x="470" y="38" width="196" height="24" rx="11" fill="#0f172a"/>
    <path d="M70 232 L70 150 C70 98 112 64 172 62 L846 62 Q892 62 894 104 L894 232 Z" fill="url(#sbBody)"/>
    <path d="M240 232 C400 194 565 148 894 120 L894 232 Z" fill="url(#sbAcc)" opacity=".95"/>
    <path d="M240 232 C400 194 565 148 894 120" fill="none" stroke="#ffffff" stroke-width="4.5" opacity=".8"/>
    <path d="M84 158 L84 132 C84 100 112 78 166 76 L172 76 L172 158 Z" fill="url(#sbGlass)"/>
    <path d="M178 158 L178 100 C178 86 186 78 200 78 L868 78 Q884 78 884 94 L884 158 Z" fill="url(#sbGlass)"/>
    ${pillars}
    <path d="M200 78 L345 78 L275 158 L178 158 L178 100 Q178 80 200 78 Z" fill="#ffffff" opacity=".10"/>
    <path d="M90 232 L90 100 Q90 98 94 98 L176 98 L176 232 Z" fill="none" stroke="rgba(15,23,42,.16)" stroke-width="2.5"/>
    <rect x="160" y="160" width="12" height="4" rx="2" fill="#64748b"/>
    ${bays}
    <rect x="70" y="214" width="824" height="22" fill="rgba(15,23,42,.08)"/>
    <rect x="52" y="104" width="20" height="34" rx="5" fill="#1e293b"/>
    <rect x="62" y="205" width="22" height="14" rx="6" fill="#fde047"/>
    <rect x="880" y="196" width="14" height="20" rx="4" fill="#ef4444"/>
    <rect x="66" y="228" width="840" height="9" rx="4" fill="#1e293b"/>
    ${wheel(220)}${wheel(730)}
  </svg>`;
}

function seatCountForBus() {
  return Math.max(1, Number(state.selectedBus && state.selectedBus.totalSeats) || 24);
}

function seatsFreeCount() {
  const total = seatCountForBus();
  const taken = new Set([...INITIAL_BOOKED_SEATS, ...state.takenSeats].filter(n => n >= 1 && n <= total));
  return Math.max(0, total - taken.size);
}

function navRoundBtn(onclick, iconName, label, active, badge) {
  return `<button type="button" onclick="${onclick}" title="${esc(label)}" aria-label="${esc(label)}" class="sb-round ${active ? 'sb-round-active' : ''}">
    ${icon(iconName, 'w-5 h-5')}${badge > 0 ? `<span class="sb-badge">${badge}</span>` : ''}
  </button>`;
}

function navDockBtn(onclick, iconName, shortLabel, fullLabel, active) {
  return `<button type="button" onclick="${onclick}" title="${esc(fullLabel)}" aria-label="${esc(fullLabel)}" ${active ? 'aria-current="page"' : ''} class="sb-dock-btn ${active ? 'is-on' : ''}">
    <span class="sb-dock-ico">${icon(iconName, 'w-4 h-4')}</span>
    <span class="sb-dock-lbl">${esc(shortLabel)}</span>
  </button>`;
}

function handleNav(key) {
  if (key === 'schedule') { state.activeTab = 'fleet'; state.fleetViewMode = 'departures'; }
  else if (key === 'vehicles') { state.activeTab = 'fleet'; state.fleetViewMode = 'fleet'; }
  else if (key === 'trips') { state.activeTab = 'history'; }
  else { state.activeTab = key; }
  state.settingsOpen = false;
  render();
  if (state.activeTab === 'book') refreshTakenSeats(true);
}

function handleToggleSettings() {
  state.settingsOpen = !state.settingsOpen;
  render();
}

function handleQuickRoute(from, to) {
  state.route.from = from;
  state.route.to = to;
  state.selectedTripId = null;
  state.selectedTrip = null;
  playTone('beep');
  render();
  refreshTrips(true);
  refreshTakenSeats(true);
}

/* ==========================================================================
   MAIN CONTENT DISPATCHER
   ========================================================================== */

function renderMain() {
  let content = '';
  switch (state.activeTab) {
    case 'book':
      content = renderBookTab();
      break;
    case 'history':
      content = renderHistoryTab();
      break;
    case 'tracker':
      content = renderTrackerTab();
      break;
    case 'fleet':
      content = renderFleetTab();
      break;
    case 'verify':
      content = renderVerifyTab();
      break;
    case 'analytics':
      content = renderAnalyticsTab();
      break;
    default:
      content = renderBookTab();
  }

  return `
    <main class="flex-1 w-full max-w-[1380px] mx-auto px-5 sm:px-8 pt-6 pb-24 lg:pb-14 sb-main-pad">
      ${content}
    </main>
  `;
}

/* ==========================================================================
   TAB 1: BOOK TICKET
   ========================================================================== */

function renderRoutePickers() {
  const r = state.route;
  const opts = sel => CITIES.map(c => `<option value="${esc(c)}" ${sel === c ? 'selected' : ''}>${esc(c)}</option>`).join('');
  return `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label class="relative block">
        <span class="sr-only">${esc(t('fromCity'))}</span>
        <select id="route-from" onchange="handleRouteChange('from', this.value)" class="sb-select">${opts(r.from)}</select>
        <span class="pointer-events-none absolute right-3.5 top-[1.25rem] -translate-y-1/2 text-slate-700 dark:text-slate-200">${icon('chevron-down', 'w-4 h-4')}</span>
        <span class="block text-[11px] sb-sub pl-4 mt-1">${esc(t('fromCity'))}</span>
      </label>
      <label class="relative block">
        <span class="sr-only">${esc(t('toCity'))}</span>
        <select id="route-to" onchange="handleRouteChange('to', this.value)" class="sb-select">${opts(r.to)}</select>
        <span class="pointer-events-none absolute right-3.5 top-[1.25rem] -translate-y-1/2 text-slate-700 dark:text-slate-200">${icon('chevron-down', 'w-4 h-4')}</span>
        <span class="block text-[11px] sb-sub pl-4 mt-1">${esc(t('toCity'))}</span>
      </label>
    </div>`;
}

// Status filter buttons also filter the seat map. Tap the same button again to show all seats.
function renderSeatLegendCard() {
  const total = seatCountForBus();
  const soldCount = new Set([...INITIAL_BOOKED_SEATS, ...state.takenSeats].filter(n => n >= 1 && n <= total)).size;
  const selectedCount = state.selectedSeats.length;
  const availableCount = Math.max(0, total - soldCount - selectedCount);
  const seatBadgeIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0Z"/><path d="M4 18v2M20 18v2"/></svg>`;
  const item = (key, labelKey, iconClass, count) => {
    const active = state.seatFilter === key;
    return `
      <button type="button" class="sb-seatfilter" data-filter="${key}" onclick="handleSeatFilter('${key}')" aria-pressed="${active}">
        <span class="sb-seatfilter-ico ${iconClass}">${seatBadgeIcon}</span>
        <span class="sb-seatfilter-label">${esc(t(labelKey))}</span>
        <span class="sb-seatfilter-count">${count}</span>
      </button>`;
  };
  return `
    <div class="sb-seatfilters" role="group" aria-label="${esc(t('filterSeatsAria'))}">
      ${item('sold', 'legSold', 'is-sold', soldCount)}
      ${item('selected', 'legSelected', 'is-selected', selectedCount)}
      ${item('available', 'legAvailable', 'is-available', availableCount)}
    </div>`;
}

function renderRouteInfoCard(bare) {
  const r = state.route;
  const bus = state.selectedBus;
  const dist = getRouteDistanceKm(r.from, r.to);
  const stat = (v, l) => `<div class="min-w-0"><div class="sb-title text-xl sm:text-2xl">${v}</div><div class="sb-sub text-xs sm:text-sm">${esc(l)}</div></div>`;
  const body = `
      <div class="flex items-center gap-3 sm:gap-5 flex-wrap">
        <div class="flex items-center gap-3 min-w-0">
          <span class="sb-round shrink-0">${icon('log-out', 'w-5 h-5')}</span>
          <div class="min-w-0"><div class="font-extrabold text-lg text-slate-900 dark:text-white truncate">${esc(r.from)}</div><div class="sb-sub text-sm">${esc(t('startPoint'))}</div></div>
        </div>
        <button type="button" onclick="handleSwapRoute()" class="sb-round shrink-0" title="${esc(t('swapLabel'))}" aria-label="${esc(t('swapLabel'))}">${icon('arrow-left-right', 'w-5 h-5')}</button>
        <div class="min-w-0"><div class="font-extrabold text-lg text-slate-900 dark:text-white truncate">${esc(r.to)}</div><div class="sb-sub text-sm">${esc(t('destination'))}</div></div>
      </div>
      <div class="h-px bg-slate-200 dark:bg-white/10"></div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        ${stat(esc(bus.departureTime), t('departureTime'))}
        ${stat(esc(addHoursToTime(bus.departureTime, bus.baseDurationHours)), t('arrivalTime'))}
        ${stat(seatsFreeCount(), t('seatsAvail'))}
        ${stat(money(dist) + ' km', formatHours(bus.baseDurationHours))}
      </div>`;
  // "bare" = same content without the card wrapper, for use inside the hero
  return bare ? `<div class="space-y-5">${body}</div>` : `<div class="glass-card p-5 sm:p-6 space-y-5">${body}</div>`;
}

function renderTrending() {
  const from = state.route.from;
  const chips = CITIES.filter(c => c !== from).slice(0, 8).map(c => `
    <button type="button" data-from="${esc(from)}" data-to="${esc(c)}" onclick="handleQuickRoute(this.dataset.from, this.dataset.to)" class="sb-chip hover:border-amber-500 dark:hover:border-amber-400 transition">${esc(from)} → ${esc(c)}</button>`).join('');
  return `
    <section class="glass-card overflow-hidden">
      <div class="relative h-44 sm:h-52 w-full overflow-hidden bg-[#0D1117]">
        <img src="assets/img/coach_lineup_obsidian.jpg" alt="Smart Bus Express Obsidian & Amber fleet lineup" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover object-center" />
        <div aria-hidden="true" class="absolute inset-0" style="background:linear-gradient(180deg, rgba(10,13,18,0.22) 0%, rgba(10,13,18,0.88) 100%)"></div>
        <div class="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p class="font-mono text-[11px] uppercase tracking-[0.08em] text-amber-400">National Express Fleet</p>
            <h3 class="mt-1 font-display text-xl sm:text-2xl font-bold text-white">${esc(t('trending'))}</h3>
          </div>
          <span class="font-mono text-xs text-slate-200 tabular-nums">14 cities · Daily departures</span>
        </div>
      </div>
      <div class="p-5 sm:p-6">
        <div class="flex flex-wrap gap-2.5">${chips}</div>
      </div>
    </section>`;
}

const VIDEO_CHAPTERS = [
  { label: 'Economy \u00b7 EthioExpress One', start: 0 },
  { label: 'Standard \u00b7 Rift Valley Liner', start: 3.8 },
  { label: 'Luxury \u00b7 Highland Crown', start: 7.6 },
  { label: 'VIP Premium \u00b7 Sovereign Lounge', start: 11.4 },
  { label: 'Fastest \u00b7 Meridian Bullet', start: 15.2 },
];

function sbHeroChapter(video) {
  const t = (video && video.currentTime) || 0;
  let current = 0;
  for (let i = VIDEO_CHAPTERS.length - 1; i >= 0; i--) {
    if (t >= VIDEO_CHAPTERS[i].start) { current = i; break; }
  }
  const el = document.getElementById('sb-hero-chapter');
  if (el) el.textContent = VIDEO_CHAPTERS[current].label;
}

function sbHeroSync(playing) {
  document.querySelectorAll('.sb-hero-pause').forEach(e => e.classList.toggle('hidden', !playing));
  document.querySelectorAll('.sb-hero-play').forEach(e => e.classList.toggle('hidden', playing));
  const btn = document.getElementById('sb-hero-toggle');
  if (btn) btn.setAttribute('aria-label', playing ? 'Pause background video' : 'Play background video');
}

function sbHeroToggle() {
  const v = document.getElementById('sb-hero-video');
  if (!v) return;
  if (v.paused) { v.play().catch(() => {}); window.__sbHeroUserPaused = false; } else { v.pause(); window.__sbHeroUserPaused = true; }
}

function sbHeroMode(mode) {
  const v = document.getElementById('sb-hero-video');
  const p = document.getElementById('sb-hero-poster');
  const btn = document.getElementById('sb-hero-toggle');
  const mVid = document.getElementById('sb-hm-vid');
  const mImg = document.getElementById('sb-hm-img');
  const showPhoto = mode === 'photo';
  if (v) {
    if (showPhoto) { v.pause(); v.style.opacity = '0'; }
    else { v.style.opacity = '1'; v.play().catch(() => {}); }
  }
  if (p) p.style.display = showPhoto ? 'block' : 'none';
  if (btn) btn.style.display = showPhoto ? 'none' : 'flex';
  const active = 'bg-white text-slate-950';
  const idle = 'bg-black/45 text-white hover:bg-black/70';
  if (mVid) mVid.className = `px-2.5 py-1 rounded-md font-mono text-[11px] font-medium border border-white/20 transition cursor-pointer ${showPhoto ? idle : active}`;
  if (mImg) mImg.className = `px-2.5 py-1 rounded-md font-mono text-[11px] font-medium border border-white/20 transition cursor-pointer ${showPhoto ? active : idle}`;
}

function renderHeroBanner() {
  return `
    <section class="sb-hero-stage flex items-center px-7 py-10 sm:px-12 sm:py-14 lg:px-14 lg:py-16">
      <video
        id="sb-hero-video"
        src="assets/fleet-highway-loop.mp4"
        poster="assets/img/coach_lineup_obsidian.jpg"
        autoplay muted loop playsinline
        preload="metadata"
        ontimeupdate="sbHeroChapter(this)"
        onplay="sbHeroSync(true)"
        onpause="sbHeroSync(false)"
        onerror="sbHeroMode('photo')"
        aria-label="${esc(t('heroImageAlt'))}"
        class="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[58%_54%] transition-opacity duration-300"
      ></video>
      <img id="sb-hero-poster" src="assets/img/coach_lineup_obsidian.jpg" alt="${esc(t('heroImageAlt'))}" referrerpolicy="no-referrer" style="display:none" class="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center" />
      <div aria-hidden="true" class="pointer-events-none absolute inset-0" style="background:linear-gradient(96deg, rgba(8,11,16,0.92) 0%, rgba(8,11,16,0.72) 48%, rgba(8,11,16,0.18) 100%)"></div>
      <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 h-28" style="background:linear-gradient(to top, rgba(8,11,16,0.58), transparent)"></div>

      <div class="relative z-10 max-w-[600px]">
        <p class="font-mono text-[12px] font-medium tracking-[0.06em] uppercase text-amber-400">14 Ethiopian Cities · Instant Digital Boarding</p>
        <h1 class="mt-3 font-display text-[clamp(2rem,3.9vw,3.3rem)] font-bold tracking-[-0.03em] leading-[1.08] text-white" style="text-wrap:balance">${esc(t('heroTitle'))}</h1>
        <p class="mt-4 text-[15px] sm:text-[16px] leading-[1.6] text-slate-200/95 max-w-[52ch]">${esc(t('heroSub'))}</p>
        <div class="mt-7 flex flex-wrap items-center gap-3">
          <button type="button" onclick="var el=document.getElementById('sb-step-1');if(el)el.scrollIntoView({behavior:'smooth',block:'start'})" class="sb-hero-cta-primary">
            ${icon('ticket', 'w-4 h-4')}
            <span>${esc(t('navBuy') || 'Book a Trip')}</span>
          </button>
          <button type="button" onclick="handleNav('tracker')" class="sb-hero-cta-secondary">
            ${icon('map-pin', 'w-4 h-4')}
            <span>${esc(t('liveRadarTitle') || 'Live GPS Radar')}</span>
          </button>
        </div>
      </div>

      <div class="hidden sm:flex items-center gap-1.5 absolute top-5 right-6 z-20">
        <button id="sb-hm-vid" type="button" onclick="sbHeroMode('video')" class="px-2.5 py-1 rounded-md font-mono text-[11px] font-medium border border-white/20 bg-white text-slate-950 transition cursor-pointer">Film</button>
        <button id="sb-hm-img" type="button" onclick="sbHeroMode('photo')" class="px-2.5 py-1 rounded-md font-mono text-[11px] font-medium border border-white/20 bg-black/45 text-white hover:bg-black/70 transition cursor-pointer">Express Photo</button>
      </div>
      <div class="pointer-events-none hidden sm:block absolute bottom-5 right-[4.5rem] z-20">
        <span id="sb-hero-chapter" class="font-mono text-[11px] font-medium text-white/90 bg-black/45 backdrop-blur-sm border border-white/15 px-3 py-1.5 rounded-md whitespace-nowrap">${esc(VIDEO_CHAPTERS[0].label)}</span>
      </div>
      <button id="sb-hero-toggle" type="button" onclick="sbHeroToggle()" aria-label="Pause background video" class="absolute bottom-5 right-6 z-20 w-9 h-9 rounded-lg bg-black/45 hover:bg-black/70 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white cursor-pointer transition-colors">
        <span class="sb-hero-pause"><i data-lucide="pause" class="w-3.5 h-3.5" fill="currentColor"></i></span>
        <span class="sb-hero-play hidden"><i data-lucide="play" class="w-3.5 h-3.5 ml-0.5" fill="currentColor"></i></span>
      </button>
    </section>`;
}

function renderTierShowcase() {
  const bus = state.selectedBus;
  const tierKey = BUS_CLASSES[state.busClass] ? state.busClass : Object.keys(BUS_CLASSES)[0];
  const tier = BUS_CLASSES[tierKey] || {};
  const m = /^(.*?)\s*\((.*)\)\s*$/.exec(bus.busNumber);
  const code = m ? m[1] : bus.busNumber;
  const name = m ? m[2] : bus.model;
  const trip = state.selectedTrip;
  const r = state.route;
  const departure = (trip && trip.departureTime) || bus.departureTime;
  const duration = (trip && trip.durationHours) || bus.baseDurationHours;
  const arrival = (trip && trip.arrivalTime) || addHoursToTime(departure, duration);
  const distance = getRouteDistanceKm(r.from, r.to);
  const openSeats = seatsFreeCount();
  const totalSeats = seatCountForBus();
  const fare = calculateFareBreakdown().unitPrice;
  const keys = Object.keys(BUS_CLASSES);
  const amenities = (tier.amenities || []).slice(0, 4);

  const amenityIcon = label => {
    const s = String(label).toLowerCase();
    if (s.includes('wifi') || s.includes('wi-fi')) return 'wifi';
    if (s.includes('climate') || s.includes('ac') || s.includes('ventilation')) return 'snowflake';
    if (s.includes('usb') || s.includes('outlet') || s.includes('charging')) return 'plug';
    if (s.includes('reclin') || s.includes('seat') || s.includes('legroom')) return 'armchair';
    if (s.includes('snack') || s.includes('drink') || s.includes('meal') || s.includes('coffee')) return 'coffee';
    if (s.includes('luggage') || s.includes('baggage')) return 'briefcase';
    if (s.includes('priority') || s.includes('fast')) return 'zap';
    if (s.includes('lounge') || s.includes('attendant') || s.includes('presidential')) return 'crown';
    if (s.includes('gps') || s.includes('telemetry') || s.includes('safety')) return 'shield-check';
    return 'sparkles';
  };

  const amenityRow = amenities.map(a => `
    <div class="flex items-center gap-2 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-300 min-w-0">
      ${icon(amenityIcon(a), 'w-4 h-4 text-brand-700 dark:text-brand-300 shrink-0')}
      <span class="truncate">${esc(a)}</span>
    </div>`).join('');

  const activeView = state.showcaseView === 'interior' ? 'interior' : 'exterior';
  const tierButtons = keys.map(k => {
    const t = BUS_CLASSES[k] || {};
    const active = k === tierKey;
    const available = tierHasTrip(k);
    return `
      <button type="button" onclick="handleClassSelect('${esc(k)}')" ${available ? '' : 'disabled'} aria-pressed="${active}"
        class="relative px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold whitespace-nowrap transition shrink-0 border ${active ? 'bg-[#151B23] text-white border-[#151B23] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500' : available ? 'bg-transparent text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer' : 'bg-transparent text-slate-300 dark:text-slate-600 border-transparent cursor-not-allowed'}">
        <span>${esc(k)}</span>
        <span class="font-mono text-[11px] opacity-80 ml-1 tabular-nums">${money(t.price)} ETB</span>
      </button>`;
  }).join('');

  const viewThumbs = keys.map(k => {
    const active = k === tierKey;
    const thumbSrc = busMediaSrc(k, activeView);
    return `
      <button type="button" onclick="handleClassSelect('${esc(k)}')"
        class="group relative rounded-lg overflow-hidden border text-left transition cursor-pointer ${active ? 'border-amber-500 ring-2 ring-amber-500/35' : 'border-slate-200 dark:border-slate-800 hover:border-amber-500/60'}">
        <div class="aspect-[16/10] w-full bg-[#0D1117] overflow-hidden">
          <img src="${esc(thumbSrc)}" alt="${esc(busMediaCaption(k, activeView))}" loading="lazy" referrerpolicy="no-referrer"
            class="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105" />
        </div>
        <div class="px-2 py-1.5 bg-white dark:bg-[#11161D]">
          <span class="block text-[11px] font-bold truncate ${active ? 'text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-slate-200'}">${esc(k)}</span>
        </div>
      </button>`;
  }).join('');

  return `
    <section id="sb-tier-showcase" class="glass-card p-6 sm:p-8 space-y-6 overflow-hidden">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0 max-w-2xl">
          <div class="flex flex-wrap items-center gap-2 text-xs font-mono font-medium text-slate-500 dark:text-slate-400">
            <span class="font-semibold text-amber-600 dark:text-amber-400">${esc(tierKey)}</span>
            <span aria-hidden="true">·</span>
            <span>${esc(code)}</span>
            <span aria-hidden="true">·</span>
            <span>${esc(bus.plateNumber)}</span>
            <span aria-hidden="true">·</span>
            <span>${esc(trip && trip.boardingGate ? trip.boardingGate : t('departureGate'))}</span>
          </div>
          <h2 class="mt-2 sb-title text-2xl sm:text-3xl leading-[1.12]">${esc(name)}</h2>
          <p class="mt-2 text-sm leading-relaxed sb-sub max-w-[60ch]">${esc(tier.description || '')}</p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick="handleTierStep(-1)" aria-label="${esc(t('prevTier'))}" class="sb-round w-9 h-9 shrink-0">${icon('chevron-left', 'w-4 h-4')}</button>
          <button type="button" onclick="handleTierStep(1)" aria-label="${esc(t('nextTier'))}" class="sb-round w-9 h-9 shrink-0">${icon('chevron-right', 'w-4 h-4')}</button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-stretch">
        <div class="lg:col-span-7 flex flex-col gap-3.5">
          <div class="relative w-full aspect-[43/24] rounded-xl overflow-hidden bg-[#0D1117] border border-slate-200 dark:border-slate-800 group">
            <img id="sb-showcase-img"
              src="${esc(busMediaSrc(tierKey, activeView))}"
              alt="${esc(busMediaCaption(tierKey, activeView))}"
              loading="eager" decoding="async" referrerpolicy="no-referrer"
              class="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]" />
            <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 h-20" style="background:linear-gradient(to top, rgba(8,11,16,0.85), transparent)"></div>
            <div class="absolute top-3.5 left-3.5 flex items-center gap-1.5 z-10">
              <button id="sb-sv-ext" type="button" onclick="handleShowcaseView('exterior')" class="px-3 py-1.5 rounded-md text-xs font-semibold transition border border-white/20 ${activeView === 'exterior' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-black/60 text-white hover:bg-black/80'}">Exterior</button>
              <button id="sb-sv-int" type="button" onclick="handleShowcaseView('interior')" class="px-3 py-1.5 rounded-md text-xs font-semibold transition border border-white/20 ${activeView === 'interior' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-black/60 text-white hover:bg-black/80'}">Cabin Lounge</button>
            </div>
            <div class="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-5 pb-3.5 z-10">
              <span id="sb-showcase-cap" class="text-white text-xs font-semibold">${esc(busMediaCaption(tierKey, activeView))}</span>
              <span class="font-mono text-xs text-white/90 tabular-nums">${esc(String(openSeats))} ${esc(t('seatsShort'))} · ${esc(String(distance))} km</span>
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>${activeView === 'interior' ? 'All 5 Coach Cabin Lounges' : 'All 5 Coach Exteriors'}</span>
              <span>Click any coach</span>
            </div>
            <div class="grid grid-cols-5 gap-2">${viewThumbs}</div>
          </div>

          <div class="grid grid-cols-2 xl:grid-cols-4 gap-3 pt-1">${amenityRow}</div>
        </div>

        <div class="lg:col-span-5 flex flex-col justify-between gap-6 py-1">
          <div>
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2 min-w-0">
                <div class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">${icon('log-out', 'w-4 h-4')}</div>
                <div class="min-w-0">
                  <p class="sb-title text-base sm:text-lg whitespace-nowrap">${esc(r.from)}</p>
                  <p class="sb-sub text-[11px]">${esc(t('startPoint'))}</p>
                </div>
              </div>
              <button type="button" onclick="handleSwapRoute()" title="${esc(t('swapLabel'))}" aria-label="${esc(t('swapLabel'))}" class="sb-round w-9 h-9 shrink-0">${icon('arrow-left-right', 'w-4 h-4')}</button>
              <div class="text-right min-w-0">
                <p class="sb-title text-base sm:text-lg whitespace-nowrap">${esc(r.to)}</p>
                <p class="sb-sub text-[11px]">${esc(t('destination'))}</p>
              </div>
            </div>

            <div class="mt-5 flex items-center gap-3">
              <span class="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
              <div class="flex-1 h-[2px] border-b-2 border-dashed border-slate-300 dark:border-white/20 relative">
                <span class="absolute top-1/2 -translate-y-1/2 left-[55%] -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 ring-4 ring-amber-500/20"></span>
              </div>
              <span class="text-xs font-bold sb-sub tabular-nums whitespace-nowrap">${esc(formatHours(duration))}</span>
              <span class="w-2 h-2 rounded-full border-2 border-[#151B23] dark:border-amber-400 shrink-0"></span>
            </div>
          </div>

          <div class="h-px bg-slate-200 dark:bg-white/10"></div>

          <div class="grid grid-cols-2 gap-x-6 gap-y-5">
            <div><p class="sb-title text-xl sm:text-2xl tabular-nums leading-tight">${esc(departure)}</p><p class="sb-sub text-xs mt-1">${esc(t('departureTime'))}</p></div>
            <div><p class="sb-title text-xl sm:text-2xl tabular-nums leading-tight">${esc(arrival)}</p><p class="sb-sub text-xs mt-1">${esc(t('arrivalTime'))}</p></div>
            <div><p class="sb-title text-xl sm:text-2xl tabular-nums leading-tight">${esc(String(openSeats))}<span class="text-sm font-semibold sb-sub ml-1.5">/ ${esc(String(totalSeats))}</span></p><p class="sb-sub text-xs mt-1">${esc(t('seatsAvail'))}</p></div>
            <div><p class="sb-title text-xl sm:text-2xl tabular-nums leading-tight">${money(distance)} km</p><p class="sb-sub text-xs mt-1">${esc(t('tripDuration'))} · ${esc(formatHours(duration))}</p></div>
          </div>

          <div class="h-px bg-slate-200 dark:bg-white/10"></div>

          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="sb-sub text-xs">${esc(tierKey)} ${esc(t('perSeat'))}</p>
              <p class="sb-title text-2xl sm:text-3xl tabular-nums leading-none mt-1">${money(fare)}<span class="text-sm font-semibold sb-sub ml-1.5">ETB</span></p>
            </div>
            <div class="text-right min-w-0">
              <p class="sb-sub text-xs">${esc(t('serviceHighlights'))}</p>
              <p class="text-[13px] font-bold text-amber-600 dark:text-amber-400 mt-1 leading-snug">${esc((tier.amenities || []).slice(0, 2).join(' · '))}</p>
            </div>
          </div>
        </div>
      </div>

      <div class="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 overflow-x-auto max-w-full">${tierButtons}</div>
        <span class="inline-flex items-center gap-1.5 text-xs font-medium sb-sub whitespace-nowrap">${icon('shield-check', 'w-3.5 h-3.5 text-amber-600 dark:text-amber-400')} ${esc(t('instantTicket'))}</span>
      </div>
    </section>`;
}

function tierHasTrip(tierKey) {
  return !!fleetBusForTier(tierKey);
}

function handleTierStep(dir) {
  const keys = Object.keys(BUS_CLASSES);
  if (!keys.length) return;
  const start = Math.max(0, keys.indexOf(state.busClass));
  for (let step = 1; step <= keys.length; step++) {
    const next = keys[(start + dir * step + keys.length * 4) % keys.length];
    if (tierHasTrip(next)) {
      handleClassSelect(next);
      return;
    }
  }
}

function renderFleetClassStrip() {
  const keys = Object.keys(BUS_CLASSES);
  const activeView = state.showcaseView === 'interior' ? 'interior' : 'exterior';
  const cards = keys.map(k => {
    const cls = BUS_CLASSES[k] || {};
    const photo = busMediaSrc(k, activeView);
    const active = k === state.busClass;
    return `
      <button type="button" onclick="handleClassSelect('${esc(k)}');var el=document.getElementById('sb-tier-showcase');if(el)el.scrollIntoView({behavior:'smooth',block:'start'})"
        class="text-left group overflow-hidden rounded-xl border transition bg-white dark:bg-[#11161D] cursor-pointer ${active ? 'border-amber-500 ring-2 ring-amber-500/30' : 'border-slate-200 dark:border-slate-800 hover:border-amber-500/60'}">
        <div class="aspect-[4/3] w-full overflow-hidden bg-[#0D1117]">
          <img src="${esc(photo)}" alt="${esc(busMediaCaption(k, activeView))}" loading="lazy" referrerpolicy="no-referrer"
            class="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105" />
        </div>
        <div class="p-3.5">
          <div class="flex items-baseline justify-between gap-2">
            <span class="font-display font-bold text-sm text-slate-900 dark:text-white truncate">${esc(k)}</span>
            <span class="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap">${money(cls.price)} ETB</span>
          </div>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">${esc(activeView === 'interior' ? busMediaCaption(k, 'interior') : (cls.amenities || []).slice(0, 2).join(' · '))}</p>
        </div>
      </button>`;
  }).join('');

  return `
    <section class="space-y-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p class="font-mono text-[11px] uppercase tracking-[0.08em] text-amber-600 dark:text-amber-400">2026 Studio Fleet</p>
          <h2 class="mt-1 sb-title text-2xl">Five coach classes, one standard</h2>
        </div>
        <div class="flex items-center gap-3">
          <div class="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161D] p-1 gap-1">
            <button type="button" onclick="handleShowcaseView('exterior')" class="px-3 py-1 rounded-md text-xs font-semibold transition ${activeView === 'exterior' ? 'bg-[#151B23] text-white dark:bg-amber-500 dark:text-slate-950' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}">Exterior</button>
            <button type="button" onclick="handleShowcaseView('interior')" class="px-3 py-1 rounded-md text-xs font-semibold transition ${activeView === 'interior' ? 'bg-[#151B23] text-white dark:bg-amber-500 dark:text-slate-950' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}">Cabin Lounge</button>
          </div>
          <button type="button" onclick="handleNav('vehicles')" class="text-sm font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap">View all 10 coaches →</button>
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">${cards}</div>
    </section>`;
}

function renderExperienceShowcase() {
  return `
    <section class="space-y-4">
      <div>
        <p class="font-mono text-[11px] uppercase tracking-[0.08em] text-amber-600 dark:text-amber-400">Cabin &amp; Coach Craft</p>
        <h2 class="mt-1 sb-title text-2xl">Inside every obsidian &amp; amber coach class</h2>
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <article class="glass-card overflow-hidden flex flex-col">
          <div class="aspect-[16/10] overflow-hidden bg-[#0D1117]">
            <img src="assets/img/cabin_economy_obsidian.jpg" alt="Economy and Standard obsidian cabin seating" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover" />
          </div>
          <div class="p-5 flex-1 flex flex-col">
            <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white">Economy &amp; Standard Cabin</h3>
            <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">Clean charcoal ergonomic seats with amber stitch trim, individual USB-C charging, overhead storage, and dual-zone climate control.</p>
          </div>
        </article>

        <article class="glass-card overflow-hidden flex flex-col">
          <div class="aspect-[16/10] overflow-hidden bg-[#0D1117]">
            <img src="assets/img/cabin_vip_obsidian.jpg" alt="VIP Premium obsidian executive reclining lounge" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover" />
          </div>
          <div class="p-5 flex-1 flex flex-col">
            <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white">VIP Premium Executive Lounge</h3>
            <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">Wide obsidian leather recliners with warm amber cove lighting, Starlink Wi-Fi, 240V outlets, and hot coffee service.</p>
          </div>
        </article>

        <article class="glass-card overflow-hidden flex flex-col">
          <div class="aspect-[16/10] overflow-hidden bg-[#0D1117]">
            <img src="assets/img/cabin_express_cockpit.jpg" alt="Fastest Express digital cockpit and lounge" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover" />
          </div>
          <div class="p-5 flex-1 flex-col flex">
            <h3 class="font-display font-bold text-lg text-slate-900 dark:text-white">Fastest Express Cockpit &amp; Suite</h3>
            <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">Live telemetry instrumentation, governed 80 km/h cruise safety systems, and non-stop flagship comfort across every corridor.</p>
          </div>
        </article>
      </div>

      <div class="glass-card p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5">
        <img src="assets/img/driver_portrait_lead.jpg" alt="Lead Captain Dawit Haile" loading="lazy" referrerpolicy="no-referrer" class="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
        <div class="flex-1 text-center sm:text-left">
          <p class="font-mono text-[11px] uppercase tracking-[0.08em] text-amber-600 dark:text-amber-400">Safety &amp; Dispatch Lead</p>
          <h3 class="mt-1 font-display font-bold text-xl text-slate-900 dark:text-white">Driven by licensed intercity captains</h3>
          <p class="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-[60ch]">Captain Dawit Haile and our 10-captain fleet hold 4.8+ passenger ratings across thousands of completed highway departures with dual-driver rotation on long corridors.</p>
        </div>
        <div class="flex items-center gap-6 shrink-0 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 pt-4 sm:pt-0 sm:pl-6">
          <div class="text-center">
            <p class="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">612</p>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Lead trips</p>
          </div>
          <div class="text-center">
            <p class="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">4.9</p>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Avg rating</p>
          </div>
        </div>
      </div>
    </section>`;
}

function renderBookTab() {
  if (state.issuedTicket) {
    return `
      <div class="space-y-6 max-w-4xl mx-auto">
        ${renderIssuedTicketView(state.issuedTicket)}
      </div>
    `;
  }

  return `
    <div class="max-w-6xl mx-auto space-y-8">

      <!-- HERO: cinematic video + highway backdrop -->
      ${renderHeroBanner()}

      <!-- STUDIO COACH GALLERY: exterior + cabin toggle -->
      ${renderTierShowcase()}

      <!-- ALL 5 FLEET CLASSES PHOTO STRIP -->
      ${renderFleetClassStrip()}

      ${renderBookingStepper()}

      <!-- STEPS 1 -> 6, in reading order -->
      ${renderStepRoute()}
      ${renderStepBusClass()}
      ${renderStepSeatSelection()}
      ${renderStepPassenger()}
      ${renderStepExtrasAndReview()}
      ${renderStepPaymentMethod()}

      <!-- EDITORIAL EXPERIENCE: Cabin, Terminals, Highways & Lead Captain -->
      ${renderExperienceShowcase()}

      ${renderTrending()}
    </div>
  `;
}

function renderBookingStepper() {
  const steps = [
    ['sb-step-1', '1', t('stepShortRoute'), 'map-pin'],
    ['sb-step-2', '2', t('stepShortTier'), 'bus'],
    ['sb-step-3', '3', t('stepShortSeats'), 'armchair'],
    ['sb-step-4', '4', t('stepShortPassenger'), 'user'],
    ['sb-step-5', '5', t('stepShortExtras'), 'plus-circle'],
    ['sb-step-6', '6', t('stepShortPay'), 'credit-card']
  ];
  return `
    <nav class="sb-stepper" aria-label="${esc(t('bookingSteps'))}">
      <span class="sb-stepper-title">${esc(t('bookingSteps'))}</span>
      <div class="sb-stepper-list">
        ${steps.map(s => `<button type="button" class="sb-step" onclick="document.getElementById('${s[0]}').scrollIntoView({behavior:'smooth', block:'start'})" aria-label="${s[1]}. ${esc(s[2])}">${icon(s[3], 'w-4 h-4')}<span class="sb-step-num">${s[1]}</span><span>${esc(s[2])}</span></button>`).join('')}
      </div>
    </nav>
  `;
}

function renderValidationErrorBanner() {
  if (!state.validationError) return '';
  return `
    <div class="p-4 bg-red-50 dark:bg-red-950/40 border-l-4 border-red-500 rounded-2xl text-red-800 dark:text-red-300 flex items-start gap-3 shadow-md animate-shake">
      ${icon('alert-circle', 'w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5')}
      <div class="flex-1">
        <h4 class="font-bold text-sm">${esc(t('checkFieldsTitle'))}</h4>
        <p class="text-xs text-red-700 dark:text-red-300 mt-0.5">${esc(state.validationError)}</p>
      </div>
      <button onclick="handleClearError()" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
        ${icon('x', 'w-4 h-4')}
      </button>
    </div>
  `;
}

/* ---- STEP 1: ROUTE & TRAVEL DATE ---- */

function renderStepRoute() {
  const r = state.route;
  const dist = getRouteDistanceKm(r.from, r.to);
  const destWeather = CITY_WEATHER[r.to] || { temp: '25°C', condition: 'Pleasant', icon: 'sun' };

  return `
    <div id="sb-step-1" class="glass-card rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm border">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm">
            1
          </div>
          <div>
            <h2 class="text-lg font-bold font-display text-slate-900 dark:text-white">${esc(t('step1Title'))}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('step1Sub'))}</p>
          </div>
        </div>

        <!-- Trip Type: One-Way vs Round-Trip -->
        <div class="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60 text-xs font-bold">
          <button type="button" onclick="handleTripTypeChange('one-way')" class="px-3 py-1.5 rounded-lg transition ${state.tripType === 'one-way' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}">
            ${esc(t('oneWay'))}
          </button>
          <button type="button" onclick="handleTripTypeChange('round-trip')" class="px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${state.tripType === 'round-trip' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}">
            <span>${esc(t('roundTrip'))}</span>
            <span class="w-2 h-2 rounded-full bg-amber-400"></span>
          </button>
        </div>
      </div>

      ${renderRoutePickers()}

      <!-- Travel Dates -->
      <div class="grid grid-cols-1 ${state.tripType === 'round-trip' ? 'sm:grid-cols-2' : 'sm:grid-cols-1'} gap-4 pt-1">
        
        <div>
          <label for="travel-date" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('travelDate'))} *
          </label>
          <div class="flex flex-col sm:flex-row gap-2">
            <div class="relative flex-1">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                ${icon('calendar', 'w-4 h-4')}
              </div>
              <input id="travel-date" type="date" value="${esc(r.travelDate)}" min="${todayStr(0)}" onchange="handleRouteChange('travelDate', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white" />
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="handleQuickDate(0)" class="px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition">${esc(t('today'))}</button>
              <button type="button" onclick="handleQuickDate(1)" class="px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition">${esc(t('tomorrow'))}</button>
              <button type="button" onclick="handleQuickDate(2)" class="px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition">${esc(t('plus2Days'))}</button>
            </div>
          </div>
        </div>

        ${state.tripType === 'round-trip' ? `
          <div class="animate-fade-in">
            <label for="return-date" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              ${esc(t('returnDiscountNote'))}
            </label>
            <div class="relative">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-500">
                ${icon('calendar-check', 'w-4 h-4')}
              </div>
              <input id="return-date" type="date" value="${esc(r.returnDate)}" min="${esc(r.travelDate)}" onchange="handleRouteChange('returnDate', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition text-slate-900 dark:text-white" />
            </div>
          </div>
        ` : ''}

      </div>

      <!-- Route Highlights, Distance & Weather Bar -->
      <div class="p-4 rounded-2xl bg-gradient-to-r from-brand-50/70 via-amber-50/40 to-slate-50 dark:from-brand-950/30 dark:via-slate-800/50 dark:to-slate-800/30 border border-brand-200/80 dark:border-brand-800/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-mono">
        <div class="flex items-center gap-3">
          <div class="p-2.5 rounded-xl bg-brand-500/10 text-brand-700 dark:text-brand-300">
            ${icon('navigation', 'w-4 h-4')}
          </div>
          <div>
            <span class="text-slate-500 dark:text-slate-400 block font-semibold uppercase tracking-wider">${esc(t('estCorridor'))}</span>
            <span class="font-bold text-sm text-slate-900 dark:text-white font-sans">${esc(r.from)} ➔ ${esc(r.to)}</span>
            <span class="text-brand-700 dark:text-brand-300 font-bold ml-2">(${money(dist)} km)</span>
          </div>
        </div>

        <div class="flex items-center gap-3 self-stretch sm:self-auto justify-between sm:justify-end border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-200 dark:border-slate-700">
          <div class="flex items-center gap-2">
            <span class="text-amber-500">${icon(esc(destWeather.icon || 'sun'), 'w-4 h-4')}</span>
            <div>
              <span class="text-slate-500 dark:text-slate-400 block text-[10px] uppercase">${esc(r.to)} ${esc(t('forecastLabel'))}</span>
              <span class="font-bold text-slate-800 dark:text-slate-200">${esc(destWeather.temp)} • ${esc(destWeather.condition)}</span>
            </div>
          </div>
        </div>
      </div>

    </div>
  `;
}

/* ---- STEP 2: INTERACTIVE COACH SEAT MAP ---- */

function seatChairSvg(seatNumber, chairState, is3d) {
  const p = chairState === 'selected'
    ? { top: '#24DF67', bot: '#0CB347', stroke: '#09963A', head: '#DDFCE8', hStroke: '#0CB347', arm: '#0AA340', cush: '#17CF58', text: '#FFFFFF', shadow: 'drop-shadow(0 7px 9px rgba(16, 202, 82, 0.34))' }
    : chairState === 'sold'
      ? { top: '#FF8680', bot: '#E05751', stroke: '#CC4640', head: '#FFE2E0', hStroke: '#D9534D', arm: '#D64C46', cush: '#F56E68', text: '#FFFFFF', shadow: 'drop-shadow(0 6px 8px rgba(247, 113, 107, 0.3))' }
      : { top: '#FFFFFF', bot: '#E8EEF5', stroke: '#B8C5D6', head: '#FFFFFF', hStroke: '#CBD5E1', arm: '#DDE5EE', cush: '#F8FAFC', text: '#0F172A', shadow: 'drop-shadow(0 5px 7px rgba(15, 23, 42, 0.09))' };

  const g1 = `sb-chair-grad-${chairState}-${seatNumber}`;
  const g2 = `sb-chair-cush-${chairState}-${seatNumber}`;
  const shadow = is3d
    ? `<rect x="11" y="55" width="42" height="9" rx="4.5" fill="${chairState === 'available' ? '#CBD5E1' : p.stroke}" opacity="0.52"/>`
    : '';
  const strike = chairState === 'sold' ? ' text-decoration="line-through"' : '';

  return `<svg viewBox="0 0 64 68" aria-hidden="true"${is3d ? ` style="filter:${p.shadow}"` : ''}>
    <defs>
      <linearGradient id="${g1}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.top}"/><stop offset="100%" stop-color="${p.bot}"/></linearGradient>
      <linearGradient id="${g2}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.cush}"/><stop offset="100%" stop-color="${p.bot}"/></linearGradient>
    </defs>
    ${shadow}
    <rect x="4" y="25" width="8" height="29" rx="4" fill="${p.arm}" stroke="${p.stroke}" stroke-width="1.2"/>
    <rect x="52" y="25" width="8" height="29" rx="4" fill="${p.arm}" stroke="${p.stroke}" stroke-width="1.2"/>
    <rect x="11" y="36" width="42" height="22" rx="7.5" fill="url(#${g2})" stroke="${p.stroke}" stroke-width="1.35"/>
    <path d="M17 50.5H47" stroke="${p.stroke}" stroke-width="1" stroke-linecap="round" opacity="0.3"/>
    <path d="M11.5 16C11.5 9.5 17.5 4.5 32 4.5C46.5 4.5 52.5 9.5 52.5 16V36C52.5 39.2 49.8 41.5 46.5 41.5H17.5C14.2 41.5 11.5 39.2 11.5 36V16Z" fill="url(#${g1})" stroke="${p.stroke}" stroke-width="1.35"/>
    <rect x="19" y="7.5" width="26" height="8" rx="3.5" fill="${p.head}" stroke="${p.hStroke}" stroke-width="1" opacity="0.96"/>
    <text x="32" y="29.5" text-anchor="middle" dominant-baseline="central" fill="${p.text}" font-size="14.5" font-weight="700" font-family="Plus Jakarta Sans, ui-sans-serif, sans-serif" style="font-variant-numeric:tabular-nums"${strike}>${seatNumber}</text>
  </svg>`;
}

function renderStepSeatPicker() {
  const totalSeats = seatCountForBus();
  const is3d = state.seatViewMode !== '2d';
  const seatsList = Array.from({ length: totalSeats }, (_, idx) => {
    const num = idx + 1;
    const col = (idx % 4) + 1;
    const isSold = isSeatTaken(num);
    const isSelected = state.selectedSeats.includes(num);
    return {
      num,
      label: String(num).padStart(2, '0'),
      rowNum: Math.floor(idx / 4) + 1,
      position: (col === 1 || col === 4) ? 'Window' : 'Aisle',
      state: isSold ? 'sold' : isSelected ? 'selected' : 'available'
    };
  });

  const rowNums = [...new Set(seatsList.map(s => s.rowNum))];
  const rows = rowNums.map(rowNum => {
    const rowSeats = seatsList.filter(s => s.rowNum === rowNum);
    const cells = rowSeats.map((seat, idx) => {
      const isSold = seat.state === 'sold';
      const isSelected = seat.state === 'selected';
      const matches = state.seatFilter === 'all' || state.seatFilter === seat.state;
      const label = { sold: t('legSold'), selected: t('legSelected'), available: t('legAvailable') }[seat.state];
      const cls = 'sb-chair' + (isSold ? ' is-sold' : '') + (matches ? (state.seatFilter !== 'all' ? ' is-highlighted' : '') : ' is-dimmed');
      return `${idx === 2 ? '<div class="sb-coach-aisle" aria-hidden="true"></div>' : ''}
        <button type="button" onclick="handleToggleSeat(${seat.num})" ${isSold ? 'disabled' : ''} aria-pressed="${isSelected}" aria-label="${esc(t('seatWord'))} ${seat.label}, ${esc(seat.position)}, ${esc(label)}" class="${cls}">${seatChairSvg(seat.label, seat.state, is3d)}</button>`;
    }).join('');
    return `<div class="sb-coach-row">${cells}</div>`;
  }).join('');

  const wheel = `<svg viewBox="0 0 32 32" class="sb-coach-wheel" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${esc(t('driverSeatAria'))}"><circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="3"/><path d="M16 19v9"/><path d="M4.6 12.6l8.5 2.4"/><path d="M27.4 12.6l-8.5 2.4"/></svg>`;

  return `
    <div class="sb-coach-perspective">
      <div class="sb-coach-box ${is3d ? 'is-3d' : ''}" role="group" aria-label="${totalSeats}-seat coach layout">
        <div class="sb-coach-front">
          <div class="sb-coach-toggle" role="group" aria-label="${esc(t('seatViewModeAria'))}">
            <button type="button" class="sb-coach-toggle-btn ${!is3d ? 'is-active' : ''}" aria-pressed="${!is3d}" onclick="handleSeatViewMode('2d')">2D</button>
            <button type="button" class="sb-coach-toggle-btn ${is3d ? 'is-active' : ''}" aria-pressed="${is3d}" onclick="handleSeatViewMode('3d')">3D</button>
          </div>
          ${wheel}
        </div>
        <div class="sb-coach-grid">${rows}</div>
        <p class="sb-coach-rear">${esc(state.selectedBus.restroom ? t('restroomOnboard') : t('luggageRear'))}</p>
      </div>
    </div>
  `;
}

/* ---- STEP 2: BUS QUALITY TIER ---- */

function renderStepBusClass() {
  const selectedTrip = state.selectedTrip;
  const selectedClass = selectedTrip ? selectedTrip.classCode : null;

  const classTiles = Object.keys(BUS_CLASSES).map(tierKey => {
    const tier = BUS_CLASSES[tierKey];
    const available = tierHasTrip(tierKey);
    const isSelected = available && selectedClass === tierKey;

    const amenitiesList = (tier.amenities || []).slice(0, 2).map(a => `
      <div class="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
        <span class="w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0"></span>
        <span class="truncate">${esc(a)}</span>
      </div>
    `).join('');

    return `
      <button type="button" data-tier="${esc(tierKey)}" onclick="handleClassSelect(this.dataset.tier)" ${available ? '' : 'disabled'} aria-pressed="${isSelected}" class="group relative w-full text-left overflow-hidden rounded-xl border transition-all duration-200 flex flex-col justify-between ${
        isSelected
          ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 ring-1 ring-amber-500/30'
          : available
            ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161D] hover:border-amber-500/60 cursor-pointer'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 opacity-60 cursor-not-allowed'
      }">
        <span class="relative block aspect-[16/10] w-full overflow-hidden bg-[#0D1117]">
          <img src="${esc(busMediaSrc(tierKey, state.showcaseView))}" alt="${esc(tierKey)} coach" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105" />
          ${isSelected ? `
            <span class="absolute top-2.5 right-2.5 w-6 h-6 rounded-md bg-amber-500 text-slate-950 flex items-center justify-center" aria-hidden="true">
              ${icon('check', 'w-3.5 h-3.5')}
            </span>
          ` : ''}
        </span>

        <span class="block p-3.5 flex-1 flex flex-col justify-between w-full">
          <span class="block">
            <span class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-900 dark:text-white">${esc(tierKey)}</span>
              <span class="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">${esc(tier.code)}</span>
            </span>

            <span class="block mt-2">
              <span class="flex items-baseline gap-1">
                <span class="text-xl font-bold font-display text-slate-900 dark:text-white tabular-nums">${money(tier.price)}</span>
                <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">${esc(t('perSeat'))}</span>
              </span>
              <span class="block text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">${esc(tier.description)}</span>
              ${available ? '' : `<span class="block text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 mt-1 truncate">${esc(t('tierUnavailable'))}</span>`}
            </span>
          </span>

          <span class="block mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
            ${amenitiesList}
          </span>
        </span>
      </button>
    `;
  }).join('');

  let assignmentBox = '';
  if (selectedTrip) {
    const bus = state.selectedBus || {};
    const driverName = selectedTrip.driverName || bus.driverName || '';
    const driverAvatar = selectedTrip.driverAvatar || bus.driverAvatar || '';
    const rating = selectedTrip.rating != null ? selectedTrip.rating : (bus.rating || 0);
    const departureTime = selectedTrip.departureTime || bus.departureTime || '';
    const durationHours = selectedTrip.durationHours || bus.baseDurationHours || 0;
    const arrivalTime = selectedTrip.arrivalTime || addHoursToTime(departureTime, durationHours);
    const capacity = selectedTrip.totalSeats || seatCountForBus();

    assignmentBox = `
      <div class="p-3 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold shrink-0">
            ${icon('bus', 'w-5 h-5')}
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-bold text-slate-900 dark:text-white text-[13px] font-display truncate">${esc(selectedTrip.busNumber || '')}</span>
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold truncate">${esc(selectedTrip.model || '')}</span>
            </div>
            <p class="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">${esc(t('regPlate'))}: <strong class="text-slate-800 dark:text-slate-200">${esc(selectedTrip.plateNumber || '')}</strong></p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 shrink-0">
          ${driverAvatarHtml(driverAvatar, driverName, 'w-9 h-9 rounded-full')}
          <div class="min-w-0">
            <span class="text-[10px] text-slate-400 block font-mono font-medium leading-tight">${esc(t('certifiedDriver'))}</span>
            <span class="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
              <span class="truncate">${esc(driverName)}</span>
              <span class="text-amber-500 flex items-center gap-0.5 shrink-0">${icon('star', 'w-3 h-3 fill-amber-400')} ${esc(String(rating))}</span>
            </span>
          </div>
        </div>

        <div class="flex items-center gap-x-3 gap-y-1 flex-wrap text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
          <span class="flex items-center gap-1">${icon('clock', 'w-3.5 h-3.5 text-brand-500')} ${esc(departureTime)}</span>
          <span class="text-slate-400">${icon('arrow-right', 'w-3.5 h-3.5')}</span>
          <span class="flex items-center gap-1">${icon('flag', 'w-3.5 h-3.5 text-cyan-500')} ${esc(arrivalTime)}</span>
          <span class="flex items-center gap-1">${icon('hourglass', 'w-3.5 h-3.5 text-amber-500')} ${esc(formatHours(durationHours))}</span>
          <span class="flex items-center gap-1">${icon('users', 'w-3.5 h-3.5 text-purple-500')} ${esc(String(capacity))} ${esc(t('reclinersLabel'))}</span>
        </div>
      </div>
    `;
  } else if (state.tripsLoading) {
    assignmentBox = `
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2">
        ${icon('clock', 'w-4 h-4 text-brand-500')} ${esc(t('tierLoading'))}
      </div>`;
  } else {
    const hasBookable = Array.isArray(state.availableTrips) && state.availableTrips.some(tr => tr.bookable);
    assignmentBox = hasBookable
      ? `
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
        ${icon('mouse-pointer-click', 'w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0')} ${esc(t('tierSelectPrompt'))}
      </div>`
      : `
      <div class="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
        ${icon('alert-circle', 'w-4 h-4 shrink-0')} ${esc(t('tierNoTrips'))}
      </div>`;
  }

  return `
    <div id="sb-step-2" class="glass-card rounded-3xl p-6 sm:p-8 space-y-5 shadow-sm border">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm">
            2
          </div>
          <div>
            <h2 class="text-lg font-bold font-display text-slate-900 dark:text-white">${esc(t('step2Title'))}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('step2Sub'))}</p>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        ${classTiles}
      </div>

      ${assignmentBox}
    </div>
  `;
}

/* ---- STEP 3: SEAT SELECTION ---- */

function renderStepSeatSelection() {
  return `
    <div id="sb-step-3" class="sb-seatstep">
      <header class="sb-seatstep-head">
        <div class="sb-seatstep-headleft">
          <div class="sb-seatstep-badge" aria-hidden="true">3</div>
          <div>
            <h2 class="sb-seatstep-title">${esc(t('step3Title'))}</h2>
            <p class="sb-seatstep-sub">${esc(t('step3Sub'))}</p>
          </div>
        </div>
        <div class="sb-seatstep-photo">
          <img src="assets/img/cabin_vip_obsidian.jpg" alt="${esc(t('seatPhotoAlt'))}" loading="eager" decoding="async" referrerpolicy="no-referrer" />
        </div>
      </header>
      <hr class="sb-seatstep-divider" />
      ${renderSeatLegendCard()}
      <hr class="sb-seatstep-divider" />
      <div class="sb-seatworkspace">
        ${renderStepSeatPicker()}
        ${renderSeatSummary()}
      </div>
    </div>
  `;
}

function renderSeatSummary() {
  const b = calculateFareBreakdown();
  const seats = state.selectedSeats.slice().sort((a, b) => a - b);
  const chips = seats.length
    ? `<div class="sb-seatsummary-chips">${seats.map(s => {
        const label = String(s).padStart(2, '0');
        return `<button type="button" onclick="handleToggleSeat(${s})" aria-label="${esc(t('removeSeatAria'))} ${label}" class="sb-seat-chip"><span>${esc(t('seatWord'))} ${label}</span>${icon('x', 'w-3 h-3')}</button>`;
      }).join('')}</div>`
    : `<p class="sb-seatsummary-empty">${esc(tr('No seat selected yet. Tap a white seat on the map.'))}</p>`;
  const metric = (value, label) => `<div><p class="sb-metric-value">${esc(value)}</p><p class="sb-metric-label">${esc(label)}</p></div>`;

  return `
    <aside class="sb-seatsummary" aria-label="${esc(t('seatSummary'))}">
      <div class="sb-seatsummary-head">
        <h3>${esc(t('seatSummary'))}</h3>
        <span class="sb-seatsummary-class">${esc(state.busClass)}</span>
      </div>
      <div class="sb-seatsummary-selected">${chips}</div>
      <div class="sb-seatsummary-metrics">
        ${metric(money(b.unitPrice) + '.00', t('farePerSeat'))}
        ${metric(String(state.selectedSeats.length).padStart(2, '0'), t('numSeats'))}
        ${metric(money(b.netTotal) + '.00', t('totalFare') + ' (ETB)')}
      </div>
    </aside>
  `;
}

/* ---- STEP 4: PASSENGER INFO ---- */

function renderStepPassenger() {
  const p = state.passenger;

  return `
    <div id="sb-step-4" class="glass-card rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm border">
      <div class="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm">
          4
        </div>
        <div>
          <h2 class="text-lg font-bold font-display text-slate-900 dark:text-white">${esc(t('step4Title'))}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('step4Sub'))}</p>
        </div>
      </div>

      <!-- Group / family booking -->
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 class="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            ${icon('users', 'w-4 h-4 text-brand-500')} ${esc(t('partyLabel'))}
          </h3>
          <p class="text-[11px] sb-sub">${esc(t('groupNote'))}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          ${[['Solo', 'partySolo'], ['Couple', 'partyCouple'], ['Family', 'partyFamily'], ['Group', 'partyGroup']].map(([key, labelKey]) => {
            const active = p.party === key;
            return `<button type="button" onclick="handlePartySelect('${key}')" aria-pressed="${active}" class="px-3 py-1.5 rounded-full text-xs font-extrabold border transition ${active ? 'bg-brand-600 border-brand-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'}">${esc(t(labelKey))}</button>`;
          }).join('')}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="passenger-type" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              ${esc(t('passengerTypeLabel'))}
            </label>
            <div class="relative">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon('user-check', 'w-4 h-4')}</div>
              <select id="passenger-type" onchange="handlePassengerInput('passengerType', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white">
                ${[['Adult', 'ptypeAdult'], ['Child', 'ptypeChild'], ['Student', 'ptypeStudent'], ['Senior', 'ptypeSenior'], ['Infant', 'ptypeInfant']].map(([val, labelKey]) => `<option value="${val}" ${p.passengerType === val ? 'selected' : ''}>${esc(t(labelKey))}</option>`).join('')}
              </select>
            </div>
          </div>
          <div>
            <label for="passenger-travellers" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              ${esc(t('travellersLabel'))}
            </label>
            <div class="relative">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon('users', 'w-4 h-4')}</div>
              <input id="passenger-travellers" type="number" min="1" max="12" step="1" value="${esc(String(p.travellers || 1))}" oninput="handlePassengerInput('travellers', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white" />
            </div>
          </div>
        </div>
      </div>

      <!-- Passenger Fields -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div class="sm:col-span-2 space-y-2">
          <label class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('fullNameLabel'))} (${esc(String(Math.max(1, p.travellers || 1)))} passenger${(p.travellers || 1) > 1 ? 's' : ''})
          </label>
          ${Array.from({ length: Math.max(1, p.travellers || 1) }, (_, i) => `
            <div class="relative">
              <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                ${icon('user', 'w-4 h-4')}
              </div>
              <input id="passenger-name-${i}" type="text" value="${esc((p.names && p.names[i]) || '')}" oninput="handlePassengerName(${i}, this.value)" maxlength="120" autocomplete="name" placeholder="Passenger ${i + 1} full name, e.g. Abel Tesfaye Mulugeta" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white" />
            </div>
          `).join('')}
          <p id="passenger-name-err" class="text-[11px] font-bold text-red-600 dark:text-red-400 mt-1 pl-1">${esc(state.passengerErrors.fullName || '')}</p>
        </div>

        <div>
          <label for="passenger-phone" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('phoneLabel'))}
          </label>
          <div class="relative">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ${icon('phone', 'w-4 h-4')}
            </div>
            <input id="passenger-phone" type="tel" value="${esc(p.phone)}" oninput="handlePassengerInput('phone', this.value)" maxlength="40" inputmode="tel" autocomplete="tel" placeholder="e.g. 0911 22 33 44" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white" />
          </div>
          <p id="passenger-phone-err" class="text-[11px] font-bold text-red-600 dark:text-red-400 mt-1 pl-1">${esc(state.passengerErrors.phone || '')}</p>
        </div>

        <div>
          <label for="passenger-email" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('emailLabel'))}
          </label>
          <div class="relative">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ${icon('mail', 'w-4 h-4')}
            </div>
            <input id="passenger-email" type="email" value="${esc(p.email)}" oninput="handlePassengerInput('email', this.value)" maxlength="150" autocomplete="email" placeholder="e.g. abel@example.com" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white" />
          </div>
          <p id="passenger-email-err" class="text-[11px] font-bold text-red-600 dark:text-red-400 mt-1 pl-1">${esc(state.passengerErrors.email || '')}</p>
        </div>

        <div>
          <label for="passenger-emergency" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('emergencyLabel'))}
          </label>
          <div class="relative">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ${icon('shield-alert', 'w-4 h-4')}
            </div>
            <input id="passenger-emergency" type="tel" value="${esc(p.emergencyContact)}" oninput="handlePassengerInput('emergencyContact', this.value)" maxlength="40" inputmode="tel" placeholder="e.g. 0922 33 44 55" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white" />
          </div>
          <p id="passenger-emergency-err" class="text-[11px] font-bold text-red-600 dark:text-red-400 mt-1 pl-1">${esc(state.passengerErrors.emergencyContact || '')}</p>
        </div>

        <div>
          <label for="passenger-gender" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('genderLabel'))}
          </label>
          <div class="relative">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ${icon('users', 'w-4 h-4')}
            </div>
            <select id="passenger-gender" onchange="handlePassengerInput('gender', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white">
              <option value="Unspecified" ${p.gender === 'Unspecified' ? 'selected' : ''}>${esc(t('genderNone'))}</option>
              <option value="Female" ${p.gender === 'Female' ? 'selected' : ''}>${esc(t('genderFemale'))}</option>
              <option value="Male" ${p.gender === 'Male' ? 'selected' : ''}>${esc(t('genderMale'))}</option>
            </select>
          </div>
        </div>

        <div>
          <label for="passenger-meal" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('mealLabel'))}
          </label>
          <div class="relative">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-500">
              ${icon('coffee', 'w-4 h-4')}
            </div>
            <select id="passenger-meal" onchange="handlePassengerInput('meal', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition text-slate-900 dark:text-white">
              <option value="Standard Highland Snack & Coffee" ${p.meal === 'Standard Highland Snack & Coffee' ? 'selected' : ''}>Standard Snack &amp; Highland Coffee</option>
              <option value="Vegan / Fasting Menu (Tsom)" ${p.meal === 'Vegan / Fasting Menu (Tsom)' ? 'selected' : ''}>Vegan / Fasting Menu (የጾም ምግብ)</option>
              <option value="Diabetic / Sugar-Free Snack" ${p.meal === 'Diabetic / Sugar-Free Snack' ? 'selected' : ''}>Diabetic / Low-Sugar Refreshment</option>
              <option value="Kids Meal Pack" ${p.meal === 'Kids Meal Pack' ? 'selected' : ''}>Kids Family Snack Box</option>
            </select>
          </div>
        </div>

        <div class="sm:col-span-2">
          <label for="passenger-assistance" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
            ${esc(t('assistanceLabel'))}
          </label>
          <div class="relative">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-600">
              ${icon('accessibility', 'w-4 h-4')}
            </div>
            <select id="passenger-assistance" onchange="handlePassengerInput('assistance', this.value)" class="w-full pl-10 pr-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition text-slate-900 dark:text-white">
              <option value="None" ${p.assistance === 'None' ? 'selected' : ''}>No Special Assistance Required</option>
              <option value="Wheelchair / Mobility Assistance" ${p.assistance === 'Wheelchair / Mobility Assistance' ? 'selected' : ''}>Wheelchair / Terminal Mobility Boarding Escort</option>
              <option value="Travelling with Infant" ${p.assistance === 'Travelling with Infant' ? 'selected' : ''}>Travelling with Infant (Under 2 Years)</option>
              <option value="Fragile Medicine / Cold Storage" ${p.assistance === 'Fragile Medicine / Cold Storage' ? 'selected' : ''}>Prescription Medicine / Temperature Controlled Storage</option>
            </select>
          </div>
        </div>
      </div>

    </div>
  `;
}

/* ---- STEP 5: EXTRAS & REVIEW ---- */

function renderStepExtrasAndReview() {
  const b = calculateFareBreakdown();
  const r = state.route;
  const p = state.passenger;
  const promoKeys = Object.keys(PROMO_CODES).slice(0, 2);
  const seats = state.selectedSeats.length ? state.selectedSeats.map(s => String(s).padStart(2, '0')).join(', ') : '—';

  const extrasCheckboxes = Object.keys(TRAVEL_EXTRAS).map(key => {
    const extra = TRAVEL_EXTRAS[key];
    const isChecked = state.addOns[key] === true;

    return `
      <div data-addon="${esc(key)}" onclick="handleToggleAddon(this.dataset.addon)" class="p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-2.5 ${
        isChecked
          ? 'border-brand-600 bg-brand-50/40 dark:bg-brand-950/30 ring-2 ring-brand-500/10'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700'
      }">
        <div class="w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 mt-0.5 transition ${
          isChecked ? 'bg-brand-600 border-brand-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-transparent'
        }">
          ${isChecked ? icon('check', 'w-3.5 h-3.5') : ''}
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-[13px] text-slate-900 dark:text-white font-display">${esc(extra.name)}</span>
            <span class="text-[11px] font-mono font-bold text-brand-700 dark:text-brand-300 shrink-0">+${money(extra.price)}</span>
          </div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">${esc(extra.description)}</p>
        </div>
      </div>
    `;
  }).join('');

  const fareRow = (label, value, strong) => `
    <div class="flex items-center justify-between gap-3 text-sm ${strong ? 'font-extrabold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-700' : ''}">
      <span class="${strong ? '' : 'sb-sub font-semibold'} min-w-0 truncate">${esc(label)}</span>
      <span class="font-mono font-bold shrink-0 ${strong ? 'text-lg text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-slate-200'}">${esc(value)}</span>
    </div>`;

  return `
    <div id="sb-step-5" class="glass-card rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm border">
      <div class="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm">
          5
        </div>
        <div>
          <h2 class="text-lg font-bold font-display text-slate-900 dark:text-white">${esc(t('step5Title'))}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('step5Sub'))}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] gap-6 lg:gap-8 items-start">
        <div class="space-y-5 min-w-0">
          <div>
            <h3 class="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              ${icon('plus-circle', 'w-4 h-4 text-brand-500')} ${esc(t('extrasHeading'))}
            </h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              ${extrasCheckboxes}
            </div>
          </div>

          <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
            <label for="promo-input" class="block text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">${esc(t('promoPlaceholder'))}</label>
            <div class="flex items-center gap-2">
              <input id="promo-input" type="text" value="${esc(state.promoInput)}" oninput="handlePromoInput(this.value)" maxlength="30" autocomplete="off" placeholder="${esc(t('promoPlaceholder'))}" aria-label="${esc(t('promoPlaceholder'))}" class="min-w-0 flex-1 px-4 py-2.5 text-xs font-mono uppercase font-bold rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:ring-2 focus:ring-brand-400 outline-none" />
              <button type="button" onclick="handleApplyPromo()" class="px-4 py-2.5 rounded-full bg-[#151B23] hover:bg-[#0D1117] dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 text-white text-xs font-extrabold shrink-0">${esc(t('applyBtn'))}</button>
            </div>
            ${state.promoMessage ? `<p class="text-[11px] font-bold ${state.promoMessage.type === 'success' ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}">${esc(state.promoMessage.text)}</p>` : ''}
            ${promoKeys.length ? `<p class="text-[10px] sb-sub">${esc(t('tryPromos'))} ${promoKeys.map(k => `<b>${esc(k)}</b>`).join(', ')}</p>` : ''}
          </div>
        </div>

        <div class="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3 min-w-0">
          <h3 class="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">${esc(t('reviewHeading'))}</h3>
          <dl class="space-y-1.5 text-xs">
            ${[ [r.from + ' → ' + r.to, t('startPoint')], [r.travelDate + (state.tripType === 'round-trip' ? ' · ' + r.returnDate : ''), t('travelDate')], [state.selectedBus.busNumber + ' · ' + state.busClass, t('seatClass')], [seats, t('yourSeats')], [(p.fullName || '—') + ' · ' + p.passengerType, t('fullNameLabel').replace(' *', '')] ].map(([v, l]) => `<div class="flex items-start justify-between gap-3"><dt class="sb-sub font-semibold min-w-0 truncate">${esc(l)}</dt><dd class="font-bold text-right text-slate-900 dark:text-white min-w-0">${esc(v)}</dd></div>`).join('')}
          </dl>

          <div class="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
            ${fareRow(t('farePerSeat'), money(b.unitPrice) + '.00')}
            ${fareRow(t('numSeats'), String(b.seatCount).padStart(2, '0'))}
            ${b.extrasTotal > 0 ? fareRow(t('extrasProtection'), '+' + money(b.extrasTotal) + '.00') : ''}
            ${fareRow(t('totalDiscount'), '-' + money(b.discountAmount) + '.00' + (state.appliedPromo ? ' · ' + state.appliedPromo.code : ''))}
            ${fareRow(t('totalFare') + ' (ETB)', money(b.netTotal) + '.00', true)}
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ---- STEP 6: PAYMENT & BUY ---- */

function renderStepPaymentMethod() {
  const tiles = Object.keys(PAYMENT_METHODS).map(key => {
    const pm = PAYMENT_METHODS[key];
    const isSelected = state.paymentMethod === key;

    return `
      <button type="button" data-pm="${esc(key)}" onclick="handlePaymentSelect(this.dataset.pm)" aria-pressed="${isSelected}" class="w-full text-left p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200 flex items-center gap-3.5 relative focus:outline-none focus:ring-2 focus:ring-brand-500 ${
        isSelected
          ? 'border-brand-600 bg-brand-50/40 dark:bg-brand-950/30 ring-2 ring-brand-500/10 shadow-md'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700'
      }">
        <div class="w-11 h-11 rounded-xl bg-gradient-to-br ${esc(pm.accent)} text-white flex items-center justify-center shrink-0 shadow-sm">
          ${icon(esc(pm.icon), 'w-5 h-5')}
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-slate-900 dark:text-white font-display">${esc(pm.name)}</span>
            <span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${esc(pm.badgeColor)}">${esc(pm.fullName)}</span>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">${esc(pm.description)}</p>
        </div>
        ${isSelected ? icon('check-circle-2', 'w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0') : ''}
      </button>
    `;
  }).join('');

  const activePm = state.paymentMethod ? PAYMENT_METHODS[state.paymentMethod] : null;

  return `
    <div id="sb-step-6" class="glass-card rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm border">
      <div class="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="w-8 h-8 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm">
          6
        </div>
        <div>
          <h2 class="text-lg font-bold font-display text-slate-900 dark:text-white">${esc(t('step6Title'))}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('step6Sub'))}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${tiles}
      </div>

      ${activePm ? `
        <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3 animate-fade-in">
          <div>
            <label class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              ${esc(t('officialAccount'))} (${esc(activePm.name)})
            </label>
            <div class="flex items-center gap-2">
              <div class="relative flex-1">
                <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-600">
                  ${icon(esc(activePm.icon), 'w-4 h-4')}
                </div>
                <input type="text" readonly value="${esc(state.paymentAccount)}" class="w-full pl-10 pr-4 py-3 text-sm font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-2xl cursor-not-allowed tracking-wider" />
              </div>
              <button type="button" onclick="handleCopyText(state.paymentAccount, 'Account number copied!')" class="px-4 py-3 rounded-2xl bg-slate-200 dark:bg-slate-700 hover:bg-brand-600 hover:text-white text-slate-800 dark:text-slate-200 transition flex items-center gap-1.5 text-xs font-bold shrink-0">
                ${icon('copy', 'w-4 h-4')} ${esc(t('copyBtn'))}
              </button>
            </div>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-2 flex items-center gap-1">
              ${icon('info', 'w-3.5 h-3.5 text-brand-500')}
              ${esc(t('transferInfo'))}
            </p>
          </div>
        </div>
      ` : ''}

      <div class="sb-policy">
        <h3 class="sb-policy-title">${icon('alert-triangle', 'w-4 h-4')} ${esc(t('policyTitle'))}</h3>
        <ul>
          <li>${esc(t('policyLine1'))}</li>
          <li>${esc(t('policyLine2'))}</li>
          <li>${esc(t('policyLine3'))}</li>
        </ul>
      </div>

      ${renderValidationErrorBanner()}

      <!-- Green buy button: last step, after payment method -->
      <div class="pt-2 space-y-2">
        <div class="flex items-center justify-between px-1 text-sm">
          <span class="sb-sub font-semibold">${esc(t('totalFare'))}</span>
          <span class="font-mono font-extrabold text-lg text-slate-900 dark:text-white">ETB ${money(calculateFareBreakdown().netTotal)}.00</span>
        </div>
        <button type="button" onclick="handleGenerateTicket()" class="sb-buy" aria-label="${esc(t('generateTicketBtn'))}">
          <span class="sb-buy-ico">${icon('arrow-right', 'w-5 h-5')}</span>
          <span class="sb-buy-txt">${esc(t('buyNow'))}</span>
        </button>
        <div class="flex items-center justify-center gap-4 text-[11px] sb-sub">
          <span class="flex items-center gap-1">${icon('shield-check', 'w-3.5 h-3.5 text-amber-500')} ${esc(t('sslBadge'))}</span>
          <span class="flex items-center gap-1">${icon('check-circle-2', 'w-3.5 h-3.5 text-amber-500')} ${esc(t('instantQr'))}</span>
        </div>
      </div>

    </div>
  `;
}

/* ==========================================================================
   ISSUED DIGITAL BOARDING PASS (AIRLINE / LUXURY TRAIN STYLE)
   ========================================================================== */

function renderBaggageTagsView(ticket) {
  const bags = ticket.seats.map((seatNum, idx) => {
    const bagTagId = `BAG-${ticket.ticketId.slice(-6)}-${String(idx + 1).padStart(2, '0')}`;
    const weight = ticket.breakdown && ticket.breakdown.extrasTotal > 0 ? '30 kg (Heavy Priority Allowance)' : '20 kg (Standard Free)';
    return `
      <div class="relative bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl border-2 border-dashed border-brand-500/80 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div class="flex items-center gap-2">
            ${icon('baggage-claim', 'w-5 h-5 text-brand-600 dark:text-brand-400')}
            <span class="font-extrabold font-display text-sm tracking-wider">SMART BUS BAGGAGE CLAIM</span>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-400 text-slate-950 uppercase">BAG #${idx + 1} OF ${ticket.seats.length}</span>
        </div>

        <div class="grid grid-cols-2 gap-3 text-xs font-mono">
          <div>
            <span class="text-slate-400 uppercase block font-medium">Claim Code</span>
            <span class="text-base font-bold text-brand-600 dark:text-brand-400 block">${bagTagId}</span>
          </div>
          <div class="text-right">
            <span class="text-slate-400 uppercase block font-medium">Assigned Seat</span>
            <span class="text-base font-bold text-slate-900 dark:text-white block">Seat #${seatNum}</span>
          </div>
          <div>
            <span class="text-slate-400 uppercase block font-medium">Passenger</span>
            <span class="font-bold text-slate-900 dark:text-white block truncate">${esc(ticket.passenger.fullName)}</span>
          </div>
          <div class="text-right">
            <span class="text-slate-400 uppercase block font-medium">Max Allowance</span>
            <span class="font-bold text-slate-900 dark:text-white block">${weight}</span>
          </div>
          <div class="col-span-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between">
            <span class="text-slate-500 uppercase font-semibold">Corridor:</span>
            <span class="font-bold text-slate-900 dark:text-white">${esc(ticket.from)} ➔ ${esc(ticket.to)} (${esc(ticket.travelDate)})</span>
          </div>
        </div>

        <div class="pt-2 border-t border-slate-200 dark:border-slate-800">
          <div class="h-8 w-full barcode-strip text-slate-800 dark:text-slate-200 opacity-80"></div>
          <span class="text-[9px] font-mono text-slate-400 text-center block mt-1">ATTACH SECURELY TO BAGGAGE BEFORE DEPARTURE</span>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="space-y-6">
      <div class="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 class="font-bold text-lg font-display text-slate-900 dark:text-white">Baggage Claim Tags (${ticket.seats.length})</h3>
          <p class="text-xs text-slate-500">Present these verified tags at arrival bay to claim your luggage</p>
        </div>
        <button type="button" onclick="window.print()" class="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold transition flex items-center gap-1.5 shadow-sm no-print">
          ${icon('printer', 'w-3.5 h-3.5')} Print Tags
        </button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${bags}
      </div>
    </div>
  `;
}

function renderIssuedTicketView(ticket) {
  const pm = PAYMENT_METHODS[ticket.paymentMethod] || Object.values(PAYMENT_METHODS)[0] || { name: ticket.paymentMethod || 'Pay' };

  return `
    <div class="space-y-6">
      
      <!-- Confirmation Banner -->
      <div class="p-5 rounded-3xl bg-amber-500/10 border-2 border-amber-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm no-print">
        <div class="flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-[#151B23] text-amber-400 flex items-center justify-center shrink-0 shadow-lg">
            ${icon('check', 'w-6 h-6')}
          </div>
          <div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white font-display">${esc(ticket.status === 'PENDING_PAYMENT' ? t('bookingConfirmedTitle') : ticket.status === 'EXPIRED' ? t('expiredTitle') : ticket.status === 'CANCELLED' ? t('statusCancelled') : ticket.status === 'BOARDED' ? t('statusBoarded') : t('confirmedTitle'))}</h3>
            <p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">${esc(ticket.status === 'PENDING_PAYMENT' ? 'Staff confirm your payment before travel. Keep this booking reference safe.' : ticket.status === 'EXPIRED' ? t('expiredSub') : ticket.status === 'CANCELLED' ? ticketStatusNote('CANCELLED') : ticket.status === 'BOARDED' ? ticketStatusNote('BOARDED') : t('confirmedSub'))}</p>
          </div>
        </div>

        <div class="flex items-center gap-2 self-stretch sm:self-auto justify-end flex-wrap">
          <button type="button" onclick="toggleTerminalAnnouncement(state.issuedTicket, this)" aria-pressed="false" class="sb-announce-toggle px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition shadow-sm">
            ${icon('volume-2', 'w-4 h-4 text-slate-950')} <span data-announce-label>${esc(t('playAnnouncement'))}</span>
          </button>
          <button type="button" onclick="handleOpenShareModal()" class="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 transition shadow-sm">
            ${icon('share-2', 'w-4 h-4')} ${esc(t('shareTicket'))}
          </button>
        </div>
      </div>

      <!-- Booking Reference & Status -->
      <div class="p-4 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-mono uppercase tracking-wider sb-sub">${esc(t('bookingReference'))}</span>
          <span class="font-mono font-extrabold text-base text-slate-900 dark:text-white">${esc(ticket.bookingRef || ticket.ticketId)}</span>
        </div>
        <p class="sb-status-note sb-status-note--${esc((ticket.status || 'CONFIRMED').toLowerCase())}">${esc(ticketStatusNote(ticket.status || 'CONFIRMED'))}${ticket.status === 'PENDING_PAYMENT' && ticket.expiresAt ? ' Expires: ' + esc(formatExpiry(ticket.expiresAt)) : ''}${ticket.paymentReference ? ' Ref: ' + esc(ticket.paymentReference) : ''}</p>
      </div>

      <!-- View Mode Selector -->
      <div class="flex items-center justify-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 max-w-sm mx-auto text-xs font-bold no-print">
        <button type="button" onclick="handleTicketViewMode('pass')" class="flex-1 py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5 ${state.ticketViewMode === 'pass' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}">
          ${icon('ticket', 'w-3.5 h-3.5')} ${esc(t('boardingPassTab'))}
        </button>
        <button type="button" onclick="handleTicketViewMode('baggage')" class="flex-1 py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5 ${state.ticketViewMode === 'baggage' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}">
          ${icon('baggage-claim', 'w-3.5 h-3.5')} ${esc(t('luggageTagsTab'))} (${ticket.seats.length})
        </button>
      </div>

      ${state.ticketViewMode === 'baggage' ? renderBaggageTagsView(ticket) : `
      <!-- Printable Ticket Card Container -->
      <div id="printable-ticket" class="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border-2 border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-slate-100">
        
        <!-- Ticket Header Banner -->
        <div class="bg-gradient-to-r from-slate-900 via-brand-950 to-slate-900 text-white p-6 sm:p-8 relative">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-brand-500 flex items-center justify-center text-slate-950 shadow-md">
                ${icon('bus', 'w-7 h-7')}
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <h2 class="text-xl sm:text-2xl font-extrabold font-display tracking-tight text-white">SMART BUS EXPRESS</h2>
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-400 text-slate-950 uppercase">OFFICIAL PASS</span>
                </div>
                <p class="text-xs font-mono text-brand-300 mt-0.5 tracking-wider uppercase">Electronic Transit Boarding Document</p>
              </div>
            </div>

            <div class="text-left sm:text-right font-mono">
              <span class="text-[10px] text-slate-400 uppercase tracking-widest block font-medium">Ticket Reference ID</span>
              <span class="text-lg font-bold text-amber-400 tracking-wider">${esc(ticket.ticketId)}</span>
            </div>
          </div>
        </div>

        <!-- Perforated Tear Notch Divider -->
        <div class="relative h-6 bg-slate-50 dark:bg-slate-950/70 flex items-center justify-between px-3 border-y border-dashed border-slate-300 dark:border-slate-700/80">
          <div class="ticket-notch-l bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"></div>
          <div class="flex-1 border-t-2 border-dashed border-slate-300 dark:border-slate-700 mx-4"></div>
          <div class="ticket-notch-r bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"></div>
        </div>

        <!-- Ticket Body Content -->
        <div class="p-6 sm:p-8 space-y-6">
          
          <!-- QR Code & Departure Route Grid -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            
            <!-- Left: Route & Time Display -->
            <div class="md:col-span-8 space-y-4">
              
              <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                <div>
                  <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Origin</span>
                  <span class="text-xl sm:text-2xl font-extrabold font-display text-slate-900 dark:text-white">${esc(ticket.from)}</span>
                  <span class="text-xs font-mono text-brand-600 dark:text-brand-400 font-bold block mt-0.5">${esc(ticket.departureTime)}</span>
                </div>

                <div class="flex flex-col items-center px-4">
                  <span class="text-[10px] font-mono text-slate-400 uppercase">${formatHours(ticket.durationHours)}</span>
                  <div class="w-20 sm:w-28 h-0.5 bg-slate-300 dark:bg-slate-600 relative my-1">
                    <div class="absolute -top-1.5 left-1/2 -translate-x-1/2 text-brand-500">
                      ${icon('bus', 'w-4 h-4')}
                    </div>
                  </div>
                  <span class="text-[10px] font-mono text-slate-400">${money(ticket.distanceKm)} km</span>
                </div>

                <div class="text-right">
                  <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">Destination</span>
                  <span class="text-xl sm:text-2xl font-extrabold font-display text-slate-900 dark:text-white">${esc(ticket.to)}</span>
                  <span class="text-xs font-mono text-cyan-600 dark:text-cyan-400 font-bold block mt-0.5">${esc(ticket.arrivalTime)}</span>
                </div>
              </div>

              <!-- Passenger, Date, Seats Info Grid -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                  <span class="text-slate-400 block uppercase font-medium">Passenger</span>
                  <span class="text-sm font-bold text-slate-900 dark:text-white block mt-0.5 truncate">${esc(ticket.passenger.fullName)}</span>
                  <span class="text-[11px] text-slate-500">${esc(ticket.passenger.phone)}</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                  <span class="text-slate-400 block uppercase font-medium">Travel Date</span>
                  <span class="text-sm font-bold text-slate-900 dark:text-white block mt-0.5">${esc(ticket.travelDate)}</span>
                  <span class="text-[11px] text-brand-600 dark:text-brand-400 font-bold">${esc(ticket.busClass)}</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                  <span class="text-slate-400 block uppercase font-medium">Seat Reservation</span>
                  <span class="text-base font-extrabold text-brand-600 dark:text-brand-400 block mt-0.5">#${ticket.seats.join(', #')}</span>
                  <span class="text-[11px] text-slate-500">${ticket.seats.length} Seat(s)</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                  <span class="text-slate-400 block uppercase font-medium">Total Paid</span>
                  <span class="text-base font-extrabold text-amber-500 block mt-0.5">${money(ticket.totalPrice)} ETB</span>
                  <span class="text-[11px] text-slate-500">${esc(pm.name)}</span>
                </div>
              </div>

              <!-- Coach & Driver Details -->
              <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between text-xs font-mono">
                <div>
                  <span class="text-slate-400 uppercase block font-medium">Assigned Fleet Coach</span>
                  <span class="font-bold text-slate-900 dark:text-white">${esc(ticket.busNumber)}</span>
                  <span class="text-slate-500 font-semibold ml-2">Plate: ${esc(ticket.plateNumber)}</span>
                </div>
                <div class="text-right">
                  <span class="text-slate-400 uppercase block font-medium">Captain / Driver</span>
                  <span class="font-bold text-slate-800 dark:text-slate-200">${esc(ticket.driverName)}</span>
                </div>
              </div>

              <!-- Meal & Care Additions -->
              ${ticket.passenger.meal || (ticket.passenger.assistance && ticket.passenger.assistance !== 'None') ? `
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between text-xs font-mono">
                  <div>
                    <span class="text-slate-400 uppercase block font-medium">Onboard Service Pack</span>
                    <span class="font-bold text-slate-800 dark:text-slate-200">${esc(ticket.passenger.meal || 'Standard Refreshment')}</span>
                  </div>
                  ${ticket.passenger.assistance && ticket.passenger.assistance !== 'None' ? `
                    <div class="text-right">
                      <span class="text-slate-400 uppercase block font-medium">Special Care</span>
                      <span class="font-bold text-brand-600 dark:text-brand-400">${esc(ticket.passenger.assistance)}</span>
                    </div>
                  ` : ''}
                </div>
              ` : ''}

            </div>

            <!-- Right: QR Code & Verification Stamp -->
            <div class="md:col-span-4 flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-800/60 rounded-3xl border border-slate-200 dark:border-slate-700">
              <div class="p-2 bg-white rounded-2xl shadow-md border border-slate-200 dark:border-slate-700">
                <canvas id="ticket-qr-canvas" class="rounded-xl"></canvas>
              </div>
              <span class="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-3 text-center block">
                Official Scan-At-Boarding QR Code
              </span>
              <div class="mt-2 flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#151B23] text-amber-400 dark:bg-amber-500/15 dark:text-amber-300 font-mono text-xs font-bold border border-amber-500/30">
                ${icon('shield-check', 'w-3.5 h-3.5')}
                <span>${esc(ticket.status || 'CONFIRMED')}</span>
              </div>
            </div>

          </div>

          <!-- Realistic Barcode Strip -->
          <div class="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div class="h-10 w-full barcode-strip text-slate-800 dark:text-slate-200 opacity-80"></div>
            <div class="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-2">
              <span>SECURITY HASH: ${esc(ticket.ticketId)}-AUTH2026</span>
              <span>SMART BUS DIGITAL TRANSIT AUTHORITY OF ETHIOPIA</span>
              <span>ISSUED: ${new Date(ticket.issuedAt).toLocaleString()}</span>
            </div>
          </div>

        </div>

      </div>
      `}

      <!-- Action Buttons (Print, Boarding Pass, Tax Invoice, Calendar, Reset) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
        <button type="button" onclick="window.print()" class="py-3.5 px-3 rounded-2xl bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition active:scale-95">
          ${icon('printer', 'w-4 h-4')} ${esc(t('printTicket'))}
        </button>
        <button type="button" onclick="handleDownloadPDF(state.issuedTicket.ticketId)" class="py-3.5 px-3 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-brand-600/20 transition active:scale-95">
          ${icon('download', 'w-4 h-4')} ${esc(t('boardingPassBtn'))}
        </button>
        <button type="button" onclick="handleDownloadInvoice(state.issuedTicket.ticketId)" class="py-3.5 px-3 rounded-2xl bg-[#151B23] hover:bg-[#222B36] text-amber-400 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-slate-900/20 border border-slate-700 transition active:scale-95">
          ${icon('receipt', 'w-4 h-4')} ${esc(t('taxInvoice'))}
        </button>
        <button type="button" onclick="handleAddToCalendar(state.issuedTicket.ticketId)" class="py-3.5 px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 transition active:scale-95">
          ${icon('calendar-plus', 'w-4 h-4 text-brand-500')} ${esc(t('addToCalendar'))}
        </button>
        <button type="button" onclick="handleResetBookingForm()" class="py-3.5 px-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-900 dark:text-amber-300 font-bold text-xs flex items-center justify-center gap-2 border border-amber-300 dark:border-amber-800 transition active:scale-95">
          ${icon('plus', 'w-4 h-4')} ${esc(t('bookAnother'))}
        </button>
      </div>

    </div>
  `;
}

/* ==========================================================================
   TAB 2: BOOKING HISTORY ("MY TICKETS")
   ========================================================================== */

function ticketStatusLabel(st) {
  return st === 'PENDING_PAYMENT' ? t('statusPendingPayment') : st === 'CONFIRMED' ? t('statusConfirmed') : st === 'BOARDED' ? t('statusBoarded') : st === 'CANCELLED' ? t('statusCancelled') : st === 'EXPIRED' ? t('statusExpired') : (st || 'CONFIRMED');
}

function ticketStatusNote(st) {
  return st === 'PENDING_PAYMENT' ? 'Payment is pending. Staff confirm your payment before travel. The booking expires if it stays unpaid.'
    : st === 'CONFIRMED' ? 'Payment confirmed. Show your ticket at the boarding gate.'
    : st === 'BOARDED' ? 'Passenger has boarded. This ticket cannot be changed.'
    : st === 'CANCELLED' ? 'This booking is cancelled. Paid fares get the refund shown in the cancellation policy.'
    : st === 'EXPIRED' ? 'This unpaid booking expired and its seats were released. Please book again.'
    : '';
}

function ticketStatusBadgeClass(st) {
  if (st === 'BOARDED') return 'bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300';
  if (st === 'CANCELLED') return 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300';
  if (st === 'EXPIRED') return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300';
  if (st === 'PENDING_PAYMENT') return 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300';
  return 'bg-[#151B23] text-white dark:bg-amber-500/20 dark:text-amber-300';
}

function formatExpiry(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleString();
}

function renderHistoryTab() {
  const tickets = state.ticketsHistory;
  const q = state.historySearch.toLowerCase().trim();

  let filtered = tickets.filter(t => {
    const matchesSearch = !q ||
      t.ticketId.toLowerCase().includes(q) ||
      t.passenger.fullName.toLowerCase().includes(q) ||
      t.passenger.phone.includes(q) ||
      t.from.toLowerCase().includes(q) ||
      t.to.toLowerCase().includes(q);

    const matchesFilter = state.historyFilter === 'ALL' || t.status === state.historyFilter;
    return matchesSearch && matchesFilter;
  });

  return `
    <div class="glass-card rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm border">
      
      <!-- History Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
            ${icon('ticket', 'w-5 h-5')}
          </div>
          <div>
            <h2 class="text-xl font-bold font-display text-slate-900 dark:text-white">${esc(t('myTicketsTitle'))} (${tickets.length})</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('myTicketsSub'))}</p>
          </div>
        </div>

        ${tickets.length > 0 ? `
          <div class="flex items-center gap-2">
            <button type="button" onclick="handleExportHistoryJSON()" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 border border-slate-200 dark:border-slate-700">
              ${icon('file-text', 'w-3.5 h-3.5')} ${esc(t('exportBackup'))}
            </button>
            <button type="button" onclick="handleClearAllHistory()" class="px-3.5 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 dark:text-red-400 text-xs font-bold transition flex items-center gap-1.5 border border-red-200 dark:border-red-900">
              ${icon('trash-2', 'w-3.5 h-3.5')} ${esc(t('clearHistory'))}
            </button>
          </div>
        ` : ''}
      </div>

      <!-- Search & Status Filters -->
      ${tickets.length > 0 ? `
        <div class="flex flex-col sm:flex-row items-center gap-3">
          <div class="relative flex-1 w-full">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ${icon('search', 'w-4 h-4')}
            </div>
            <input id="history-search" type="text" value="${esc(state.historySearch)}" oninput="handleHistorySearch(this.value)" placeholder="${esc(t('searchHistoryPlaceholder'))}" class="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm font-semibold bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 text-slate-900 dark:text-white" />
          </div>

          <div class="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold w-full sm:w-auto">
            ${['ALL', 'PENDING_PAYMENT', 'CONFIRMED', 'BOARDED', 'CANCELLED', 'EXPIRED'].map(st => {
              const lbl = st === 'ALL' ? t('filterStatusAll') : ticketStatusLabel(st);
              return `<button onclick="handleHistoryFilter('${st}')" class="flex-1 sm:flex-none px-3 py-1.5 rounded-xl transition ${state.historyFilter === st ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'}">
                ${esc(lbl)}
              </button>`;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <!-- List or Empty State -->
      ${tickets.length === 0 ? `
        <div class="p-12 text-center rounded-3xl bg-slate-50 dark:bg-slate-800/40 border-2 border-dashed border-slate-200 dark:border-slate-700 space-y-3">
          <div class="w-16 h-16 rounded-3xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
            ${icon('ticket', 'w-8 h-8')}
          </div>
          <h3 class="font-bold text-base text-slate-800 dark:text-slate-200 font-display">${esc(t('noBookingsTitle'))}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            ${esc(t('noBookingsSub'))}
          </p>
          <button type="button" onclick="handleTabClick('book')" class="mt-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-md transition inline-flex items-center gap-2">
            ${icon('plus', 'w-4 h-4')} ${esc(t('bookFirstBtn'))}
          </button>
        </div>
      ` : filtered.length === 0 ? `
        <div class="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
          <p class="text-xs text-slate-500 dark:text-slate-400 font-mono">No tickets matched query "${esc(state.historySearch)}" under filter ${esc(state.historyFilter)}</p>
        </div>
      ` : `
        <div class="space-y-3">
          ${filtered.map(tk => {
            const pm = PAYMENT_METHODS[tk.paymentMethod] || Object.values(PAYMENT_METHODS)[0] || {};
            return `
              <div class="p-5 rounded-2xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 hover:border-brand-500/50 hover:shadow-md transition flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                
                <div class="space-y-2 flex-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="font-mono font-bold text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 px-2.5 py-0.5 rounded-md border border-brand-200 dark:border-brand-800">
                      ${esc(tk.ticketId)}
                    </span>
                    <span class="text-[11px] font-bold px-2 py-0.5 rounded-full ${ticketStatusBadgeClass(tk.status || 'CONFIRMED')}">
                      ${esc(ticketStatusLabel(tk.status || 'CONFIRMED'))}
                    </span>
                    <span class="text-xs font-mono text-slate-500">Tier: <strong class="text-slate-800 dark:text-slate-200">${esc(tk.busClass)}</strong></span>
                  </div>

                  <div class="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white font-display">
                    <span>${esc(tk.from)}</span>
                    ${icon('arrow-right', 'w-4 h-4 text-brand-500')}
                    <span>${esc(tk.to)}</span>
                  </div>

                  <div class="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 font-mono flex-wrap">
                    <span class="flex items-center gap-1">${icon('user', 'w-3.5 h-3.5 text-slate-400')} ${esc(tk.passenger.fullName)}</span>
                    <span class="flex items-center gap-1">${icon('calendar', 'w-3.5 h-3.5 text-slate-400')} ${esc(tk.travelDate)} (${esc(tk.departureTime)})</span>
                    <span class="flex items-center gap-1 text-brand-600 dark:text-brand-400 font-bold">Seats: #${tk.seats.join(', #')}</span>
                  </div>

                  <p class="sb-status-note sb-status-note--${esc((tk.status || 'CONFIRMED').toLowerCase())}">
                    ${esc(ticketStatusNote(tk.status || 'CONFIRMED'))}${tk.status === 'PENDING_PAYMENT' && tk.expiresAt ? ' Expires: ' + esc(formatExpiry(tk.expiresAt)) : ''}${tk.paymentReference ? ' Ref: ' + esc(tk.paymentReference) : ''}
                  </p>

                  ${tk.review ? `
                    <div class="flex items-center gap-2 text-xs font-mono text-amber-600 dark:text-amber-400 pt-1">
                      <span class="flex items-center gap-1 font-bold bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                        ${icon('star', 'w-3.5 h-3.5 fill-amber-400 text-amber-500')} ${tk.review.rating}/5 Rated
                      </span>
                      ${tk.review.tags && tk.review.tags.length ? `
                        <span class="text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-sm">" ${tk.review.tags.slice(0, 2).map(esc).join(' • ')} "</span>
                      ` : ''}
                    </div>
                  ` : ''}
                </div>

                <div class="flex items-center gap-2 w-full lg:w-auto justify-between lg:justify-end border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 dark:border-slate-700 flex-wrap">
                  <div class="text-left lg:text-right mr-2">
                    <span class="text-xs font-mono text-slate-400 uppercase block font-medium">${esc(t('totalFareLabel'))}</span>
                    <span class="text-lg font-extrabold font-display text-slate-900 dark:text-white">${money(tk.totalPrice)} ETB</span>
                  </div>

                  <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleViewTicket(this.dataset.tid)" title="View Full Digital Pass" class="p-2.5 rounded-xl bg-brand-50 dark:bg-brand-950/40 hover:bg-brand-600 hover:text-white text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 transition shadow-sm">
                    ${icon('eye', 'w-4 h-4')}
                  </button>
                  <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleDownloadPDF(this.dataset.tid)" title="Download High-Res PDF" class="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 transition shadow-sm">
                    ${icon('download', 'w-4 h-4')}
                  </button>
                  <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleDownloadInvoice(this.dataset.tid)" title="Download Official Tax Invoice (VAT)" class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-[#151B23] hover:text-amber-400 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 transition shadow-sm">
                    ${icon('receipt', 'w-4 h-4')}
                  </button>
                  ${tk.status !== 'CANCELLED' && tk.status !== 'EXPIRED' && tk.status !== 'BOARDED' ? `
                    <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleOpenReview(this.dataset.tid)" title="${tk.review ? 'Trip Reviewed (' + tk.review.rating + '/5) - Click to Edit' : 'Rate Driver & Trip'}" class="p-2.5 rounded-xl ${tk.review ? 'bg-amber-400 text-slate-950 hover:bg-amber-500' : 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-500 hover:text-slate-950 text-amber-700 dark:text-amber-300'} border border-amber-300 dark:border-amber-800 transition shadow-sm">
                      ${icon('star', tk.review ? 'w-4 h-4 fill-slate-950' : 'w-4 h-4')}
                    </button>
                    <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleOpenReschedule(this.dataset.tid)" title="Reschedule Travel Date" class="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-600 hover:text-white text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 transition shadow-sm">
                      ${icon('calendar-clock', 'w-4 h-4')}
                    </button>
                    <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleOpenCancel(this.dataset.tid)" title="Cancel Ticket & Claim Refund" class="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-600 hover:text-white text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 transition shadow-sm">
                      ${icon('ban', 'w-4 h-4')}
                    </button>
                  ` : ''}
                  <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleDeleteTicket(this.dataset.tid)" title="Delete Ticket Record" class="p-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 border border-transparent hover:border-red-200 dark:hover:border-red-800 transition">
                    ${icon('trash-2', 'w-4 h-4')}
                  </button>
                </div>

              </div>
            `;
          }).join('')}
        </div>
      `}

    </div>
  `;
}

/* ==========================================================================
   TAB 3: FLEET EXPLORER & ROUTE CALCULATOR
   ========================================================================== */

const DEPARTURES_SCHEDULE = SB_BOOT.departures;

function renderDeparturesBoard() {
  const rows = DEPARTURES_SCHEDULE.map((dep, idx) => `
    <tr class="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
      <td class="py-3.5 px-4 font-mono font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
        ${icon('clock', 'w-3.5 h-3.5 text-brand-500')} ${esc(dep.time)}
      </td>
      <td class="py-3.5 px-4 font-bold text-slate-900 dark:text-white font-display text-base">
        ${esc(dep.from || 'Addis Ababa')} → ${esc(dep.to || dep.destination || '')}
        <span class="block text-[10px] font-mono font-semibold text-slate-400 uppercase">${esc(dep.direction === 'return' ? 'Return' : 'Outbound')}</span>
      </td>
      <td class="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
        <div>${dep.bus ? esc(dep.bus) : 'Bus not assigned'}</div>
        <span class="text-[10px] text-slate-400">${esc(dep.plate || '—')}</span>
      </td>
      <td class="py-3.5 px-4 font-mono font-extrabold text-sm text-amber-500">
        ${esc(dep.bay)}
      </td>
      <td class="py-3.5 px-4">
        <span class="px-2.5 py-1 rounded-xl font-mono text-[11px] font-bold ${esc(dep.statusColor)}">
          ${esc(dep.status)}
        </span>
      </td>
      <td class="py-3.5 px-4 text-right">
        <button type="button" onclick="announceDeparture(${idx}, this)" aria-pressed="false" class="sb-announce-toggle sb-announce-icon p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-400 hover:text-slate-950 transition text-slate-600 dark:text-slate-300 text-xs font-bold" title="${esc(t('playAnnouncement'))}">
          ${icon('volume-2', 'w-4 h-4')}
        </button>
      </td>
    </tr>
  `).join('');

  return `
    <div class="glass-card rounded-3xl p-6 sm:p-8 space-y-4 shadow-sm border animate-fade-in">
      <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
            ${icon('clipboard-list', 'w-5 h-5')}
          </div>
          <div>
            <h3 class="font-bold text-lg font-display text-slate-900 dark:text-white">Terminal Station Departures Board (FIDS)</h3>
            <p class="text-xs text-slate-500">Live electronic timetable synced with gate dispatchers at Addis Ababa Central Hub</p>
          </div>
        </div>
      </div>

      <div class="sb-tablewrap">
      <table class="w-full text-left border-collapse text-xs">
        <thead>
          <tr class="border-b border-slate-200 dark:border-slate-700 text-slate-400 font-mono uppercase tracking-wider text-[11px]">
            <th class="py-3 px-4">Departure Time</th>
            <th class="py-3 px-4">Destination</th>
            <th class="py-3 px-4">Assigned Coach</th>
            <th class="py-3 px-4">Gate Bay</th>
            <th class="py-3 px-4">Status</th>
            <th class="py-3 px-4 text-right">Gate Call</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      </div>
    </div>
  `;
}

function renderDistanceMatrixCalculator() {
  const cityA = state.matrixCityA || 'Addis Ababa';
  const cityB = state.matrixCityB || 'Hawassa';
  const dist = getRouteDistanceKm(cityA, cityB);
  const estHours = Math.max(1, (dist / 70).toFixed(1));

  const cityOptionsA = CITIES.map(c => `<option value="${esc(c)}" ${c === cityA ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const cityOptionsB = CITIES.map(c => `<option value="${esc(c)}" ${c === cityB ? 'selected' : ''}>${esc(c)}</option>`).join('');

  const classRows = Object.keys(BUS_CLASSES).map(tierKey => {
    const tier = BUS_CLASSES[tierKey];
    return `
      <div class="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
        <div>
          <span class="font-bold text-sm text-slate-900 dark:text-white block font-display">${esc(tier.type)}</span>
          <span class="text-xs text-slate-500">${(tier.amenities || []).slice(0, 2).map(esc).join(' • ')}</span>
        </div>
        <div class="text-right">
          <span class="text-lg font-extrabold text-brand-600 dark:text-brand-400 font-display">${money(tier.price)} ETB</span>
          <span class="text-[10px] text-slate-400 font-mono block">Direct Fare</span>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="glass-card rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm border max-w-3xl mx-auto animate-fade-in">
      <div class="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div class="w-10 h-10 rounded-2xl bg-brand-500/10 text-brand-600 flex items-center justify-center">
          ${icon('map', 'w-5 h-5')}
        </div>
        <div>
          <h3 class="font-bold text-lg font-display text-slate-900 dark:text-white">Intercity Distance &amp; Fare Estimator</h3>
          <p class="text-xs text-slate-500">Calculate road distances, transit hours, and fare comparisons across any two cities</p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-mono font-bold text-slate-500 uppercase mb-1">Departure City A</label>
          <select onchange="handleMatrixCityChange('A', this.value)" class="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white">
            ${cityOptionsA}
          </select>
        </div>
        <div>
          <label class="block text-xs font-mono font-bold text-slate-500 uppercase mb-1">Destination City B</label>
          <select onchange="handleMatrixCityChange('B', this.value)" class="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white">
            ${cityOptionsB}
          </select>
        </div>
      </div>

      <div class="p-4 rounded-2xl bg-gradient-to-r from-brand-50 to-amber-50/40 dark:from-brand-950/40 dark:to-slate-800 border border-brand-200 dark:border-brand-800 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
        <div>
          <span class="text-slate-400 uppercase block font-medium">Road Distance</span>
          <span class="text-xl font-extrabold text-brand-700 dark:text-brand-300 font-display">${money(dist)} km</span>
        </div>
        <div>
          <span class="text-slate-400 uppercase block font-medium">Est. Drive Time</span>
          <span class="text-xl font-extrabold text-slate-900 dark:text-white font-display">${estHours} hours</span>
        </div>
        <div>
          <span class="text-slate-400 uppercase block font-medium">Recommended Rest Stops</span>
          <span class="text-xl font-extrabold text-amber-500 font-display">${dist > 400 ? '2 Rest Stops' : dist > 150 ? '1 Rest Stop' : 'Direct Nonstop'}</span>
        </div>
      </div>

      <div class="space-y-2 pt-2">
        <h4 class="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">Class Pricing for this Route</h4>
        <div class="space-y-2">
          ${classRows}
        </div>
      </div>
    </div>
  `;
}

function renderFleetTab() {
  const mode = state.fleetViewMode || 'fleet';

  const cards = BUS_FLEET.map(bus => {
    const tier = BUS_CLASSES[bus.quality] || { badgeColor: '', price: 0 };

    return `
      <div class="glass-card overflow-hidden hover:border-amber-500/60 transition-all duration-200 flex flex-col justify-between group">
        <div class="relative aspect-[16/10] w-full overflow-hidden bg-[#0D1117]">
          <img src="${esc(BUS_PHOTOS[bus.quality] || BUS_PHOTOS['Economy'])}" alt="${esc(bus.busNumber)} ${esc(bus.quality)}" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105" />
          <div aria-hidden="true" class="pointer-events-none absolute inset-x-0 bottom-0 h-16" style="background:linear-gradient(to top, rgba(8,11,16,0.75), transparent)"></div>
          <span class="absolute bottom-2.5 left-3 font-mono text-[11px] font-semibold text-white">${esc(bus.quality)} · ${esc(bus.plateNumber)}</span>
        </div>

        <div class="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="font-bold text-base font-display text-slate-900 dark:text-white">${esc(bus.busNumber)}</span>
              <span class="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 block">${esc(bus.model)}</span>
            </div>
            <span class="font-mono text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">${money(tier.price)} ETB</span>
          </div>

          <!-- Driver Profile Card -->
          <div class="mt-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              ${driverAvatarHtml(bus.driverAvatar, bus.driverName, 'w-9 h-9 rounded-full')}
              <div>
                <span class="text-[10px] font-mono text-slate-400 uppercase block font-medium">Licensed Driver</span>
                <span class="text-xs font-bold text-slate-900 dark:text-white block truncate">${esc(bus.driverName)}</span>
              </div>
            </div>
            <div class="text-right">
              <span class="text-xs font-bold text-amber-500 flex items-center gap-1 justify-end">
                ${icon('star', 'w-3.5 h-3.5 fill-amber-400')} ${bus.rating}
              </span>
              <span class="text-[10px] font-mono text-slate-400">${bus.tripsCompleted} Trips</span>
            </div>
          </div>

          <!-- Specs Matrix -->
          <div class="grid grid-cols-2 gap-2 text-xs font-mono mt-4">
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
              <span class="text-slate-400 block uppercase font-medium">Departure</span>
              <span class="font-bold text-slate-800 dark:text-slate-200 mt-0.5 flex items-center gap-1">
                ${icon('clock', 'w-3 h-3 text-brand-500')} ${bus.departureTime}
              </span>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
              <span class="text-slate-400 block uppercase font-medium">Fare / Seat</span>
              <span class="font-bold text-brand-700 dark:text-brand-300 mt-0.5 block">${money(tier.price)} ETB</span>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
              <span class="text-slate-400 block uppercase font-medium">Seat Spec</span>
              <span class="font-bold text-slate-800 dark:text-slate-200 mt-0.5 block">${bus.totalSeats} Reclining</span>
            </div>
            <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
              <span class="text-slate-400 block uppercase font-medium">Speed Governed</span>
              <span class="font-bold text-amber-600 dark:text-amber-400 mt-0.5 block">80 km/h Safe</span>
            </div>
          </div>
        </div>

        <div class="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          ${[
            bus.wifi ? 'Wi-Fi 6' : '',
            bus.airConditioning ? 'Dual AC' : '',
            bus.powerOutlets ? 'USB-C' : '',
            bus.refreshments ? 'Snacks' : '',
            bus.restroom ? 'Restroom' : ''
          ].filter(Boolean).join(' · ')}
        </div>
        </div>

      </div>
    `;
  }).join('');

  return `
    <div class="space-y-6">
      
      <!-- Top Mode Switcher -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 max-w-xl mx-auto text-xs font-bold">
        <button type="button" onclick="handleFleetViewMode('fleet')" class="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl transition ${mode === 'fleet' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}">
          ${icon('bus', 'w-3.5 h-3.5')} ${esc(t('fleetActiveBtn'))}
        </button>
        <button type="button" onclick="handleFleetViewMode('departures')" class="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl transition ${mode === 'departures' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}">
          ${icon('clipboard-list', 'w-3.5 h-3.5')} ${esc(t('fleetFidsBtn'))}
        </button>
        <button type="button" onclick="handleFleetViewMode('matrix')" class="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl transition ${mode === 'matrix' ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}">
          ${icon('map', 'w-3.5 h-3.5')} ${esc(t('fleetMatrixBtn'))}
        </button>
      </div>

      ${mode === 'departures' ? renderDeparturesBoard() : mode === 'matrix' ? renderDistanceMatrixCalculator() : `
        <div class="glass-card rounded-3xl p-6 sm:p-8 space-y-4 shadow-sm border animate-fade-in">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
              ${icon('route', 'w-6 h-6')}
            </div>
            <div>
              <h2 class="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white">${esc(t('fleetHeading'))}</h2>
              <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('fleetSub'))}</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mt-6">
            ${cards}
          </div>
        </div>
      `}

    </div>
  `;
}

/* ==========================================================================
   TAB 4: CONDUCTOR INSPECTOR & REAL-TIME QR SCANNER
   ========================================================================== */

function renderVerifyTab() {
  const tickets = state.ticketsHistory;

  const quickChips = tickets.length > 0 ? `
    <div class="pt-2">
      <span class="text-xs font-mono text-slate-400 block mb-2">Quick Inspect Recent Passengers in Memory:</span>
      <div class="flex items-center gap-2 flex-wrap">
        ${tickets.slice(0, 6).map(tk => `
          <button type="button" data-tid="${esc(tk.ticketId)}" onclick="handleQuickVerify(this.dataset.tid)" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-950/40 text-slate-700 dark:text-slate-200 text-xs font-mono font-bold border border-slate-200 dark:border-slate-700 transition">
            ${esc(tk.ticketId)} (${esc(tk.passenger.fullName)})
          </button>
        `).join('')}
      </div>
    </div>
  ` : '';

  let resultHtml = '';
  if (state.verifyHasSearched) {
    if (state.verifyResult) {
      const tk = state.verifyResult;
      const isBoarded = tk.status === 'BOARDED';

      resultHtml = `
        <div class="p-6 rounded-3xl bg-amber-50/60 dark:bg-[#11161D] border-2 border-amber-500/45 space-y-4 shadow-lg animate-fade-in">
          
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-amber-200 dark:border-slate-700">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-[#151B23] text-amber-400 flex items-center justify-center font-bold">
                ${icon('check', 'w-6 h-6')}
              </div>
              <div>
                <h3 class="font-bold text-base text-slate-900 dark:text-white font-display">AUTHENTICATED TICKET CONFIRMED</h3>
                <span class="text-xs font-mono text-amber-700 dark:text-amber-400">Verified by Smart Bus Digital Authority</span>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <span class="px-3 py-1 rounded-full text-xs font-mono font-bold ${
                isBoarded
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#151B23] text-white dark:bg-amber-500 dark:text-slate-950'
              }">
                ${esc(ticketStatusLabel(tk.status || 'CONFIRMED'))}
              </span>
            </div>
          </div>

          <!-- Verified Details Grid -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span class="text-slate-400 block uppercase font-medium">Passenger</span>
              <span class="text-sm font-bold text-slate-900 dark:text-white block mt-0.5">${esc(tk.passenger.fullName)}</span>
              <span class="text-slate-500">${esc(tk.passenger.phone)}</span>
            </div>
            <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span class="text-slate-400 block uppercase font-medium">Route Corridor</span>
              <span class="text-sm font-bold text-slate-900 dark:text-white block mt-0.5">${esc(tk.from)} ➔ ${esc(tk.to)}</span>
              <span class="text-slate-500">${esc(tk.travelDate)} (${esc(tk.departureTime)})</span>
            </div>
            <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span class="text-slate-400 block uppercase font-medium">Reserved Seats</span>
              <span class="text-base font-extrabold text-amber-600 dark:text-amber-400 block mt-0.5">#${tk.seats.join(', #')}</span>
              <span class="text-slate-500">${esc(tk.busClass)} Tier</span>
            </div>
          </div>

          <p class="text-xs font-semibold text-slate-700 dark:text-slate-300">${esc(t('staffOnlyBoarding'))}</p>

        </div>
      `;
    } else {
      resultHtml = `
        <div class="p-6 rounded-3xl bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-900 flex items-center gap-4 text-red-900 dark:text-red-300 animate-fade-in">
          <div class="w-12 h-12 rounded-2xl bg-red-600 text-white flex items-center justify-center shrink-0">
            ${icon('x', 'w-6 h-6')}
          </div>
          <div>
            <h4 class="font-bold text-sm sm:text-base font-display">UNREGISTERED OR FRAUDULENT TICKET REFERENCE</h4>
            <p class="text-xs text-red-700 dark:text-red-300 mt-0.5">
              No matching booking was found for ID "${esc(state.verifyInput)}". Please inspect passenger paper pass or request online re-booking.
            </p>
          </div>
        </div>
      `;
    }
  }

  return `
    <div class="glass-card rounded-3xl p-6 sm:p-8 space-y-6 shadow-sm border max-w-3xl mx-auto">
      
      <div class="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
        <div class="flex items-center gap-3">
          <div class="w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
            ${icon('shield-check', 'w-6 h-6')}
          </div>
          <div>
            <h2 class="text-xl font-bold font-display text-slate-900 dark:text-white">${esc(t('inspectorTitle'))}</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('inspectorSub'))}</p>
          </div>
        </div>

        <button type="button" onclick="handleOpenScannerSimulation()" class="px-4 py-2.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition flex items-center gap-2 shadow-md">
          ${icon('scan-line', 'w-4 h-4')} ${esc(t('simScannerBtn'))}
        </button>
      </div>

      <!-- Search Input Form -->
      <form onsubmit="return handleVerifyForm(event)" class="space-y-3">
        <label for="inspector-input" class="block text-xs font-mono font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          ${esc(t('enterTicketId'))}
        </label>
        <div class="flex items-center gap-2">
          <div class="relative flex-1">
            <div class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              ${icon('search', 'w-4 h-4')}
            </div>
            <input id="inspector-input" type="text" value="${esc(state.verifyInput)}" oninput="handleVerifyInput(this.value)" placeholder="e.g. ETH-BUS-M4K8L9-421" class="w-full pl-10 pr-4 py-3 text-sm font-mono font-bold uppercase bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 text-slate-900 dark:text-white" />
          </div>
          <button type="submit" class="px-6 py-3 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-sm rounded-2xl transition shadow-md shrink-0">
            ${esc(t('verifyTicketBtn'))}
          </button>
        </div>
      </form>

      ${quickChips}
      ${resultHtml}

    </div>
  `;
}

/* ==========================================================================
   TAB 5: OPERATOR ANALYTICS DASHBOARD
   ========================================================================== */

function renderAnalyticsTab() {
  const tickets = state.ticketsHistory;
  const activeTickets = tickets.filter(tk => tk.status !== 'CANCELLED' && tk.status !== 'EXPIRED');
  const paidTickets = activeTickets.filter(tk => tk.status === 'CONFIRMED' || tk.status === 'BOARDED');
  const totalRevenue = paidTickets.reduce((sum, tk) => sum + (tk.totalPrice || 0), 0);
  const totalPassengers = activeTickets.reduce((sum, tk) => sum + (tk.seats ? tk.seats.length : 1), 0);
  const totalBoarded = activeTickets.filter(tk => tk.status === 'BOARDED').length;
  const fleetTotal = BUS_FLEET.length;

  const kpi = (label, icoName, tone, value, unit, foot) => `
    <article class="sb-op-card">
      <div class="sb-op-top">
        <span class="sb-op-label">${esc(label)}</span>
        <span class="sb-op-ico sb-op-ico--${tone}">${icon(icoName, 'w-4 h-4')}</span>
      </div>
      <div class="sb-op-val">${value}${unit ? `<small>${esc(unit)}</small>` : ''}</div>
      <div class="sb-op-foot${foot.tone ? ' sb-op-foot--' + foot.tone : ''}">${foot.icon ? icon(foot.icon, 'w-3.5 h-3.5') : ''}${esc(foot.text)}</div>
    </article>
  `;

  return `
    <div class="space-y-7">

      <div class="sb-op-head">
        <div class="sb-op-head-ico">${icon('bar-chart-3', 'w-6 h-6')}</div>
        <div>
          <h2>${esc(t('analyticsTab'))}</h2>
          <p>Live revenue, bookings and fleet status</p>
        </div>
      </div>

      <div class="sb-op-grid">
        ${kpi(t('statsGrossRev'), 'dollar-sign', 'green', money(totalRevenue), 'ETB', { tone: 'green', icon: 'trending-up', text: 'Confirmed payments only' })}
        ${kpi(t('statsBookings'), 'ticket', 'teal', activeTickets.length, 'passes', { text: 'Total issued tickets' })}
        ${kpi(t('statsRiders'), 'users', 'purple', totalPassengers, 'riders', { tone: 'purple', text: totalBoarded + ' marked boarded' })}
        ${kpi(t('statsFleetOnRoad'), 'bus', 'amber', fleetTotal + ' / ' + fleetTotal, '', { tone: 'green', text: fleetTotal ? '100% Operational Status' : 'No buses in service' })}
      </div>

      <section class="sb-op-panel">
        <div class="sb-op-panel-head">
          <div>
            <h3>${esc(t('transitControlTitle'))}</h3>
            <p>${esc(t('transitControlSub'))}</p>
          </div>
          <button type="button" onclick="handleExportHistoryJSON()" class="sb-op-export">
            ${icon('download', 'w-4 h-4')} ${esc(t('exportJsonDb'))}
          </button>
        </div>

        <div class="sb-op-info-grid">
          <div class="sb-op-info">
            <span class="sb-op-info-ico">${icon('activity', 'w-4 h-4')}</span>
            <div>
              <h4>Network Health</h4>
              <p>All communication nodes across Addis Ababa, Bahir Dar, Hawassa and Dire Dawa are syncing with zero latency.</p>
            </div>
          </div>
          <div class="sb-op-info">
            <span class="sb-op-info-ico">${icon('shield', 'w-4 h-4')}</span>
            <div>
              <h4>Security &amp; Compliance</h4>
              <p>Fully compliant with the Federal Transport Authority digital manifest guidelines for intercity express coach lines.</p>
            </div>
          </div>
        </div>
      </section>

    </div>
  `;
}

/* ==========================================================================
   MODALS: SCANNER SIMULATION & SHARE PASS
   ========================================================================== */

function renderModals() {
  let out = '';

  // Session Locked / Expired Modal (2:30 inactivity or cross-browser URL block)
  if (state.sessionLocked) {
    const isBlocked = state.sessionLockReason === 'blocked';
    out += `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-lg animate-fade-in">
        <div class="glass-card max-w-md w-full rounded-3xl p-7 shadow-2xl border space-y-5 text-center bg-white/95 dark:bg-slate-900/95">
          <div class="w-16 h-16 rounded-3xl ${isBlocked ? 'bg-red-500/15 text-red-500' : 'bg-amber-500/15 text-amber-500'} flex items-center justify-center mx-auto">
            ${icon(isBlocked ? 'shield-alert' : 'clock', 'w-8 h-8')}
          </div>
          <div class="space-y-2">
            <h3 class="font-bold text-xl font-display text-slate-900 dark:text-white">${esc(t(isBlocked ? 'sessionBlockedTitle' : 'sessionClosedTitle'))}</h3>
            <p class="text-sm text-slate-600 dark:text-slate-300">${esc(t(isBlocked ? 'sessionBlockedSub' : 'sessionClosedSub'))}</p>
          </div>
          <button type="button" onclick="window.location.reload()" class="w-full py-3.5 px-5 rounded-full bg-[#151B23] hover:bg-[#0D1117] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-sm shadow-lg transition">
            ${esc(t('startNewSession'))}
          </button>
        </div>
      </div>
    `;
    return out;
  }

  // Session warning: 30 seconds left before the session closes
  if (state.sessionWarning && !state.sessionLocked) {
    const left = Math.max(0, state.sessionSecondsLeft);
    out += `
      <div id="sb-session-warning" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in" role="alertdialog" aria-modal="true" aria-labelledby="sb-session-warn-title">
        <div class="glass-card max-w-sm w-full rounded-3xl p-7 shadow-2xl border space-y-4 text-center bg-white/95 dark:bg-slate-900/95">
          <div class="w-16 h-16 rounded-3xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
            ${icon('clock', 'w-8 h-8')}
          </div>
          <div class="space-y-2">
            <h3 id="sb-session-warn-title" class="font-bold text-xl font-display text-slate-900 dark:text-white">${esc(t('sessionWarnTitle'))}</h3>
            <p class="text-sm text-slate-600 dark:text-slate-300">${esc(t('sessionWarnBefore'))} <span id="sb-session-warn-seconds" class="font-mono font-extrabold text-lg text-red-600 dark:text-red-400">${left}</span> ${esc(t('sessionWarnAfter'))}</p>
          </div>
          <button type="button" onclick="handleKeepSessionAlive()" class="w-full py-3.5 px-5 rounded-full bg-[#151B23] hover:bg-[#0D1117] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-sm shadow-lg transition">
            ${esc(t('sessionWarnBtn'))}
          </button>
          <p class="text-[11px] sb-sub">${esc(t('sessionWarnNote'))}</p>
        </div>
      </div>
    `;
    return out;
  }

  // Simulated Camera Scanner Modal
  if (state.scannerModal) {
    out += `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
        <div class="glass-card max-w-md w-full rounded-3xl p-6 shadow-2xl border space-y-5 text-center">
          
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-base text-slate-900 dark:text-white font-display flex items-center gap-2">
              ${icon('camera', 'w-5 h-5 text-brand-500')} Scanner Camera Viewfinder
            </h3>
            <button onclick="handleCloseScannerModal()" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
              ${icon('x', 'w-5 h-5')}
            </button>
          </div>

          <!-- Simulated Laser Scanner Screen -->
          <div class="relative w-64 h-64 mx-auto rounded-3xl bg-slate-900 border-4 border-brand-500 overflow-hidden flex items-center justify-center shadow-2xl">
            <div class="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-red-500 to-transparent animate-scanline"></div>
            <div class="w-48 h-48 border-2 border-dashed border-white/40 rounded-2xl flex flex-col items-center justify-center text-slate-400 text-xs font-mono p-4">
              ${icon('qr-code', 'w-16 h-16 text-slate-500 mb-2')}
              <span>Align QR code in frame</span>
            </div>
          </div>

          <p class="text-xs text-slate-500 dark:text-slate-400">Click a passenger from your memory list below to simulate an instantaneous camera optical scan:</p>

          <div class="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            ${state.ticketsHistory.map(tk => `
              <button data-tid="${esc(tk.ticketId)}" onclick="handleSimulateScanTicket(this.dataset.tid)" class="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-brand-600 hover:text-white text-slate-800 dark:text-slate-200 font-bold transition flex items-center justify-between">
                <span>${esc(tk.ticketId)}</span>
                <span class="text-[10px] font-normal opacity-80">${esc(tk.passenger.fullName)}</span>
              </button>
            `).join('')}
          </div>

          <button onclick="handleCloseScannerModal()" class="w-full py-3 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs">
            Close Scanner
          </button>
        </div>
      </div>
    `;
  }

  // Payment Authorization Modal (Simulating Telebirr / CBE USSD Push)
  if (state.paymentModal && state.paymentModal.open && state.paymentModal.pendingTicket) {
    const pt = state.paymentModal.pendingTicket;
    const pm = PAYMENT_METHODS[pt.paymentMethod] || Object.values(PAYMENT_METHODS)[0] || { accent: 'from-amber-500 to-amber-700', icon: 'credit-card', name: pt.paymentMethod || 'Pay' };
    out += `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
        <div class="glass-card max-w-sm w-full rounded-3xl p-6 shadow-2xl border space-y-5 text-center">
          
          <div class="w-16 h-16 rounded-3xl bg-gradient-to-br ${pm.accent} text-white flex items-center justify-center mx-auto shadow-lg">
            ${icon(pm.icon, 'w-8 h-8')}
          </div>

          <div>
            <h3 class="font-bold text-lg font-display text-slate-900 dark:text-white">${esc(pm.name)} Payment Authorization</h3>
            <span class="text-xs font-mono text-slate-500 dark:text-slate-400">Booking is saved as PENDING PAYMENT until staff confirm it</span>
          </div>

          <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-left space-y-2 text-xs font-mono">
            <div class="flex items-center justify-between">
              <span class="text-slate-400">Merchant Code:</span>
              <span class="font-bold text-slate-900 dark:text-white">${esc(pt.paymentAccount)}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-slate-400">Passenger Phone:</span>
              <span class="font-bold text-slate-900 dark:text-white">${esc(pt.passenger.phone)}</span>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
              <span class="text-slate-400 font-bold">Total Deduction:</span>
              <span class="text-base font-extrabold text-brand-600 dark:text-brand-400">${money(pt.totalPrice)} ETB</span>
            </div>
          </div>

          <div class="text-left">
            <label for="payment-reference" class="block text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">${esc(t('paymentReferenceLabel'))}</label>
            <input id="payment-reference" type="text" maxlength="60" value="${esc(state.paymentModal.reference || '')}" oninput="handlePaymentReference(this.value)" placeholder="e.g. TB-88421093" class="w-full px-4 py-3 text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-500/25 text-slate-900 dark:text-white" />
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">${esc(t('paymentReferenceHint'))}</p>
            ${state.paymentModal.error ? `<p class="text-xs font-bold text-red-600 dark:text-red-400 mt-1.5">${esc(state.paymentModal.error)}</p>` : ''}
          </div>

          <p class="text-xs text-slate-500 dark:text-slate-400">${esc(t('policyLine2'))} Submit the booking now. Staff confirm the payment before travel.</p>

          <div class="space-y-2">
            <button type="button" onclick="handleAuthorizePayment()" ${state.paymentModal.busy ? 'disabled' : ''} class="sb-btn sb-btn-primary w-full">
              ${icon('check-circle-2', 'w-4 h-4')} Submit Booking (Payment Pending)
            </button>
            <button type="button" onclick="handleCancelPayment()" class="sb-btn sb-btn-secondary w-full">
              Cancel Transaction
            </button>
          </div>

        </div>
      </div>
    `;
  }

  // Reschedule Date Modal
  if (state.rescheduleModal && state.rescheduleModal.open) {
    const t = state.ticketsHistory.find(x => x.ticketId === state.rescheduleModal.ticketId);
    out += `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
        <div class="glass-card max-w-sm w-full rounded-3xl p-6 shadow-2xl border space-y-4">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-base text-slate-900 dark:text-white font-display flex items-center gap-2">
              ${icon('calendar-clock', 'w-4 h-4 text-sky-500')} Reschedule Travel Date
            </h3>
            <button onclick="handleCloseReschedule()" class="p-1 rounded-lg text-slate-400">
              ${icon('x', 'w-5 h-5')}
            </button>
          </div>

          ${t ? `
            <div class="text-xs font-mono space-y-1.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
              <div>Ticket ID: <strong>${esc(t.ticketId)}</strong></div>
              <div>Route: <strong>${esc(t.from)} ➔ ${esc(t.to)}</strong></div>
              <div>Current Date: <span class="text-brand-600 dark:text-brand-400 font-bold">${esc(t.travelDate)}</span></div>
            </div>

            <div>
              <label for="reschedule-date" class="block text-xs font-mono font-bold text-slate-500 uppercase tracking-wider mb-1">
                Select New Travel Date (Free of Charge)
              </label>
              <input id="reschedule-date" type="date" min="${todayStr(0)}" value="${esc(state.rescheduleModal.newDate || t.travelDate)}" onchange="handleRescheduleDateChange(this.value)" class="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs focus:ring-2 focus:ring-sky-500/30" />
            </div>

            <div class="flex items-center gap-2 pt-2">
              <button type="button" onclick="handleConfirmReschedule()" class="flex-1 py-3 px-4 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md transition">
                Confirm New Date
              </button>
              <button type="button" onclick="handleCloseReschedule()" class="py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs">
                Cancel
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Cancel & Refund Modal
  if (state.cancelModal && state.cancelModal.open) {
    const t = state.ticketsHistory.find(x => x.ticketId === state.cancelModal.ticketId);
    const paid = t && t.status !== 'PENDING_PAYMENT';
    const pct = paid ? Number(POLICY.refundPercent || 0) : 0;
    const refundAmt = t ? Math.round(t.totalPrice * pct / 100) : 0;
    const feeAmt = t ? (t.totalPrice - refundAmt) : 0;
    out += `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
        <div class="glass-card max-w-sm w-full rounded-3xl p-6 shadow-2xl border space-y-4">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-base text-red-600 dark:text-red-400 font-display flex items-center gap-2">
              ${icon('alert-triangle', 'w-4 h-4')} Cancel Ticket &amp; Refund
            </h3>
            <button onclick="handleCloseCancel()" class="p-1 rounded-lg text-slate-400">
              ${icon('x', 'w-5 h-5')}
            </button>
          </div>

          ${t ? `
            <p class="text-xs text-slate-500 dark:text-slate-400">
              ${esc(state.lang === 'am' ? 'ቲኬት' : 'Are you sure you want to cancel ticket')} <strong class="text-slate-800 dark:text-slate-200">${esc(t.ticketId)}</strong> ${esc(state.lang === 'am' ? 'ለ' + t.passenger.fullName + ' መሰርዝ ይፈልጋሉ?' : 'for ' + t.passenger.fullName + '?')}
            </p>

            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-mono space-y-1.5">
              ${paid ? `
                <div class="flex items-center justify-between">
                  <span class="text-slate-400">Original Fare Paid:</span>
                  <span class="font-bold">${money(t.totalPrice)} ETB</span>
                </div>
                <div class="flex items-center justify-between text-red-600">
                  <span>Station Fee (${100 - pct}%):</span>
                  <span>-${money(feeAmt)} ETB</span>
                </div>
                <div class="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 font-bold text-amber-600 dark:text-amber-400 text-sm">
                  <span>Net Refund to Mobile Wallet:</span>
                  <span>${money(refundAmt)} ETB</span>
                </div>
              ` : `
                <div class="flex items-center justify-between">
                  <span class="text-slate-400">Booking Fare:</span>
                  <span class="font-bold">${money(t.totalPrice)} ETB</span>
                </div>
                <div class="flex items-center justify-between text-red-600">
                  <span>Payment Status:</span>
                  <span class="font-bold">Unpaid — No Refund</span>
                </div>
              `}
            </div>

            <p class="text-[11px] text-slate-400 font-mono">${paid
              ? `Refund will be processed to ${esc(t.passenger.phone)} via ${esc(t.paymentMethod || 'Telebirr')}. Policy: ${pct}% refund on confirmed payments before departure.`
              : 'This booking is unpaid. No money is refunded. The seats are released now.'}</p>

            <div class="flex items-center gap-2 pt-2">
              <button type="button" onclick="handleConfirmCancel()" class="flex-1 py-3 px-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition">
                Confirm Cancellation
              </button>
              <button type="button" onclick="handleCloseCancel()" class="py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs">
                Keep Ticket
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Share Ticket Modal
  if (state.shareModal && state.issuedTicket) {
    const t = state.issuedTicket;
    out += `
      <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
        <div class="glass-card max-w-sm w-full rounded-3xl p-6 shadow-2xl border space-y-4">
          <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 class="font-bold text-base text-slate-900 dark:text-white font-display flex items-center gap-2">
              ${icon('share-2', 'w-4 h-4 text-brand-500')} Share Boarding Pass
            </h3>
            <button onclick="handleCloseShareModal()" class="p-1 rounded-lg text-slate-400">
              ${icon('x', 'w-5 h-5')}
            </button>
          </div>

          <p class="text-xs text-slate-500 dark:text-slate-400">Send itinerary details directly to the passenger or family members:</p>

          <div class="space-y-2">
            <button onclick="handleCopyShareSummary()" class="w-full py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-brand-600 hover:text-white text-slate-800 dark:text-slate-200 font-bold text-xs transition flex items-center justify-center gap-2">
              ${icon('copy', 'w-4 h-4')} Copy Full Journey Summary
            </button>
            <button onclick="handleNativeShare()" class="w-full py-3 px-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs transition flex items-center justify-center gap-2">
              ${icon('send', 'w-4 h-4')} Share via Mobile Apps (WhatsApp/Telegram)
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // Trip / Driver 5-Star Rating Modal
  if (state.reviewModal && state.reviewModal.open) {
    const t = state.ticketsHistory.find(x => x.ticketId === state.reviewModal.ticketId) || (state.issuedTicket && state.issuedTicket.ticketId === state.reviewModal.ticketId ? state.issuedTicket : null);
    if (t) {
      const bus = BUS_FLEET.find(b => b.busNumber === t.busNumber) || BUS_FLEET[0] || FALLBACK_BUS;
      const rating = state.reviewModal.rating || 5;
      const reviewTags = [
        'Smooth & Safe Driving',
        'Punctual Departure',
        'Spotless Clean Interior',
        'Polite & Helpful Crew',
        'Working Starlink Wi-Fi',
        'Cool Air Conditioning',
        'Pleasant Rest Stop',
        'Comfortable Seating'
      ];
      const selectedTags = state.reviewModal.selectedTags || [];

      const ratingDescriptions = {
        5: 'Outstanding - Exceeded Expectations',
        4: 'Very Good - Pleasant & Smooth Trip',
        3: 'Average - Standard Service',
        2: 'Needs Improvement - Minor Issues',
        1: 'Poor - Unsatisfactory Experience'
      };

      out += `
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
          <div class="glass-card max-w-lg w-full rounded-3xl p-6 sm:p-7 shadow-2xl border space-y-5">
            
            <div class="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div class="flex items-center gap-3">
                ${driverAvatarHtml(bus.driverAvatar, bus.driverName, 'w-12 h-12 rounded-xl')}
                <div>
                  <h3 class="font-bold text-base text-slate-900 dark:text-white font-display">Rate Your Journey &amp; Captain</h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 font-mono">${esc(t.driverName)} • ${esc(t.busNumber)}</p>
                </div>
              </div>
              <button onclick="handleCloseReview()" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                ${icon('x', 'w-5 h-5')}
              </button>
            </div>

            <!-- Trip Summary Chip -->
            <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-mono">
              <span class="font-bold text-slate-800 dark:text-slate-200">${esc(t.from)} ➔ ${esc(t.to)}</span>
              <span class="text-brand-600 dark:text-brand-400 font-bold">${esc(t.travelDate)} • Seats: #${t.seats.join(', #')}</span>
            </div>

            <!-- Star Rating Interactive Picker -->
            <div class="text-center py-2 space-y-2">
              <span class="text-xs font-mono text-slate-400 uppercase tracking-wider block font-medium">How would you rate your overall travel experience?</span>
              <div class="flex items-center justify-center gap-2">
                ${[1, 2, 3, 4, 5].map(star => `
                  <button type="button" onclick="handleSetReviewRating(${star})" class="p-1.5 rounded-xl hover:scale-125 transition-transform focus:outline-none">
                    <svg class="w-9 h-9 transition ${star <= rating ? 'text-amber-400 fill-amber-400 filter drop-shadow' : 'text-slate-300 dark:text-slate-700'}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
                    </svg>
                  </button>
                `).join('')}
              </div>
              <div class="text-xs font-bold font-mono text-amber-500 tracking-wide">
                ${rating} / 5 Stars — ${ratingDescriptions[rating] || ''}
              </div>
            </div>

            <!-- Quick Experience Highlights (Pill Toggles) -->
            <div class="space-y-1.5">
              <label class="block text-xs font-mono font-bold text-slate-500 uppercase tracking-wider">
                Highlights &amp; Passenger Feedback
              </label>
              <div class="flex flex-wrap gap-1.5">
                ${reviewTags.map(tag => {
                  const active = selectedTags.includes(tag);
                  return `
                    <button type="button" onclick="handleToggleReviewTag('${esc(tag)}')" class="px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                      active
                        ? 'bg-brand-600 text-white font-bold shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }">
                      ${active ? '✓ ' : '+ '}${esc(tag)}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- Optional Review Comment -->
            <div>
              <label for="review-comment-input" class="block text-xs font-mono font-bold text-slate-500 uppercase tracking-wider mb-1">
                Additional Comments for Driver &amp; Management (Optional)
              </label>
              <textarea id="review-comment-input" rows="2" placeholder="Tell us what you enjoyed or what could be improved..." oninput="handleReviewCommentChange(this.value)" class="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-brand-500/30">${esc(state.reviewModal.comment || '')}</textarea>
            </div>

            <div class="flex items-center gap-2 pt-2">
              <button type="button" onclick="handleConfirmReview()" class="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-extrabold text-xs shadow-lg shadow-amber-500/20 transition flex items-center justify-center gap-1.5">
                ${icon('star', 'w-4 h-4 fill-slate-950')} Submit Verified Review
              </button>
              <button type="button" onclick="handleCloseReview()" class="py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs">
                Cancel
              </button>
            </div>

          </div>
        </div>
      `;
    }
  }

  return out;
}

/* ==========================================================================
   FOOTER COMPONENT
   ========================================================================== */

function renderFooter() {
  return `
    <footer class="border-t border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-[#0c1017]/80 py-7 text-xs font-medium text-slate-500 dark:text-slate-400 mt-10 mb-16 lg:mb-0 no-print">
      <div class="max-w-[1380px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div class="flex items-center gap-2.5">
          <img src="assets/img/smart_bus_emblem.jpg?v=3" alt="Smart Bus Express" class="sb-footer-logo" />
          <div>
            <span class="font-semibold text-slate-900 dark:text-white font-display text-sm">${esc(t('footerTitle'))}</span>
            <span class="text-[11px] text-slate-400 ml-1.5">© 2026 Ethiopia</span>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-center sm:text-right">
          <span>${esc(t('footerTag1'))}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(t('footerTag2'))}</span>
          <span aria-hidden="true">·</span>
          <span>${esc(t('footerTag3'))}</span>
          <span aria-hidden="true">·</span>
          <a href="/admin/" class="font-semibold text-amber-600 dark:text-amber-400 hover:underline">${esc(t('adminPanel'))}</a>
        </div>
      </div>
    </footer>
  `;
}

/* ==========================================================================
   EVENT HANDLERS & ACTIONS
   ========================================================================== */

function handleTabClick(tab) {
  state.activeTab = tab;
  render();
  if (tab === 'book') { refreshTrips(); refreshTakenSeats(true); }
}

function handleToggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveStorage('smart_bus_theme', state.theme);
  applyThemeClass();
  render();
}

function handleLangChange(lang) {
  state.lang = lang === 'am' ? 'am' : 'en';
  saveStorage('smart_bus_lang', state.lang);
  applyLangClass();
  render();
}

function handleTripTypeChange(type) {
  state.tripType = type;
  render();
}

function handleRouteChange(field, value) {
  state.route[field] = value;
  if (field === 'from' || field === 'to') {
    state.selectedTripId = null;
    state.selectedTrip = null;
  }
  render();
  if (field === 'from' || field === 'to' || field === 'travelDate') refreshTrips(true);
  refreshTakenSeats();
}

function handleSwapRoute() {
  const { from, to } = state.route;
  state.route.from = to;
  state.route.to = from;
  state.selectedTripId = null;
  state.selectedTrip = null;
  render();
  refreshTrips(true);
}

function handleQuickDate(offset) {
  state.route.travelDate = todayStr(offset);
  if (state.tripType === 'round-trip') {
    state.route.returnDate = todayStr(offset + 3);
  }
  state.selectedTripId = null;
  state.selectedTrip = null;
  render();
  refreshTrips(true);
  refreshTakenSeats();
}

function handleClassSelect(tierKey) {
  const trips = Array.isArray(state.availableTrips) ? state.availableTrips : [];
  const bus = fleetBusForTier(tierKey);
  if (!bus) {
    playTone('error');
    return;
  }
  const changedTier = state.busClass !== tierKey;
  state.busClass = tierKey;
  if (changedTier) { TT.tier = null; TT.yaw = 0; TT.pitch = 0; ttStopInertia(); }

  const match = trips.find(tr => tr.bookable && tr.classCode === tierKey) || trips.find(tr => tr.bookable);
  if (match) {
    const changedTrip = state.selectedTripId !== match.id;
    selectTripLocal(match, tierKey);
    if (changedTrip || changedTier) {
      state.selectedSeats = [];
      state.seatFilter = 'all';
    }
    playTone('beep');
    render();
    refreshTakenSeats(true);
    return;
  }

  state.selectedBus = Object.assign({}, bus);
  if (changedTier) {
    state.selectedSeats = [];
    state.seatFilter = 'all';
  }
  playTone('beep');
  if (!trips.length && !state.tripsLoading) {
    render();
    refreshTrips(true);
    return;
  }
  render();
}

function handlePartySelect(party) {
  state.passenger.party = party;
  const defaults = { Solo: 1, Couple: 2, Family: 3, Group: 4 };
  state.passenger.travellers = defaults[party] || 1;
  const n = Math.max(1, state.passenger.travellers || 1);
  if (!Array.isArray(state.passenger.names)) state.passenger.names = [];
  while (state.passenger.names.length < n) state.passenger.names.push('');
  state.passenger.names = state.passenger.names.slice(0, n);
  state.passenger.fullName = state.passenger.names.map(s => (s || '').trim()).filter(Boolean).join(', ');
  playTone('beep');
  render();
}

function handleSeatFilter(filter) {
  // Tap the active button again to clear the filter and show all seats.
  state.seatFilter = state.seatFilter === filter ? 'all' : filter;
  render();
}

function handleSeatViewMode(mode) {
  state.seatViewMode = mode === '2d' ? '2d' : '3d';
  render();
}

function handleToggleSeat(num) {
  if (isSeatTaken(num)) {
    playTone('error');
    return;
  }
  if (state.selectedSeats.includes(num)) {
    state.selectedSeats = state.selectedSeats.filter(s => s !== num);
  } else {
    state.selectedSeats = [...state.selectedSeats, num].sort((a, b) => a - b);
  }
  playTone('beep');
  render();
}

/* ---- Input validation rules (mirror of the PHP rules in includes/tickets.php) ---- */
const PASSENGER_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} ,'.-]*$/u;
const PASSENGER_PHONE_RE = /^\+?[0-9 ()\-]+$/;
const PASSENGER_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const PASSENGER_PARTY = ['Solo', 'Couple', 'Family', 'Group'];
const PASSENGER_TYPES = ['Adult', 'Child', 'Student', 'Senior', 'Infant'];
const PASSENGER_GENDERS = ['Unspecified', 'Female', 'Male'];
const PASSENGER_MEALS = ['Standard Highland Snack & Coffee', 'Vegan / Fasting Menu (Tsom)', 'Diabetic / Sugar-Free Snack', 'Kids Meal Pack'];
const PASSENGER_ASSIST = ['None', 'Wheelchair / Mobility Assistance', 'Travelling with Infant', 'Fragile Medicine / Cold Storage'];

function isValidName(v) {
  const s = String(v || '').trim();
  return s.length >= 2 && s.length <= 120 && PASSENGER_NAME_RE.test(s);
}

function isValidPhone(v) {
  const s = String(v || '').trim();
  if (!s || s.length > 40 || !PASSENGER_PHONE_RE.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function isValidEmail(v) {
  const s = String(v || '').trim();
  return s === '' || (s.length <= 150 && PASSENGER_EMAIL_RE.test(s));
}

function setPassengerError(field, errId, msg) {
  state.passengerErrors[field] = msg || '';
  const el = document.getElementById(errId);
  if (el) el.textContent = msg || '';
}

function handlePassengerInput(field, value) {
  const raw = String(value);

  if (field === 'fullName') {
    const clean = raw.replace(/[^\p{L}\p{M} ,'.-]/gu, '').replace(/\s{2,}/g, ' ').slice(0, 120);
    state.passenger.fullName = clean;
    const el = document.getElementById('passenger-name');
    if (el && el.value !== clean) el.value = clean;
    let msg = '';
    if (clean !== raw) msg = 'Only letters, spaces, apostrophes, hyphens and dots are allowed.';
    else if (clean.trim() && !isValidName(clean)) msg = 'Enter at least 2 letters.';
    setPassengerError('fullName', 'passenger-name-err', msg);
    return;
  }

  if (field === 'phone' || field === 'emergencyContact') {
    const clean = raw.replace(/[^0-9 +()\-]/g, '').slice(0, 40);
    state.passenger[field] = clean;
    const isPhone = field === 'phone';
    const el = document.getElementById(isPhone ? 'passenger-phone' : 'passenger-emergency');
    if (el && el.value !== clean) el.value = clean;
    let msg = '';
    if (clean !== raw) msg = 'Use digits only. Spaces, +, - and brackets are allowed.';
    else if (clean.trim() && !isValidPhone(clean)) msg = 'Enter 7 to 15 digits, e.g. 0911 22 33 44.';
    setPassengerError(field, isPhone ? 'passenger-phone-err' : 'passenger-emergency-err', msg);
    return;
  }

  if (field === 'email') {
    const clean = raw.replace(/\s+/g, '').slice(0, 150);
    state.passenger.email = clean;
    const el = document.getElementById('passenger-email');
    if (el && el.value !== clean) el.value = clean;
    let msg = '';
    if (clean !== raw) msg = 'Email cannot contain spaces.';
    else if (clean && !isValidEmail(clean)) msg = 'Enter a valid email, e.g. name@example.com.';
    setPassengerError('email', 'passenger-email-err', msg);
    return;
  }

  if (field === 'travellers') {
    let n = parseInt(raw.replace(/\D/g, ''), 10);
    if (!n || n < 1) n = 1;
    if (n > 12) n = 12;
    state.passenger.travellers = n;
    if (!Array.isArray(state.passenger.names)) state.passenger.names = [];
    while (state.passenger.names.length < n) state.passenger.names.push('');
    state.passenger.names = state.passenger.names.slice(0, n);
    state.passenger.fullName = state.passenger.names.map(s => (s || '').trim()).filter(Boolean).join(', ');
    const el = document.getElementById('passenger-travellers');
    if (el && el.value !== String(n)) el.value = String(n);
    render();
    return;
  }

  // Dropdown fields only accept the listed options
  if (field === 'gender' && !PASSENGER_GENDERS.includes(raw)) return;
  if (field === 'passengerType' && !PASSENGER_TYPES.includes(raw)) return;
  if (field === 'party' && !PASSENGER_PARTY.includes(raw)) return;
  if (field === 'meal' && !PASSENGER_MEALS.includes(raw)) return;
  if (field === 'assistance' && !PASSENGER_ASSIST.includes(raw)) return;

  state.passenger[field] = raw;
}

function handlePassengerName(index, value) {
  if (!Array.isArray(state.passenger.names)) state.passenger.names = [''];
  const n = Math.max(1, state.passenger.travellers || 1);
  while (state.passenger.names.length < n) state.passenger.names.push('');
  state.passenger.names = state.passenger.names.slice(0, n);
  const raw = String(value || '');
  const clean = raw.replace(/[^\p{L}\p{M} ,'.-]/gu, '').replace(/\s{2,}/g, ' ').slice(0, 120);
  state.passenger.names[index] = clean;
  state.passenger.fullName = state.passenger.names.map(s => (s || '').trim()).filter(Boolean).join(', ');
  const el = document.getElementById('passenger-name-' + index);
  if (el && el.value !== clean) el.value = clean;
  let msg = '';
  if (clean !== raw) msg = 'Only letters, spaces, apostrophes, hyphens, commas and dots are allowed.';
  else if (state.passenger.fullName.trim() && !isValidName(state.passenger.fullName)) msg = 'Enter at least 2 letters.';
  setPassengerError('fullName', 'passenger-name-err', msg);
}

function handleToggleAddon(key) {
  state.addOns[key] = !state.addOns[key];
  playTone('beep');
  render();
}

function handlePromoInput(val) {
  const clean = String(val || '').toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 30);
  state.promoInput = clean;
  const el = document.getElementById('promo-input');
  if (el && el.value !== clean) el.value = clean;
}

function handleApplyPromo() {
  const code = (state.promoInput || '').trim().toUpperCase();
  if (!code) return;
  if (!/^[A-Z0-9-]{2,30}$/.test(code)) {
    state.appliedPromo = null;
    state.promoMessage = { type: 'error', text: 'Promo code may only contain letters and numbers (2 to 30 characters).' };
    playTone('error');
    render();
    return;
  }

  if (PROMO_CODES[code]) {
    state.appliedPromo = { code, ...PROMO_CODES[code] };
    state.promoMessage = { type: 'success', text: `Success! ${PROMO_CODES[code].label} applied.` };
    playTone('success');
  } else {
    state.appliedPromo = null;
    state.promoMessage = { type: 'error', text: 'Invalid promo code. Please check spelling.' };
    playTone('error');
  }
  render();
}

function handlePaymentSelect(method) {
  state.paymentMethod = method;
  if (PAYMENT_METHODS[method]) {
    state.paymentAccount = PAYMENT_METHODS[method].defaultAccount;
  }
  render();
}

function handleClearError() {
  state.validationError = null;
  render();
}

function handleGenerateTicket() {
  state.validationError = null;
  const p = state.passenger;
  const r = state.route;

  if (!p.fullName.trim()) {
    state.validationError = 'Please enter passenger full name.';
    playTone('error');
    render();
    return;
  }
  if (!isValidName(p.fullName)) {
    state.validationError = 'Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).';
    playTone('error');
    render();
    return;
  }
  if (!p.phone.trim()) {
    state.validationError = 'Please enter a valid passenger phone number for travel SMS.';
    playTone('error');
    render();
    return;
  }
  if (!isValidPhone(p.phone)) {
    state.validationError = 'Phone number must have 7 to 15 digits, for example 0911 22 33 44.';
    playTone('error');
    render();
    return;
  }
  if (!isValidEmail(p.email)) {
    state.validationError = 'Please enter a valid email address, for example name@example.com.';
    playTone('error');
    render();
    return;
  }
  if (p.emergencyContact.trim() && !isValidPhone(p.emergencyContact)) {
    state.validationError = 'Emergency contact must be a valid phone number with 7 to 15 digits.';
    playTone('error');
    render();
    return;
  }
  if (!Number.isInteger(Number(p.travellers)) || Number(p.travellers) < 1 || Number(p.travellers) > 12) {
    state.validationError = 'Number of travellers must be a whole number from 1 to 12.';
    playTone('error');
    render();
    return;
  }
  if (r.from === r.to) {
    state.validationError = 'Departure city and destination city must be different.';
    playTone('error');
    render();
    return;
  }
  if (!state.selectedTrip || !state.selectedTrip.bookable) {
    state.validationError = 'Please choose an available bus tier in Step 2.';
    playTone('error');
    render();
    return;
  }
  if (state.selectedSeats.length === 0) {
    state.validationError = 'Please select at least one coach seat from the seating chart (Step 3).';
    playTone('error');
    render();
    return;
  }
  if (!state.paymentMethod) {
    state.validationError = 'Please select an authorized payment method.';
    playTone('error');
    render();
    return;
  }

  const clashSeats = state.selectedSeats.filter(isSeatTaken);
  if (clashSeats.length) {
    state.validationError = `Seat ${clashSeats.join(', ')} is no longer available. Please choose another seat.`;
    state.selectedSeats = state.selectedSeats.filter(s => !isSeatTaken(s));
    playTone('error');
    render();
    return;
  }

  const breakdown = calculateFareBreakdown();
  const randomSuffix = Math.floor(Math.random() * 900 + 100);
  const ticketId = `ETH-BUS-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`;

  const draftTicket = {
    ticketId,
    passenger: { ...p },
    busNumber: state.selectedBus.busNumber,
    plateNumber: state.selectedBus.plateNumber,
    driverName: state.selectedBus.driverName,
    from: r.from,
    to: r.to,
    busClass: state.busClass,
    tripType: state.tripType,
    seats: [...state.selectedSeats],
    totalPrice: breakdown.netTotal,
    breakdown,
    travelDate: r.travelDate,
    returnDate: state.tripType === 'round-trip' ? r.returnDate : null,
    tripId: state.selectedTrip.id,
    departureTime: state.selectedTrip.departureTime,
    arrivalTime: state.selectedTrip.arrivalTime,
    durationHours: state.selectedTrip.durationHours,
    distanceKm: getRouteDistanceKm(r.from, r.to),
    paymentMethod: state.paymentMethod,
    paymentAccount: state.paymentAccount,
    issuedAt: new Date().toISOString(),
    status: 'PENDING_PAYMENT',
    busId: state.selectedBus.id,
    addOns: { ...state.addOns },
    promoCode: state.appliedPromo ? state.appliedPromo.code : null
  };

  // Open Payment Authorization Modal for Telebirr / CBE Checkout
  state.paymentModal = {
    open: true,
    pendingTicket: draftTicket,
    reference: '',
    error: null,
    busy: false
  };
  playTone('beep');
  render();
}

async function handleAuthorizePayment() {
  if (!state.paymentModal.pendingTicket || state.paymentModal.busy) return;
  const ref = String(state.paymentModal.reference || '').trim();
  if (!/^[A-Za-z0-9 .\-]{2,60}$/.test(ref)) {
    state.paymentModal.error = 'Enter the payment reference from your payment receipt (2 to 60 letters, numbers, spaces, dots or dashes).';
    playTone('error');
    render();
    return;
  }
  const draft = Object.assign({}, state.paymentModal.pendingTicket, { paymentReference: ref });
  state.paymentModal.error = null;
  state.paymentModal.busy = true;
  render();
  try {
    const data = await apiCall('create', { ticket: draft });
    const newTicket = data.ticket;
    state.paymentModal.open = false;
    state.paymentModal.pendingTicket = null;
    state.paymentModal.reference = '';
    state.paymentModal.busy = false;
    state.paymentModal.error = null;
    state.issuedTicket = newTicket;
    state.ticketsHistory = [newTicket, ...state.ticketsHistory];
    playTone('success');
    render();
    refreshTakenSeats(true);
    refreshTrips(true);
  } catch (err) {
    state.paymentModal.open = false;
    state.paymentModal.pendingTicket = null;
    state.paymentModal.reference = '';
    state.paymentModal.busy = false;
    state.paymentModal.error = null;
    state.validationError = err.message || 'Payment could not be completed. Please try again.';
    playTone('error');
    render();
    refreshTakenSeats(true);
  }
}

function handleCancelPayment() {
  state.paymentModal.open = false;
  state.paymentModal.pendingTicket = null;
  state.paymentModal.reference = '';
  state.paymentModal.error = null;
  render();
}

function handleTicketViewMode(mode) {
  state.ticketViewMode = mode;
  render();
}

function handleFleetViewMode(mode) {
  state.fleetViewMode = mode;
  playTone('beep');
  render();
}

function handleMatrixCityChange(which, val) {
  if (which === 'A') state.matrixCityA = val;
  else if (which === 'B') state.matrixCityB = val;
  render();
}

function handleOpenReschedule(ticketId) {
  const t = state.ticketsHistory.find(x => x.ticketId === ticketId);
  if (!t) return;
  state.rescheduleModal = { open: true, ticketId, newDate: t.travelDate };
  render();
}

function handleCloseReschedule() {
  state.rescheduleModal.open = false;
  render();
}

function handleRescheduleDateChange(val) {
  state.rescheduleModal.newDate = val;
}

async function handleConfirmReschedule() {
  const t = state.ticketsHistory.find(x => x.ticketId === state.rescheduleModal.ticketId);
  if (!t) return;
  const newDate = state.rescheduleModal.newDate;
  if (newDate) {
    try {
      const data = await apiCall('reschedule', { ticketId: t.ticketId, newDate });
      t.travelDate = data.ticket.travelDate;
      playTone('success');
    } catch (err) {
      playTone('error');
      window.alert(tr(err.message || 'Could not reschedule this ticket.'));
    }
  }
  state.rescheduleModal.open = false;
  render();
  refreshTakenSeats(true);
}

function handleOpenCancel(ticketId) {
  state.cancelModal = { open: true, ticketId };
  render();
}

function handleCloseCancel() {
  state.cancelModal.open = false;
  render();
}

async function handleConfirmCancel() {
  const t = state.ticketsHistory.find(x => x.ticketId === state.cancelModal.ticketId);
  if (!t) return;
  try {
    const data = await apiCall('cancel', { ticketId: t.ticketId });
    t.status = data.ticket.status;
    playTone('success');
  } catch (err) {
    playTone('error');
    window.alert(tr(err.message || 'Could not cancel this ticket.'));
  }
  state.cancelModal.open = false;
  render();
  refreshTakenSeats(true);
}

function handleResetBookingForm() {
  state.issuedTicket = null;
  state.selectedSeats = [];
  state.appliedPromo = null;
  state.promoMessage = null;
  state.promoInput = '';
  state.validationError = null;
  state.selectedTripId = null;
  state.selectedTrip = null;
  render();
  refreshTrips(true);
  refreshTakenSeats(true);
}

function handleViewTicket(id) {
  const found = state.ticketsHistory.find(t => t.ticketId === id);
  if (found) {
    state.issuedTicket = found;
    state.activeTab = 'book';
    render();
  }
}

async function handleDeleteTicket(id) {
  if (window.confirm(tr('Delete this ticket record from your history?'))) {
    try {
      await apiCall('delete', { ticketId: id });
    } catch (err) {
      playTone('error');
      window.alert(tr(err.message || 'Could not delete this ticket.'));
      return;
    }
    state.ticketsHistory = state.ticketsHistory.filter(t => t.ticketId !== id);
    if (state.issuedTicket && state.issuedTicket.ticketId === id) {
      state.issuedTicket = null;
    }
    render();
    refreshTakenSeats(true);
  }
}

async function handleClearAllHistory() {
  if (window.confirm(tr('Are you sure you want to delete all booked tickets from this browser?'))) {
    try {
      await apiCall('clear_all', {});
    } catch (err) {
      playTone('error');
      window.alert(tr(err.message || 'Could not delete the tickets.'));
      return;
    }
    state.ticketsHistory = [];
    state.issuedTicket = null;
    render();
    refreshTakenSeats(true);
  }
}

function handleOpenReview(ticketId) {
  const t = state.ticketsHistory.find(x => x.ticketId === ticketId) || (state.issuedTicket && state.issuedTicket.ticketId === ticketId ? state.issuedTicket : null);
  if (!t) return;
  const existing = t.review || {};
  state.reviewModal = {
    open: true,
    ticketId,
    rating: existing.rating || 5,
    comment: existing.comment || '',
    selectedTags: existing.tags ? [...existing.tags] : ['Smooth & Safe Driving', 'Punctual Departure']
  };
  render();
}

function handleCloseReview() {
  state.reviewModal.open = false;
  render();
}

function handleSetReviewRating(rating) {
  state.reviewModal.rating = Number(rating);
  render();
}

function handleToggleReviewTag(tag) {
  const list = state.reviewModal.selectedTags || [];
  const idx = list.indexOf(tag);
  if (idx > -1) {
    list.splice(idx, 1);
  } else {
    list.push(tag);
  }
  state.reviewModal.selectedTags = list;
  render();
}

function handleReviewCommentChange(val) {
  state.reviewModal.comment = val;
}

async function handleConfirmReview() {
  const ticketId = state.reviewModal.ticketId;
  const t = state.ticketsHistory.find(x => x.ticketId === ticketId);
  const payload = {
    ticketId,
    rating: state.reviewModal.rating,
    comment: (state.reviewModal.comment || '').trim(),
    tags: [...(state.reviewModal.selectedTags || [])]
  };
  try {
    const data = await apiCall('review', payload);
    const reviewObj = data.review || {
      rating: payload.rating, comment: payload.comment, tags: payload.tags, reviewedAt: new Date().toISOString()
    };
    if (t) t.review = reviewObj;
    // Driver / bus rating is calculated by the database
    if (data.bus && data.bus.id && data.bus.rating != null) {
      const bus = BUS_FLEET.find(b => b.id === data.bus.id);
      if (bus) {
        bus.rating = data.bus.rating;
        bus.tripsCompleted = data.bus.tripsCompleted;
      }
    }
    if (state.issuedTicket && state.issuedTicket.ticketId === ticketId) {
      state.issuedTicket.review = reviewObj;
    }
    state.reviewModal.open = false;
    if (typeof confetti === 'function') {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
    }
    playTone('success');
    render();
  } catch (err) {
    playTone('error');
    window.alert(tr(err.message || 'Could not save your review.'));
  }
}

function handleHistorySearch(val) {
  state.historySearch = val;
  render();
}

function handleHistoryFilter(st) {
  state.historyFilter = st;
  render();
}

function handleVerifyInput(val) {
  state.verifyInput = val;
  state.verifyHasSearched = false;
}

function runVerify(q) {
  return apiCall('verify', { ticketId: q })
    .then(data => {
      const local = state.ticketsHistory.find(t => t.ticketId.toUpperCase() === q);
      let found = data.ticket || null;
      if (found && local) { Object.assign(local, found); found = local; }
      return found;
    })
    .catch(() => state.ticketsHistory.find(t => t.ticketId.toUpperCase() === q) || null)
    .then(found => {
      state.verifyResult = found;
      state.verifyHasSearched = true;
      playTone(found ? 'success' : 'error');
      render();
    });
}

function handleVerifyForm(e) {
  if (e) e.preventDefault();
  const q = (state.verifyInput || '').trim().toUpperCase();
  if (!q) return false;
  runVerify(q);
  return false;
}

function handleQuickVerify(id) {
  state.verifyInput = id;
  runVerify(String(id).toUpperCase());
}

function handleOpenScannerSimulation() {
  state.scannerModal = true;
  render();
}

function handleCloseScannerModal() {
  state.scannerModal = false;
  render();
}

function handleSimulateScanTicket(id) {
  state.scannerModal = false;
  handleQuickVerify(id);
}

function handleOpenShareModal() {
  state.shareModal = true;
  render();
}

function handleCloseShareModal() {
  state.shareModal = false;
  render();
}

function handleCopyText(text, alertMsg) {
  navigator.clipboard.writeText(text).then(() => {
    alert(tr(alertMsg || 'Copied to clipboard!'));
  }).catch(() => {});
}

function handleCopyShareSummary() {
  const t = state.issuedTicket;
  if (!t) return;
  const summary = `🚌 SMART BUS TRAVEL PASS\n` +
    `Ref ID: ${t.ticketId}\n` +
    `Passenger: ${t.passenger.fullName}\n` +
    `Route: ${t.from} -> ${t.to}\n` +
    `Date: ${t.travelDate} at ${t.departureTime}\n` +
    `Seats: #${t.seats.join(', #')}\n` +
    `Bus: ${t.busNumber} (${t.plateNumber})\n` +
    `Total Paid: ${money(t.totalPrice)} ETB\n` +
    `Status: ${t.status}`;
  navigator.clipboard.writeText(summary).then(() => {
    alert(tr('Journey summary copied to clipboard! You can paste it into Telegram or WhatsApp.'));
    state.shareModal = false;
    render();
  });
}

function handleNativeShare() {
  const t = state.issuedTicket;
  if (!t) return;
  if (navigator.share) {
    navigator.share({
      title: 'Smart Bus Boarding Pass',
      text: `Smart Bus Pass for ${t.passenger.fullName}: ${t.from} to ${t.to} on ${t.travelDate}. Seat(s): #${t.seats.join(', #')}`,
      url: window.location.href
    }).catch(() => {});
  } else {
    handleCopyShareSummary();
  }
}

function handleExportHistoryJSON() {
  const data = JSON.stringify(state.ticketsHistory, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SmartBus_Tickets_${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ==========================================================================
   CALENDAR (.ICS) EXPORT
   ========================================================================== */

function handleAddToCalendar(ticketId) {
  const ticket = state.issuedTicket && state.issuedTicket.ticketId === ticketId
    ? state.issuedTicket
    : state.ticketsHistory.find(t => t.ticketId === ticketId);
  if (!ticket) return;

  const dateParts = ticket.travelDate.split('-');
  if (dateParts.length !== 3) return;
  const y = dateParts[0];
  const m = dateParts[1];
  const d = dateParts[2];

  // Parse time
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(ticket.departureTime.trim());
  let h = 6;
  let min = 0;
  if (match) {
    h = parseInt(match[1], 10) % 12;
    if (/pm/i.test(match[3])) h += 12;
    min = parseInt(match[2], 10);
  }
  const dtStart = `${y}${m}${d}T${String(h).padStart(2, '0')}${String(min).padStart(2, '0')}00`;
  const endH = (h + Math.floor(ticket.durationHours)) % 24;
  const dtEnd = `${y}${m}${d}T${String(endH).padStart(2, '0')}${String(min).padStart(2, '0')}00`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smart Bus Ethiopia//Ticketing//EN',
    'BEGIN:VEVENT',
    `UID:ticket-${ticket.ticketId}@smartbus.et`,
    `DTSTAMP:${dtStart}Z`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:Smart Bus: ${ticket.from} to ${ticket.to}`,
    `DESCRIPTION:Smart Bus Trip for ${ticket.passenger.fullName}. Seat #${ticket.seats.join(', #')} on ${ticket.busNumber}.`,
    `LOCATION:${ticket.from} Intercity Bus Terminal`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SmartBus_${ticket.ticketId}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ==========================================================================
   QR & PDF HIGH RESOLUTION EXPORT
   ========================================================================== */

function buildQrData(ticket) {
  return [
    `SMART-BUS-TICKET: ${ticket.ticketId}`,
    `PASSENGER: ${ticket.passenger.fullName}`,
    `PHONE: ${ticket.passenger.phone}`,
    `ROUTE: ${ticket.from} -> ${ticket.to}`,
    `DATE: ${ticket.travelDate} ${ticket.departureTime}`,
    `BUS: ${ticket.busNumber}`,
    `SEATS: ${ticket.seats.join(',')}`,
    `CLASS: ${ticket.busClass}`,
    `FARE: ${ticket.totalPrice} ETB`,
    `STATUS: ${ticket.status || 'CONFIRMED'}`
  ].join('\n');
}

function generateQR(ticket) {
  const canvas = document.getElementById('ticket-qr-canvas');
  if (!canvas || !window.QRCode) return;
  QRCode.toCanvas(canvas, buildQrData(ticket), {
    width: 140,
    margin: 1,
    color: { dark: '#064e3b', light: '#ffffff' }
  }, err => {
    if (err) console.error('QR error:', err);
  });
}

function generateQrDataUrl(ticket) {
  return new Promise(resolve => {
    if (!window.QRCode) { resolve(null); return; }
    const tempCanvas = document.createElement('canvas');
    QRCode.toCanvas(tempCanvas, buildQrData(ticket), {
      width: 260,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' }
    }, err => {
      if (err) { resolve(null); return; }
      resolve(tempCanvas.toDataURL('image/png'));
    });
  });
}

async function handleDownloadPDF(ticketId) {
  const ticket = state.issuedTicket && state.issuedTicket.ticketId === ticketId
    ? state.issuedTicket
    : state.ticketsHistory.find(t => t.ticketId === ticketId);
  if (!ticket || !window.jspdf) return;

  const qrImage = await generateQrDataUrl(ticket);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: [380, 720] });

  // Top Header Fill
  doc.setFillColor(6, 78, 59); // Brand dark green
  doc.rect(0, 0, 380, 100, 'F');

  // Gold accent bar
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 96, 380, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('SMART BUS EXPRESS', 190, 46, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(245, 158, 11);
  doc.text('OFFICIAL DIGITAL BOARDING PASS', 190, 68, { align: 'center' });

  doc.setFontSize(9);
  doc.setTextColor(209, 250, 229);
  doc.text(`TICKET ID: ${ticket.ticketId}`, 190, 84, { align: 'center' });

  // Body Content
  let y = 130;
  const left = 36;
  const addField = (label, val, highlight = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), left, y);

    doc.setFont('helvetica', highlight ? 'bold' : 'normal');
    doc.setFontSize(11);
    doc.setTextColor(highlight ? 6 : 15, highlight ? 78 : 23, highlight ? 59 : 42);
    doc.text(String(val), left + 120, y);
    y += 22;
  };

  addField('Passenger', ticket.passenger.fullName, true);
  addField('Contact Phone', ticket.passenger.phone);
  addField('Route', `${ticket.from} -> ${ticket.to}`, true);
  addField('Distance', `${money(ticket.distanceKm)} km`);
  addField('Travel Date', `${ticket.travelDate} (${ticket.departureTime})`);
  addField('Estimated Arrival', ticket.arrivalTime);
  addField('Coach Class', ticket.busClass);
  addField('Bus Fleet Unit', ticket.busNumber);
  addField('Plate Number', ticket.plateNumber);
  addField('Assigned Driver', ticket.driverName);
  addField('Reserved Seats', `#${ticket.seats.join(', #')}`, true);
  addField('Total Paid', `${money(ticket.totalPrice)} ETB`, true);
  addField('Payment Method', ticket.paymentMethod || 'Telebirr');
  addField('Status', ticket.status || 'CONFIRMED');

  // Embed QR Code
  if (qrImage) {
    try {
      doc.addImage(qrImage, 'PNG', 125, y + 10, 130, 130);
      y += 150;
    } catch (e) {}
  }

  // Footer Note
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(148, 163, 184);
  doc.text('Scan QR code at the bus terminal gate for instant boarding.', 190, y + 16, { align: 'center' });
  doc.text('Thank you for travelling with Smart Bus Express Ethiopia!', 190, y + 28, { align: 'center' });

  doc.save(`SmartBus_Pass_${ticket.ticketId}.pdf`);
}

async function handleDownloadInvoice(ticketId) {
  const ticket = state.issuedTicket && state.issuedTicket.ticketId === ticketId
    ? state.issuedTicket
    : state.ticketsHistory.find(t => t.ticketId === ticketId);
  if (!ticket || !window.jspdf) return;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' }); // A4: 595.28 x 841.89 pt
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Financial Calculations (Ethiopian 15% Standard VAT Rate)
  const grossTotal = Number(ticket.totalPrice);
  const netTotal = Number((grossTotal / 1.15).toFixed(2));
  const vatAmount = Number((grossTotal - netTotal).toFixed(2));
  const seatCount = Math.max(ticket.seats ? ticket.seats.length : 1, 1);
  const unitNetFare = Number((netTotal / seatCount).toFixed(2));
  const invoiceNumber = `ET-INV-2026-${ticket.ticketId.replace(/[^0-9A-Za-z]/g, '')}`;

  // Generate Fiscal Data String for Ministry of Revenues Verification
  const fiscalQrString = [
    'FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA',
    'MINISTRY OF REVENUES - FISCAL RECEIPT',
    'ISSUER: SMART BUS TRANSPORT SHARE COMPANY',
    'TIN: 0049281920',
    'VAT REG: 11948290-001',
    `INVOICE NO: ${invoiceNumber}`,
    `DATE: ${new Date(ticket.issuedAt).toISOString()}`,
    `CUSTOMER: ${ticket.passenger.fullName}`,
    `TAXABLE AMOUNT: ${netTotal.toFixed(2)} ETB`,
    `VAT (15%): ${vatAmount.toFixed(2)} ETB`,
    `TOTAL PAYABLE: ${grossTotal.toFixed(2)} ETB`,
    `PAYMENT METHOD: ${ticket.paymentMethod || 'Telebirr'}`,
    `SECURITY HASH: MOR-FISC-${ticket.ticketId}-SEC2026`
  ].join('\n');

  let qrImage = null;
  if (window.QRCode) {
    try {
      const tempCanvas = document.createElement('canvas');
      await new Promise(res => {
        QRCode.toCanvas(tempCanvas, fiscalQrString, {
          width: 300,
          margin: 1,
          color: { dark: '#0f172a', light: '#ffffff' }
        }, () => res());
      });
      qrImage = tempCanvas.toDataURL('image/png');
    } catch (e) {}
  }

  // 1. Top Decorative Ribbon
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(245, 158, 11); // Gold stripe
  doc.rect(0, 24, pageWidth, 4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(245, 158, 11);
  doc.text('FEDERAL DEMOCRATIC REPUBLIC OF ETHIOPIA', 40, 16);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text('MINISTRY OF REVENUES • ELECTRONIC FISCAL CASH SALES RECEIPT', pageWidth - 40, 16, { align: 'right' });

  // 2. Corporate Issuer Information & Logo
  let y = 56;
  doc.setFillColor(6, 78, 59); // Brand dark green icon box
  doc.roundedRect(40, y, 42, 42, 8, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text('SB', 61, y + 29, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('SMART BUS TRANSPORT SHARE COMPANY', 94, y + 16);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Public Intercity Transit Operator License #ET-TRANSIT-2024-998', 94, y + 28);
  doc.text('Africa Avenue, Bole Subcity, Woreda 03, P.O. Box 2841, Addis Ababa, Ethiopia', 94, y + 39);

  // TIN and VAT Registration Badges (Right side)
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(pageWidth - 210, y, 170, 46, 6, 6, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(pageWidth - 210, y, 170, 46, 6, 6, 'D');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('TAXPAYER IDENTIFICATION NUMBER (TIN):', pageWidth - 202, y + 14);
  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.text('0049281920', pageWidth - 202, y + 26);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('VAT Reg: 11948290-001  •  Branch: AA-HQ', pageWidth - 202, y + 38);

  // 3. Document Title Bar
  y += 60;
  doc.setFillColor(248, 250, 252);
  doc.rect(40, y, pageWidth - 80, 32, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(40, y, pageWidth - 80, 32, 'D');

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(6, 78, 59);
  doc.text('OFFICIAL TAX INVOICE / CASH SALES RECEIPT', 52, y + 21);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(180, 83, 9);
  doc.text('ORIGINAL (CUSTOMER COPY)', pageWidth - 52, y + 21, { align: 'right' });

  // 4. Two-Column Metadata Box: Invoice Info & Customer Details
  y += 44;
  const colW = (pageWidth - 80 - 16) / 2;

  // Left Column: Invoice Details
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(40, y, colW, 94, 6, 6, 'D');

  doc.setFillColor(241, 245, 249);
  doc.rect(40, y, colW, 20, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('INVOICE & FISCAL PARAMETERS', 50, y + 14);

  const metaLeft = [
    ['Invoice / Cash Ref:', invoiceNumber],
    ['Fiscal Device ID:', 'FSC-ETH-772910-AA'],
    ['Issue Date & Time:', new Date(ticket.issuedAt).toLocaleString()],
    ['Payment Channel:', `${ticket.paymentMethod || 'Telebirr'} (${ticket.paymentAccount || '990088'})`]
  ];
  let ly = y + 32;
  metaLeft.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, 50, ly);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, 150, ly);
    ly += 15;
  });

  // Right Column: Customer & Itinerary Details
  const rx = 40 + colW + 16;
  doc.roundedRect(rx, y, colW, 94, 6, 6, 'D');

  doc.setFillColor(241, 245, 249);
  doc.rect(rx, y, colW, 20, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('PASSENGER (BILL TO) PARTICULARS', rx + 10, y + 14);

  const metaRight = [
    ['Passenger Full Name:', ticket.passenger.fullName],
    ['Contact Phone:', ticket.passenger.phone],
    ['Journey Route:', `${ticket.from} ➔ ${ticket.to}`],
    ['Travel Date & Seat:', `${ticket.travelDate} (${ticket.departureTime}) • Seats #${ticket.seats.join(', #')}`]
  ];
  let ry = y + 32;
  metaRight.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, rx + 10, ry);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(doc.splitTextToSize(val, colW - 120)[0] || val, rx + 115, ry);
    ry += 15;
  });

  // 5. Line Items Table
  y += 110;
  const tableX = 40;
  const tableW = pageWidth - 80;

  // Header Row
  doc.setFillColor(15, 23, 42);
  doc.rect(tableX, y, tableW, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);

  doc.text('ITEM #', tableX + 10, y + 16);
  doc.text('DESCRIPTION OF TRANSIT SERVICE', tableX + 55, y + 16);
  doc.text('SEATS', tableX + 315, y + 16, { align: 'center' });
  doc.text('UNIT FARE (EXCL. VAT)', tableX + 395, y + 16, { align: 'right' });
  doc.text('NET AMOUNT (ETB)', tableX + tableW - 10, y + 16, { align: 'right' });

  // Table Body Row 1
  y += 24;
  doc.setFillColor(255, 255, 255);
  doc.rect(tableX, y, tableW, 36, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(tableX, y + 36, tableX + tableW, y + 36);
  doc.line(tableX, y, tableX, y + 36);
  doc.line(tableX + tableW, y, tableX + tableW, y + 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('01', tableX + 10, y + 16);

  doc.setFont('helvetica', 'bold');
  doc.text(`Intercity Passenger Transit Service (${ticket.busClass} Tier)`, tableX + 55, y + 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Fleet Unit: ${ticket.busNumber} • Plate: ${ticket.plateNumber} • Distance: ${ticket.distanceKm} km`, tableX + 55, y + 27);

  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(String(seatCount), tableX + 315, y + 20, { align: 'center' });
  doc.text(`${unitNetFare.toFixed(2)}`, tableX + 395, y + 20, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text(`${netTotal.toFixed(2)}`, tableX + tableW - 10, y + 20, { align: 'right' });

  // 6. Tax Summary & Totals Calculation Box
  y += 48;
  const totalsW = 230;
  const totalsX = tableX + tableW - totalsW;

  const summaryRows = [
    ['Taxable Net Amount (Excl. VAT):', `${netTotal.toFixed(2)} ETB`],
    ['Value Added Tax (VAT 15.00%):', `${vatAmount.toFixed(2)} ETB`],
    ['Withholding Tax (0.00%):', '0.00 ETB']
  ];

  summaryRows.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, totalsX, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, tableX + tableW - 10, y, { align: 'right' });
    y += 18;
  });

  // Grand Total Highlight Ribbon
  doc.setFillColor(6, 78, 59);
  doc.roundedRect(totalsX - 10, y, totalsW + 10, 32, 6, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(245, 158, 11);
  doc.text('TOTAL GROSS FARE PAID:', totalsX, y + 20);
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(`${grossTotal.toFixed(2)} ETB`, tableX + tableW - 10, y + 21, { align: 'right' });

  // 7. Fiscal QR Code & Ministry Authentication
  const qrBoxY = y - 54;
  if (qrImage) {
    try {
      doc.addImage(qrImage, 'PNG', tableX + 10, qrBoxY, 86, 86);
    } catch (e) {}
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('MINISTRY OF REVENUES DIGITAL FISCAL VERIFICATION', tableX + 108, qrBoxY + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Scan QR code with the official Ethiopian MOR Taxpayer App', tableX + 108, qrBoxY + 28);
  doc.text('to verify validity of this electronic fiscal cash sales invoice.', tableX + 108, qrBoxY + 38);
  doc.text('Authorized Fiscal Machine: FSC-ETH-772910-AA  •  Operator: SYSTEM-DISPATCH', tableX + 108, qrBoxY + 50);
  doc.text(`Official Receipt Verification Code: ${ticket.ticketId}-VAT15-AUTH`, tableX + 108, qrBoxY + 62);

  // 8. Signatures & Official Stamp Line
  y += 55;
  doc.setDrawColor(203, 213, 225);
  doc.setLineDash([3, 3], 0);
  doc.line(tableX, y, tableX + tableW, y);
  doc.setLineDash([], 0);

  y += 24;
  const sigColW = tableW / 3;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('PREPARED BY (DIGITAL DISPATCH):', tableX, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Automated Cloud Cashier v2.6', tableX, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('PASSENGER ACKNOWLEDGEMENT:', tableX + sigColW, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(ticket.passenger.fullName, tableX + sigColW, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('CHIEF FINANCIAL OFFICER:', tableX + sigColW * 2, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(6, 78, 59);
  doc.text('Authorized Finance Signatory [SEALED]', tableX + sigColW * 2, y + 14);

  // 9. Legal Disclaimers Footer
  y = pageHeight - 48;
  doc.setFillColor(248, 250, 252);
  doc.rect(0, y, pageWidth, 48, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(0, y, pageWidth, y);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text('This computer-generated tax invoice is officially valid without a physical rubber stamp pursuant to Ethiopian Value Added Tax Proclamation No. 285/2002.', pageWidth / 2, y + 18, { align: 'center' });
  doc.text('Smart Bus Transport PLC • www.smartbus.et • Tel: +251 11 661 2233 • Customer Support: 8899 Toll Free', pageWidth / 2, y + 30, { align: 'center' });

  doc.save(`SmartBus_TaxInvoice_${ticket.ticketId}.pdf`);
  playTone('success');
}

function announceDeparture(idx, btn) {
  if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
    sbStopAnnouncement();
    return;
  }
  const dep = DEPARTURES_SCHEDULE[idx];
  if (!dep) return;
  if (btn) {
    sbResetAnnounceButtons();
    btn.classList.add('is-playing');
    btn.setAttribute('aria-pressed', 'true');
    btn.title = t('stopAnnouncement');
  }
  playTerminalAnnouncement({
    from: dep.from || 'Addis Ababa',
    to: dep.to || dep.destination,
    busNumber: dep.bus || 'Bus not assigned',
    departureTime: dep.time
  });
}

function announceCurrentCorridor() {
  const corridor = radarActiveCorridor();
  if (!corridor || !corridor.stops || !corridor.stops.length) return;
  playTerminalAnnouncement({
    from: corridor.stops[0].name,
    to: corridor.stops[corridor.stops.length - 1].name,
    busNumber: corridor.busCode,
    departureTime: corridor.departureTime
  });
}

function lockSessionUI(reason) {
  if (state.sessionLocked) return;
  state.sessionLocked = true;
  state.sessionLockReason = reason || 'expired';
  state.issuedTicket = null;
  state.paymentModal = { open: false, pendingTicket: null, pin: '', reference: '', error: null, busy: false };
  state.rescheduleModal = { open: false, ticketId: null, newDate: '' };
  state.cancelModal = { open: false, ticketId: null, refundAmount: 0 };
  state.reviewModal = { open: false, ticketId: null, rating: 5, comment: '', selectedTags: [] };
  state.scannerModal = false;
  state.shareModal = false;
  state.settingsOpen = false;
  render();
}

function handleKeepSessionAlive() {
  if (typeof window.sbSessionTouch === 'function') {
    window.sbSessionTouch();
  }
}

(function initIdleSessionWatcher() {
  const timeoutSec = Math.max(30, Number(SB_BOOT.sessionTimeout) || 150);
  const WARN_SEC = 30;
  let lastActivityAt = Date.now();
  let lastPingAt = Date.now();

  function hideWarning() {
    if (!state.sessionWarning) return;
    state.sessionWarning = false;
    const box = document.getElementById('sb-session-warning');
    if (box) box.remove();
  }

  function refreshCountdown(left) {
    state.sessionSecondsLeft = left;
    const el = document.getElementById('sb-session-countdown');
    if (el) {
      el.textContent = left + 's';
      el.className = 'font-mono ' + (left <= WARN_SEC ? 'text-red-500' : 'text-amber-600 dark:text-amber-400');
    }
    const warnSec = document.getElementById('sb-session-warn-seconds');
    if (warnSec) warnSec.textContent = String(left);
  }

  function onUserActivity() {
    if (state.sessionLocked) return;
    if (state.sessionWarning) hideWarning();
    const now = Date.now();
    lastActivityAt = now;
    if (now - lastPingAt > 10000) {
      lastPingAt = now;
      apiCall('ping', {}).catch(() => {});
    }
  }

  window.sbSessionTouch = function () {
    if (state.sessionLocked) return;
    lastActivityAt = Date.now();
    lastPingAt = Date.now();
    apiCall('ping', {}).catch(() => {});
    hideWarning();
    refreshCountdown(timeoutSec);
  };

  ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach(ev => {
    document.addEventListener(ev, onUserActivity, { passive: true });
  });

  setInterval(() => {
    if (state.sessionLocked) return;
    const elapsedSec = Math.floor((Date.now() - lastActivityAt) / 1000);
    const left = Math.max(0, timeoutSec - elapsedSec);
    if (left <= WARN_SEC && left > 0) {
      if (!state.sessionWarning) {
        state.sessionSecondsLeft = left;
        state.sessionWarning = true;
        render();
      }
    } else if (left > WARN_SEC && state.sessionWarning) {
      hideWarning();
    }
    refreshCountdown(left);
    if (elapsedSec >= timeoutSec) {
      fetch(`${SB_API_URL}?action=logout_session`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': SB_BOOT.csrf },
        body: '{}'
      }).catch(() => {});
      lockSessionUI('expired');
    }
  }, 1000);
})();

/* ==========================================================================
   INITIALIZATION
   ========================================================================== */

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  let changed = false;
  if (state.paymentModal && state.paymentModal.open && !state.paymentModal.busy) {
    state.paymentModal.open = false;
    state.paymentModal.pendingTicket = null;
    state.paymentModal.reference = '';
    state.paymentModal.error = null;
    changed = true;
  }
  if (state.rescheduleModal && state.rescheduleModal.open) { state.rescheduleModal.open = false; changed = true; }
  if (state.cancelModal && state.cancelModal.open) { state.cancelModal.open = false; changed = true; }
  if (state.shareModal) { state.shareModal = false; changed = true; }
  if (state.reviewModal && state.reviewModal.open) { state.reviewModal.open = false; changed = true; }
  if (state.scannerModal) { state.scannerModal = false; changed = true; }
  if (changed) render();
});

render();
refreshTrips(true);
refreshTakenSeats(true);
