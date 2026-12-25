/* ==========================================================================
   AMHARIC UI PHRASE LAYER
   Translates the remaining English text (including server data) at render
   time when the site language is Amharic. Loaded before app.js.
   ========================================================================== */

window.SB_AM_UI = window.SB_AM_UI || {};

/* Cities, weather, route names, ticket statuses */
Object.assign(window.SB_AM_UI, {
  'Addis Ababa': 'አዲስ አበባ',
  'Bahir Dar': 'ባሕር ዳር',
  'Hawassa': 'ሐዋሳ',
  'Adama': 'አዳማ',
  'Dire Dawa': 'ድሬዳዋ',
  'Jimma': 'ጅማ',
  'Mekelle': 'መቀሌ',
  'Gondar': 'ጎንደር',
  'Arba Minch': 'አርባ ምንጭ',
  'Bishoftu': 'ቢሾፍቱ',
  'Dessie': 'ደሴ',
  'Harar': 'ሐረር',
  'Jigjiga': 'ጅጅጋ',
  'Shashemene': 'ሻሸመኔ',
  'Adama Express': 'አዳማ ኤክስፕረስ',
  'Gondar Heritage': 'ጎንደር ቅርስ',
  'Mekelle Northern': 'መቀሌ ሰሜናዊ',

  'Mild & Sunny': 'ደመራዊና ፀሐያማ',
  'Lakeside Breeze': 'የሐይቅ ንፋስ',
  'Pleasant & Warm': 'ምቹና ሞቃታማ',
  'Sunny & Clear': 'ፀሐያማና ንጹህ',
  'Warm & Dry': 'ሞቃታማና ደረቅ',
  'Lush & Gentle': 'ለምለምና የቀለለ',
  'Clear Sky': 'ንጹህ ሰማይ',
  'Comfortable': 'ምቹ',
  'Tropical Warmth': 'ሞቃታማ ሙቀት',
  'Lakeside Calm': 'የሐይቅ ዝምታ',
  'Cool Mountain Air': 'ቀዝቃዛ የተራራ አየር',
  'Historic Sunshine': 'ታሪካዊ ፀሐይ',
  'Warm Breeze': 'ሞቃታማ ንፋስ',
  'Pleasant': 'ምቹ',
  'Adult': 'አዋቂ',
  'Child': 'ልጅ',
  'Student': 'ተማሪ',
  'Senior': 'አረጋዊ',
  'Infant': 'ሕፃን',

  'CONFIRMED': 'ተረጋግጧል',
  'BOARDED': 'ተሳፍሯል',
  'CANCELLED': 'ተሰርዟል',
  'PENDING_PAYMENT': 'ክፍያ በመጠባበቅ ላይ',
  'EXPIRED': 'ጊዜው አልፏል',
  'Departed': 'ተነስቷል',
  'No bus assigned': 'አውቶቡስ አልተመደበም',
  'Bus not assigned': 'አውቶቡስ አልተመደበም',
  'Sold out': 'ተሟጧል',
  'Outbound': 'ወደ መድረሻ',
  'Return': 'መልስ',
  'Confirmed payments only': 'የተረጋገጡ ክፍያዎች ብቻ',
  'Payment Status:': 'የክፍያ ሁኔታ፦',
  'Unpaid — No Refund': 'ያልተከፈለ — ካሳ የለም',
  'Original Fare Paid:': 'የተከፈለ ዋና ዋጋ፦',
  'Booking Fare:': 'የቦታ ማስያዝ ዋጋ፦',
  'Station Fee (10%):': 'የጣቢያ ክፍያ (10%)፦',
  'PENDING': 'በመጠባበቅ ላይ',
  'PAID': 'ተከፍሏል',
  'REFUNDED': 'ተመላሽ ተደርጓል',
  'DEPARTED': 'ተነስቷል',
  'BOARDING': 'በመሳፈር ላይ',
  'GATE OPEN': 'በር ተከፍቷል',
  'ON TIME': 'በሰዓቱ',
  'SCHEDULED': 'በመርሐግብር ላይ',
  'DELAYED': 'ዘግይቷል',
  'ARRIVED': 'ደርሷል'
});

/* Bus classes, amenities, extras, payment methods, promo labels */
Object.assign(window.SB_AM_UI, {
  'Economy': 'ኢኮኖሚ',
  'Standard': 'መደበኛ',
  'Luxury': 'ቅንጦት',
  'Fastest': 'ፈጣን',
  'VIP Premium': 'ቪአይፒ ፕሪሚየም',
  'Economy Express': 'ኢኮኖሚ ኤክስፕረስ',
  'Fastest Express Bullet': 'ፈጣን ኤክስፕረስ አውቶቡስ',
  'Luxury Panoramic Coach': 'የቅንጦት ፓኖራሚክ አውቶቡስ',
  'Standard Comfort': 'መደበኛ ምቹ አገልግሎት',
  'VIP Royal Presidential': 'ቪአይፒ ሮያል ፕሬዝዳንሻል',
  'Modern standard travel coach with cushioned seating, overhead storage, and 20kg luggage allowance.': 'ዘመናዊ መደበኛ የጉዞ አውቶቡስ፤ ምቹ መቀመጫዎች፣ በላይ የሻንጣ ማስቀመጫና 20 ኪሎ ግራም የሻንጣ አቅም ያለው።',
  'Reliable, affordable intercity travel': 'አስተማማኝና ተመጣጣኝ የከተማ መካከል ጉዞ',
  'Direct non-stop express routing with priority terminal dispatch, high-speed Starlink Wi-Fi, ergonomic recliners, and complimentary refreshments.': 'በቀጥታ የሚጓዝ ፈጣን አገልግሎት፤ ቅድሚያ የመነሻ ሰዓት፣ ፈጣን የሳተላይት ዋይፋይ፣ ምቹ መቀመጫዎችና ነጻ መጠጦች ያካትታል።',
  'Non-stop express highway coach — shortest transit time': 'ያልቆመ ቀጥታ ኤክስፕረስ አገልግሎት — አጭር የጉዞ ጊዜ',
  'Ultra-quiet coach with 5G Wi-Fi, personal infotainment touchscreens, complimentary mineral water & coffee, plus extra legroom.': 'ጸጥተኛ አውቶቡስ፤ ፈጣን ዋይፋይ፣ የግል መዝናኛ ስክሪኖች፣ ነጻ የማዕድን ውሃና ቡና፣ እንዲሁም ተጨማሪ የእግር ቦታ ያለው።',
  'Premium journey with high-speed Wi-Fi': 'በፈጣን ዋይፋይ የተሟላ የቅንጦት ጉዞ',
  'Equipped with dual-zone climate AC, individual USB charging points, onboard stereo music, and 30kg luggage.': 'ባለ ሁለት ዞን የአየር ማቀዝቀዣ፣ የግል USB መሙያ፣ በአውቶቡሱ ውስጥ ሙዚቃና 30 ኪሎ ግራም የሻንጣ አቅም ያለው።',
  'Enhanced comfort with climate control & USB': 'በአየር ማቀዝቀዣና USB የተሻሻለ ምቾት',
  'The pinnacle of luxury coach travel. Italian leather 160° lie-flat recliner, personal attendant, hot meal service, and priority lane.': 'የቅንጦት የጉዞ ከፍተኛ ደረጃ። የጣሊያን የቆዳ ሙሉ ተኝቶ የሚቀመጥ ወንበር፣ የግል አስተናጋጅ፣ ትኩስ ምግብና ቅድሚያ መስመር ያካትታል።',
  'First-class luxury with sleeper-style seats': 'የመጀመሪያ ደረጃ ቅንጦትና ሙሉ ተኝቶ የሚቀመጥ ወንበር',

  '20kg Free Luggage': '20 ኪሎ ግራም ነጻ ሻንጣ',
  'Filtered Ventilation': 'የጸደ አየር ማናፈሻ',
  'Speed-Governed Safety': 'በፍጥነት ቁጥጥር የተረጋገጠ ደህንነት',
  'Standard Reclining Seat': 'መደበኛ ዘንበል የሚል መቀመጫ',
  'Complimentary Refreshments': 'ነጻ መጠጦችና መክሶ',
  'High-Speed Safety Telemetry': 'ፈጣን የደህንነት ክትትል',
  'Non-Stop Express Highway Route': 'ያልቆመ ቀጥታ ኤክስፕረስ መስመር',
  'Priority Fast-Track Boarding': 'ቅድሚያ ፈጣን የመሳፈሪያ አገልግሎት',
  'Starlink 5G Onboard Wi-Fi': 'በአውቶቡሱ ውስጥ ስታርሊንክ 5G ዋይፋይ',
  'Complimentary Drinks & Snacks': 'ነጻ መጠጦችና መክሶ',
  'Extra 7-inch Legroom': 'ተጨማሪ 7 ኢንች የእግር ቦታ',
  'Individual Reading Light': 'የግል የማንበቢያ መብራት',
  'Starlink Onboard Wi-Fi': 'በአውቶቡሱ ውስጥ ስታርሊንክ ዋይፋይ',
  '30kg Luggage Allowance': '30 ኪሎ ግራም የሻንጣ አቅም',
  'Comfort Headrests': 'ምቹ የጭንቅላት መቀመጫ',
  'Dual Climate AC': 'ባለ ሁለት ዞን አየር ማቀዝቀዣ',
  'USB-A & C Ports': 'USB-A እና C መሙያ ቦታዎች',
  'Dedicated Attendant': 'የግል አስተናጋጅ',
  'Fresh Hot Meal & Beverage': 'ትኩስ ምግብና መጠጥ',
  'Noise-Cancelling Headsets': 'የድምጽ ተከላካይ የጆሮ ማዳመጫ',
  'Priority Boarding & VIP Lounge': 'ቅድሚያ መሳፈርና የቪአይፒ እረፍት ክፍል',

  'Comprehensive Trip Protection': 'አጠቃላይ የጉዞ መድን ሽፋን',
  '100% full cancellation refund, accident medical cover & lost luggage guarantee.': '100% ሙሉ የሰረዛ ክፍያ፣ የአደጋ ሕክምና ሽፋንና የጠፋ ሻንጣ ካሳ።',
  'Extra Baggage Allowance (+10kg)': 'ተጨማሪ የሻንጣ አቅም (+10 ኪሎ ግራም)',
  'Upgrade luggage capacity from 20kg to 30kg with priority tag.': 'የሻንጣ አቅምን ከ20 ኪሎ ግራም ወደ 30 ኪሎ ግራም ያሳድጉ፤ ቅድሚያ መለያ ጋር።',
  'Priority Boarding & Lounge Access': 'ቅድሚያ መሳፈርና የእረፍት ክፍል አገልግሎት',
  'Skip the bus terminal queues and enjoy pre-departure tea/coffee lounge.': 'የመነሻ ጣቢያ ሰልፍ ይቀንሱ፤ ከመነሻ በፊት ሻይና ቡና በእረፍት ክፍል ይጠቀሙ።',
  'Gourmet Snack & Beverage Box': 'ጥራት ያለው የመክሶና መጠጥ ሳጥን',
  'Fresh sandwich, roasted Ethiopian highland coffee or bottled fruit juice.': 'ትኩስ ሳንድዊች፣ የተቆላ የኢትዮጵያ ደጋ ቡና ወይም የፍራፍሬ ጭማቂ።',

  'Amole (BoA)': 'አሞሌ (ባንክ አበሲኒያ)',
  'Awash Birr Pro': 'አዋሽ ብር ፕሮ',
  'Visa / Mastercard': 'ቪዛ / ማስተርካርድ',
  'CBE Birr': 'ሲቢኢ ብር',
  'Telebirr': 'ቴሌብር',
  'Bank of Abyssinia': 'የአበሲኒያ ባንክ',
  'Awash International Bank': 'አዋሽ ኢንተርናሽናል ባንክ',
  'International & Local Debit/Credit Cards': 'አለምአቀፍና የአገር ውስጥ ዴቢት/ክሬዲት ካርዶች',
  'Commercial Bank of Ethiopia': 'የኢትዮጵያ ንግድ ባንክ',
  'Ethio Telecom Mobile Wallet': 'የኢትዮ ቴሌኮም ሞባይል ዋሌት',
  'Convenient debit or mobile payment through Amole digital.': 'በአሞሌ ዲጂታል ምቹ የዴቢት ወይም የሞባይል ክፍያ።',
  'Quick check-out using Awash Birr mobile banking wallet.': 'በአዋሽ ብር ሞባይል ባንኪንግ በፍጥነት ይክፈሉ።',
  'Encrypted 256-bit card transaction with instant confirmation.': 'በ256-ቢት የተመሰጠረ የካርድ ክፍያ ከፈጣን ማረጋገጫ ጋር።',
  'Pay via CBE Birr mobile app or internet banking account.': 'በሲቢኢ ብር ሞባይል መተግበሪያ ወይም በኢንተርኔት ባንኪንግ ይክፈሉ።',
  'Instant mobile payment via Telebirr app or *127# USSD.': 'በቴሌብር መተግበሪያ ወይም በ*127# USSD ፈጣን የሞባይል ክፍያ።',

  '20% Holiday Special': '20% የበዓል ልዩ ቅናሽ',
  '500 ETB Welcome Discount': '500 ብር የእንኳን ደህና መጡ ቅናሽ',
  '15% Off Total': '15% ከጠቅላላ ዋጋ ቅናሽ',
  '10% Student & Youth Discount': '10% የተማሪና የወጣት ቅናሽ'
});

/* Ticket, history, tracker, fleet, inspector and analytics labels */
Object.assign(window.SB_AM_UI, {
  'SMART BUS EXPRESS': 'ስማርት ባስ ኤክስፕረስ',
  'OFFICIAL PASS': 'ይፋዊ ፓስ',
  'Electronic Transit Boarding Document': 'ኤሌክትሮኒክ የመሳፈሪያ ሰነድ',
  'Ticket Reference ID': 'የቲኬት ማጣቀሻ ቁጥር',
  'Origin': 'መነሻ',
  'Destination': 'መድረሻ',
  'Passenger': 'ተሳፋሪ',
  'Travel Date': 'የጉዞ ቀን',
  'Seat Reservation': 'የመቀመጫ ማስያዣ',
  'Total Paid': 'ጠቅላላ የተከፈለ',
  'Assigned Fleet Coach': 'የተመደበ አውቶቡስ',
  'Plate:': 'ሰሌዳ፦',
  'Captain / Driver': 'አሽከርካሪ',
  'Onboard Service Pack': 'የጉዞ አገልግሎት ጥቅል',
  'Standard Refreshment': 'መደበኛ መክሶ',
  'Special Care': 'ልዩ እርዳታ',
  'Official Scan-At-Boarding QR Code': 'ይፋዊ የመሳፈሪያ QR ኮድ',
  'SECURITY HASH:': 'የደህንነት ኮድ፦',
  'SMART BUS DIGITAL TRANSIT AUTHORITY OF ETHIOPIA': 'የኢትዮጵያ ዲጂታል ትራንስፖርት ባለሥልጣን — ስማርት ባስ',
  'ISSUED:': 'የተሰጠበት፦',
  'SMART BUS BAGGAGE CLAIM': 'የስማርት ባስ ሻንጣ መለያ',
  '30 kg (Heavy Priority Allowance)': '30 ኪሎ ግራም (ቅድሚያ የሻንጣ አቅም)',
  '20 kg (Standard Free)': '20 ኪሎ ግራም (መደበኛ ነጻ)',
  'Claim Code': 'የመለያ ኮድ',
  'Assigned Seat': 'የተመደበ መቀመጫ',
  'Max Allowance': 'ከፍተኛ አቅም',
  'Corridor:': 'መስመር፦',
  'ATTACH SECURELY TO BAGGAGE BEFORE DEPARTURE': 'ከመነሳት በፊት በሻንጣው ላይ በጥንቃቄ ያያዙት',
  'Present these verified tags at arrival bay to claim your luggage': 'ሻንጣዎን ለመቀበል እነዚህን የተረጋገጡ መለያዎች በመድረሻ ቦታ ያሳዩ',
  'Print Tags': 'መለያዎችን አትም',
  'Tier:': 'ደረጃ፦',
  'View Full Digital Pass': 'ሙሉ ዲጂታል ፓስ ይመልከቱ',
  'Download High-Res PDF': 'ከፍተኛ ጥራት PDF ያውርዱ',
  'Download Official Tax Invoice (VAT)': 'ይፋዊ የታክስ ደረሰኝ (ቫት) ያውርዱ',
  'Rate Driver & Trip': 'አሽከርካሪውንና ጉዞውን ይገምግሙ',
  'Reschedule Travel Date': 'የጉዞ ቀን ይቀይሩ',
  'Cancel Ticket & Claim Refund': 'ቲኬት ይሰርዙና ካሳ ይጠይቁ',
  'Delete Ticket Record': 'የቲኬት መዝገብ ይሰርዙ',
  'Driver cockpit': 'የአሽከርካሪ ወንበር',
  'No seat selected yet. Tap a white seat on the map.': 'እስካሁን መቀመጫ አልተመረጠም። በካርታው ላይ ነጭ መቀመጫ ይጫኑ።',
  'Standard Snack & Highland Coffee': 'መደበኛ መክሶና የደጋ ቡና',
  'Vegan / Fasting Menu (የጾም ምግብ)': 'የጾም ምግብ',
  'Diabetic / Low-Sugar Refreshment': 'ለስኳር ታማሚዎች የተዘጋጀ መክሶ',
  'Kids Family Snack Box': 'የልጆች መክሶ ሳጥን',
  'No Special Assistance Required': 'ምንም ልዩ እርዳታ አያስፈልግም',
  'Wheelchair / Terminal Mobility Boarding Escort': 'የተሽከርካሪ ወንበር / በጣቢያ ውስጥ የመሳፈር እርዳታ',
  'Travelling with Infant (Under 2 Years)': 'ከሕፃን ጋር በመጓዝ (ከ2 ዓመት በታች)',
  'Prescription Medicine / Temperature Controlled Storage': 'የታዘዘ መድኃኒት / በሙቀት ቁጥጥር የሚቀመጥ ማስቀመጫ',

  'Highway Route GPS Map': 'የአውራ ጎዳና ጂፒኤስ ካርታ',
  'LIVE': 'ቀጥታ',
  'Departure': 'መነሻ',
  'Upcoming': 'የሚቀጥል',
  'Active Sector': 'ንቁ ክፍል',
  'Passed': 'አልፏል',
  'km/h (Governed)': 'ኪሜ/ሰ (በቁጥጥር)',
  'Dual Climate': 'ባለ ሁለት ዞን የአየር ማቀዝቀዣ',
  'Highland Highway': 'የደጋ አውራ ጎዳና',
  'Starlink Onboard': 'ስታርሊንክ በአውቶቡስ',
  'Highway Sector Telemetry': 'የአውራ ጎዳና ክፍል ክትትል',
  'Assigned Coach:': 'የተመደበ አውቶቡስ፦',
  'Test Telemetry:': 'ክትትል ይሞክሩ፦',
  'Scheduled Corridor Waypoints': 'የተያዙ የመስመር ማረፊያዎች',
  'Telemetry active · Live': 'የክትትል መረጃ ንቁ ነው · ቀጥታ',
  'Telemetry paused': 'ክትትል ለአግባቡ ተይዟል',
  'Service class': 'የአገልግሎት ደረጃ',
  'Driver': 'አሽከርካሪ',
  'Departure gate': 'የመነሻ በር',
  'Heading': 'አቅጣጫ',
  'Next stop': 'ቀጣይ ማቆሚያ',
  'Est. time left': 'የቀረ ጊዜ ግምት',
  'Passengers': 'ተሳፋሪዎች',
  'Departed': 'ተነስቷል',
  'Destination': 'መድረሻ',
  'Scheduled': 'በመርሐግብር ላይ',
  'Arrived': 'ደርሷል',
  'Waypoint': 'ማረፊያ',
  'Waypoint city': 'የማረፊያ ከተማ',
  'Stop #': 'ቁጥር',
  'Distance': 'ርቀት',
  'Elevation': 'ከፍታ',
  'Scheduled time': 'የተያዘ ሰዓት',
  'Pause': 'አቁም',
  'Play': 'አሂድ',
  'Scheduled arrival': 'የሚደርስበት ሰዓት',
  'Live Intercity GPS Bus Radar': 'የቀጥታ የኢንተርሲቲ ጂፒኤስ አውቶቡስ ራዳር',
  'Real-time satellite GPS tracking of express coaches across Ethiopian national highways': 'በኢትዮጵያ ብሔራዊ አውራ ጎዳናዎች ላይ ያሉ ፈጣን አውቶቡሶችን በቀጥታ በሳተላይት ጂፒኤስ መከታተል',
  'Telemetry active': 'ክትትል ንቁ ነው',
  'LOCKED': 'ተቆልፏል',
  'PA Terminal Gate Call': 'የበር ማስታወሻ ጥሪ',
  'Bus Horn': 'የአውቶቡስ ጥሪ',
  'Simulate': 'አንቅስ',
  'Cruising speed': 'የመጓዝ ፍጥነት',
  'Route progress': 'የመስመር ሂደት',
  'Remaining distance': 'የቀረ ርቀት',
  'Cabin AC temp': 'የካቢን አየር ማቀዝቀዣ ሙቀት',
  'Altitude elevation': 'የከፍታ መጠን',
  'Wi-Fi satellite': 'የዋይፋይ ሳተላይት',
  'En route': 'በመንገድ ላይ',
  'Terminal Station Departures Board (FIDS)': 'የጣቢያ መነሻ ሰዓት ሰሌዳ (FIDS)',
  'Live electronic timetable synced with gate dispatchers at Addis Ababa Central Hub': 'ከአዲስ አበባ ማዕከላዊ ጣቢያ የበር አስተባባሪዎች ጋር የተመሳሰለ የቀጥታ ኤሌክትሮኒክ የሰዓት ሰሌዳ',
  'Departure Time': 'የመነሻ ሰዓት',
  'Assigned Coach': 'የተመደበ አውቶቡስ',
  'Gate Bay': 'የበር ቁጥር',
  'Status': 'ሁኔታ',
  'Gate Call': 'የበር ጥሪ',
  'Announce Boarding Call': 'የመሳፈሪያ ጥሪ ያስታውቁ',
  'Intercity Distance & Fare Estimator': 'የከተማ ርቀትና የዋጋ መገመቻ',
  'Calculate road distances, transit hours, and fare comparisons across any two cities': 'በማንኛውም ሁለት ከተሞች መካከል የመንገድ ርቀት፣ የጉዞ ሰዓትና የዋጋ ንጽጽር ያስሉ',
  'Departure City A': 'የመነሻ ከተማ A',
  'Destination City B': 'የመድረሻ ከተማ B',
  'Road Distance': 'የመንገድ ርቀት',
  'Est. Drive Time': 'የጉዞ ጊዜ ግምት',
  'Recommended Rest Stops': 'የሚመከሩ የእረፍት ጣቢያዎች',
  '2 Rest Stops': '2 የእረፍት ጣቢያ',
  '1 Rest Stop': '1 የእረፍት ጣቢያ',
  'Direct Nonstop': 'ቀጥታ ያልቆመ',
  'Class Pricing for this Route': 'የዚህ መስመር የደረጃ ዋጋዎች',
  'Direct Fare': 'ቀጥታ ዋጋ',
  'Model:': 'ሞዴል፦',
  '• Plate:': '• ሰሌዳ፦',
  'Licensed Driver': 'ፈቃድ ያለው አሽከርካሪ',
  'Fare / Seat': 'ዋጋ / መቀመጫ',
  'Seat Spec': 'የመቀመጫ ዝርዝር',
  'Speed Governed': 'የፍጥነት ቁጥጥር',
  '80 km/h Safe': '80 ኪሜ/ሰ ደህንነቱ የተጠበቀ',
  'Wi-Fi 6': 'ዋይፋይ 6',
  'Dual AC': 'ባለ ሁለት ኤሲ',
  'USB-C': 'USB-C መሙያ',
  'Snacks': 'መክሶ',
  'Restroom': 'መጸዳጃ ቤት',
  'Quick Inspect Recent Passengers in Memory:': 'በማህደረ ትውስታ ውስጥ ያሉ የቅርብ ተሳፋሪዎችን በፍጥነት ይመርምሩ፦',
  'AUTHENTICATED TICKET CONFIRMED': 'ቲኬቱ ተረጋግጧል',
  'Verified by Smart Bus Digital Authority': 'በስማርት ባስ ዲጂታል ባለሥልጣን የተረጋገጠ',
  'Route Corridor': 'የጉዞ መስመር',
  'Reserved Seats': 'የተያዙ መቀመጫዎች',
  'UNREGISTERED OR FRAUDULENT TICKET REFERENCE': 'ያልተመዘገበ ወይም የማጭበርበሪያ ቲኬት ቁጥር',
  'Live revenue, bookings and fleet status': 'የቀጥታ ገቢ፣ ቦታ ማስያዝና የአውቶቡሶች ሁኔታ',
  'passes': 'ቲኬቶች',
  'riders': 'ተሳፋሪዎች',
  'Live Telemetry': 'የቀጥታ ክትትል',
  'Total issued tickets': 'ጠቅላላ የተሰጡ ቲኬቶች',
  '100% Operational Status': '100% በአገልግሎት ላይ',
  'No buses in service': 'በአገልግሎት ላይ ያሉ አውቶቡሶች የሉም',
  'Network Health': 'የኔትወርክ ሁኔታ',
  'All communication nodes across Addis Ababa, Bahir Dar, Hawassa and Dire Dawa are syncing with zero latency.': 'በአዲስ አበባ፣ ባሕር ዳር፣ ሐዋሳና ድሬዳዋ ያሉ ሁሉም የመገናኛ ነጥቦች ያለ መዘግየት እየተመሳሰሉ ናቸው።',
  'Security & Compliance': 'ደህንነትና ደንብ አክባሪነት',
  'Fully compliant with the Federal Transport Authority digital manifest guidelines for intercity express coach lines.': 'የፌዴራል ትራንስፖርት ባለሥልጣን የዲጂታል የተሳፋሪ ዝርዝር መመሪያዎችን ሙሉ በሙሉ የሚያከብር።'
});

/* Modals, review form, alerts and validation messages */
Object.assign(window.SB_AM_UI, {
  'Scanner Camera Viewfinder': 'የስካነር ካሜራ እይታ',
  'Align QR code in frame': 'የQR ኮዱን በፍሬም ውስጥ ያስቀምጡ',
  'Click a passenger from your memory list below to simulate an instantaneous camera optical scan:': 'ፈጣን የካሜራ ስካን ለመሞከር ከታች ካሉት ተሳፋሪዎች አንዱን ይጫኑ፦',
  'Close Scanner': 'ስካነር ዝጋ',
  'Payment recorded as pending confirmation': 'ክፍያው በማረጋገጫ መጠባበቅ ላይ ተመዝግቧል',
  'Merchant Code:': 'የነጋዴ ኮድ፦',
  'Passenger Phone:': 'የተሳፋሪ ስልክ፦',
  'Total Deduction:': 'ጠቅላላ የሚቀነስ፦',
  'Submit the booking now. Staff confirm the payment before travel.': 'ቦታ ማስያዙን አሁን ያስገቡ። ሰራተኞቻችን ከመነሳት በፊት ክፍያውን ያረጋግጣሉ።',
  'Submit Booking (Payment Pending)': 'ቦታ ማስያዝ አስገባ (ክፍያ በመጠባበቅ)',
  'Cancel Transaction': 'ክፍያውን ሰርዝ',
  'Ticket ID:': 'የቲኬት ቁጥር፦',
  'Route:': 'መስመር፦',
  'Current Date:': 'የአሁኑ ቀን፦',
  'Select New Travel Date (Free of Charge)': 'አዲስ የጉዞ ቀን ይምረጡ (ነጻ)',
  'Confirm New Date': 'አዲሱን ቀን አረጋግጥ',
  'Cancel': 'ሰርዝ',
  'Cancel Ticket & Refund': 'ቲኬት ሰርዝና ካሳ ክፈል',
  'Original Fare Paid:': 'የመጀመሪያ የተከፈለ ዋጋ፦',
  'Standard Station Fee (10%):': 'መደበኛ የጣቢያ ክፍያ (10%)፦',
  'Net Refund to Mobile Wallet:': 'ወደ ሞባይል ዋሌት የሚመለስ ጠቅላላ፦',
  'Confirm Cancellation': 'ሰረዛውን አረጋግጥ',
  'Keep Ticket': 'ቲኬቱን አቆይ',
  'Share Boarding Pass': 'የመሳፈሪያ ፓስ አጋራ',
  'Send itinerary details directly to the passenger or family members:': 'የጉዞ ዝርዝሩን በቀጥታ ለተሳፋሪው ወይም ለቤተሰቡ ይላኩ፦',
  'Copy Full Journey Summary': 'ሙሉ የጉዞ ማጠቃለያ ቅዳ',
  'Share via Mobile Apps (WhatsApp/Telegram)': 'በሞባይል መተግበሪያዎች አጋራ (WhatsApp/Telegram)',
  'Rate Your Journey & Captain': 'ጉዞዎንና አሽከርካሪውን ይገምግሙ',
  'How would you rate your overall travel experience?': 'የጉዞዎን አጠቃላይ ተሞክሮ እንዴት ይገምግሙታል?',
  'Highlights & Passenger Feedback': 'ዋና ጉዳዮችና የተሳፋሪ አስተያየት',
  'Additional Comments for Driver & Management (Optional)': 'ለአሽከርካሪውና ለአስተዳደሩ ተጨማሪ አስተያየት (አማራጭ)',
  'Tell us what you enjoyed or what could be improved...': 'የወደዱትን ወይም ሊሻሻል የሚችለውን ይንገሩን...',
  'Submit Verified Review': 'የተረጋገጠ አስተያየት አስገባ',
  'Smooth & Safe Driving': 'ለስላሳና ደህንነቱ የተጠበቀ አሽከርካሪ',
  'Punctual Departure': 'በሰዓቱ መነሳት',
  'Spotless Clean Interior': 'ንጹህ የውስጥ ክፍል',
  'Polite & Helpful Crew': 'ትህትና ያለውና አጋዥ ሰራተኞች',
  'Working Starlink Wi-Fi': 'የሚሰራ ስታርሊንክ ዋይፋይ',
  'Cool Air Conditioning': 'ቀዝቃዛ አየር ማቀዝቀዣ',
  'Pleasant Rest Stop': 'ምቹ የእረፍት ጣቢያ',
  'Comfortable Seating': 'ምቹ መቀመጫ',
  'Outstanding - Exceeded Expectations': 'እጅግ በጣም ጥሩ — ከጥበቃ በላይ',
  'Very Good - Pleasant & Smooth Trip': 'በጣም ጥሩ — ምቹና ለስላሳ ጉዞ',
  'Average - Standard Service': 'መካከለኛ — መደበኛ አገልግሎት',
  'Needs Improvement - Minor Issues': 'ማሻሻል ይፈልጋል — ጥቂት ጉድለቶች',
  'Poor - Unsatisfactory Experience': 'ዝቅተኛ — አይረካም የነበረ ተሞክሮ',
  'Copied to clipboard!': 'ወደ ቅንጥብ ሰሌዳ ተቀድቷል!',
  'Account number copied!': 'የሂሳብ ቁጥሩ ተቀድቷል!',
  'Journey summary copied to clipboard! You can paste it into Telegram or WhatsApp.': 'የጉዞ ማጠቃለያው ተቀድቷል። በቴሌግራም ወይም በዋትስአፕ ላይ ማጣበቅ ይችላሉ።',
  'Delete this ticket record from your history?': 'ይህን የቲኬት መዝገብ ከታሪክዎ ይሰርዙ?',
  'Are you sure you want to delete all booked tickets from this browser?': 'በዚህ አሳሽ የተገዙትን ቲኬቶች በሙሉ መሰረዝ ይፈልጋሉ?',
  'Could not reschedule this ticket.': 'ይህን ቲኬት መቀየር አልተቻለም።',
  'Could not cancel this ticket.': 'ይህን ቲኬት መሰረዝ አልተቻለም።',
  'Could not delete this ticket.': 'ይህን ቲኬት መሰረዝ አልተቻለም።',
  'Could not delete the tickets.': 'ቲኬቶቹን መሰረዝ አልተቻለም።',
  'Could not save your review.': 'አስተያየትዎን ማስቀመጥ አልተቻለም።',
  'Could not update the boarding status.': 'የመሳፈር ሁኔታውን ማሻሻል አልተቻለም።',
  'Payment could not be completed. Please try again.': 'ክፍያውን ማጠናቀቅ አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
  'Cannot reach the server. Please check that Apache and MySQL are running in XAMPP.': 'ወደ አገልጋዩ መድረስ አልተቻለም። እባክዎ Apache እና MySQL በXAMPP ውስጥ መስራታቸውን ያረጋግጡ።',
  'Session closed.': 'ክፍለ ጊዜው ተዘግቷል።'
});

/* Validation, API and tracker place names */
Object.assign(window.SB_AM_UI, {
  'Please enter passenger full name.': 'እባክዎ የተሳፋሪውን ሙሉ ስም ያስገቡ።',
  'Full name may only contain letters, spaces, apostrophes, hyphens and dots (2 to 120 characters).': 'ሙሉ ስም ፊደላት፣ ክፍተት፣ አፖስትሮፊ፣ ሰረዝና ነጥብ ብቻ ሊኖረው ይችላል (2 እስከ 120 ቁምፊ)።',
  'Please enter a valid passenger phone number for travel SMS.': 'እባክዎ ለጉዞ መረጃ ስልክ ትክክለኛ የተሳፋሪ ስልክ ቁጥር ያስገቡ።',
  'Phone number must have 7 to 15 digits, for example 0911 22 33 44.': 'የስልክ ቁጥር 7 እስከ 15 አኃዞች ሊኖሩት ይገባል፤ ምሳሌ፦ 0911 22 33 44።',
  'Please enter a valid email address, for example name@example.com.': 'እባክዎ ትክክለኛ ኢሜይል ያስገቡ፤ ምሳሌ፦ name@example.com።',
  'Emergency contact must be a valid phone number with 7 to 15 digits.': 'የአደጋ ጊዜ ተገናኝ ስልክ 7 እስከ 15 አኃዞች ያሉት ትክክለኛ ቁጥር መሆን አለበት።',
  'Number of travellers must be a whole number from 1 to 12.': 'የተሳፋሪዎች ብዛት ከ1 እስከ 12 ያለ ሙሉ ቁጥር መሆን አለበት።',
  'Departure city and destination city must be different.': 'የመነሻ ከተማና የመድረሻ ከተማ የተለያዩ መሆን አለባቸው።',
  'Please choose an available bus tier in Step 2.': 'እባክዎ በደረጃ 2 የሚገኝ የአውቶቡስ ደረጃ ይምረጡ።',
  'Please select at least one coach seat from the seating chart (Step 3).': 'እባክዎ ቢያንስ አንድ መቀመጫ ከመቀመጫ ሰንጠረዡ ይምረጡ (ደረጃ 3)።',
  'Please select an authorized payment method.': 'እባክዎ የተፈቀደ የክፍያ ዘዴ ይምረጡ።',
  'Invalid promo code. Please check spelling.': 'የቅናሽ ኮዱ ትክክል አይደለም። እባክዎ ፊደላቱን ያረጋግጡ።',
  'Promo code may only contain letters and numbers (2 to 30 characters).': 'የቅናሽ ኮድ ፊደላትና አኃዞች ብቻ ሊኖሩት ይችላል (2 እስከ 30 ቁምፊ)።',
  'Promo code may only contain letters and numbers.': 'የቅናሽ ኮድ ፊደላትና አኃዞች ብቻ ሊኖሩት ይችላል።',
  'Only letters, spaces, apostrophes, hyphens and dots are allowed.': 'ፊደላት፣ ክፍተት፣ አፖስትሮፊ፣ ሰረዝና ነጥብ ብቻ ይፈቀዳሉ።',
  'Only letters, spaces, apostrophes, hyphens, commas and dots are allowed.': 'ፊደላት፣ ክፍተት፣ አፖስትሮፊ፣ ሰረዝ፣ ኮማና ነጥብ ብቻ ይፈቀዳሉ።',
  'Enter at least 2 letters.': 'ቢያንስ 2 ፊደላት ያስገቡ።',
  'Use digits only. Spaces, +, - and brackets are allowed.': 'አኃዞችን ብቻ ይጠቀሙ። ክፍተት፣ +፣ - እና ቅንፍ ይፈቀዳሉ።',
  'Enter 7 to 15 digits, e.g. 0911 22 33 44.': '7 እስከ 15 አኃዞች ያስገቡ፤ ምሳሌ፦ 0911 22 33 44።',
  'Email cannot contain spaces.': 'ኢሜይል ክፍተት ሊኖረው አይችልም።',
  'Enter a valid email, e.g. name@example.com.': 'ትክክለኛ ኢሜይል ያስገቡ፤ ምሳሌ፦ name@example.com።',
  'Ticket not found.': 'ቲኬቱ አልተገኘም።',
  'Invalid date.': 'ትክክል ያልሆነ ቀን።',
  'Invalid ticket data.': 'ትክክል ያልሆነ የቲኬት መረጃ።',
  'Please choose a valid gender option.': 'እባክዎ ትክክለኛ የጾታ ምርጫ ይምረጡ።',
  'Meal preference has invalid characters.': 'የምግብ ምርጫው ትክክል ያልሆኑ ቁምፊዎችን ይዟል።',
  'Assistance option has invalid characters.': 'የእርዳታ ምርጫው ትክክል ያልሆኑ ቁምፊዎችን ይዟል።',
  'Selected bus is not available.': 'የተመረጠው አውቶቡስ አይገኝም።',
  'Please choose valid departure and destination cities.': 'እባክዎ ትክክለኛ የመነሻና የመድረሻ ከተማ ይምረጡ።',
  'Please choose a valid travel date.': 'እባክዎ ትክክለኛ የጉዞ ቀን ይምረጡ።',
  'Travel date cannot be in the past.': 'የጉዞ ቀን ካለፈው ቀን መሆን አይችልም።',
  'This departure has already left today. Please choose another bus or date.': 'ይህ የጉዞ ሰዓት ዛሬ ተነስቷል። እባክዎ ሌላ አውቶቡስ ወይም ቀን ይምረጡ።',
  'This departure has already left today. Please choose another date.': 'ይህ የጉዞ ሰዓት ዛሬ ተነስቷል። እባክዎ ሌላ ቀን ይምረጡ።',
  'Return date must be on or after the travel date.': 'የመመለሻ ቀን ከጉዞ ቀን በኋላ ወይም በዚያው ቀን መሆን አለበት።',
  'Invalid seat number.': 'ትክክል ያልሆነ የመቀመጫ ቁጥር።',
  'Payment account may only contain letters, numbers, spaces, dots and dashes.': 'የክፍያ ሂሳብ ፊደላት፣ አኃዞች፣ ክፍተት፣ ነጥብና ሰረዝ ብቻ ሊኖሩት ይችላል።',
  'Payment reference may only contain letters, numbers, spaces, dots and dashes.': 'የክፍያ ማጣቀሻ ፊደላት፣ አኃዞች፣ ክፍተት፣ ነጥብና ሰረዝ ብቻ ሊኖሩት ይችላል።',
  'This departure has already left today.': 'ይህ የጉዞ ሰዓት ዛሬ ተነስቷል።',
  'A cancelled ticket cannot be rescheduled.': 'የተሰረዘ ቲኬት ቀኑን መቀየር አይቻልም።',
  'One of your seats is already booked on that date. Please choose another date.': 'ከመቀመጫዎችዎ አንዱ በዚያ ቀን ተይዟል። እባክዎ ሌላ ቀን ይምረጡ።',
  'This ticket is already cancelled.': 'ይህ ቲኬት አስቀድሞ ተሰርዟል።',
  'Please cancel this ticket first before deleting it from your history.': 'ከታሪክዎ ከመሰረዝ በፊት እባክዎ መጀመሪያ ይህን ቲኬት ይሰርዙ።',
  'Cancel active tickets first before clearing your history.': 'ታሪክዎን ከማጽዳት በፊት ንቁ ቲኬቶችን መጀመሪያ ይሰርዙ።',
  'Rating must be between 1 and 5.': 'ደረጃው ከ1 እስከ 5 መሆን አለበት።',
  'A cancelled trip cannot be reviewed.': 'የተሰረዘ ጉዞ ሊገመገም አይችልም።',
  'Review text contains invalid characters.': 'የአስተያየት ጽሑፉ ትክክል ያልሆኑ ቁምፊዎችን ይዟል።',
  'Ticket not found or requires conductor login.': 'ቲኬቱ አልተገኘም ወይም የቁጥጥር ሰራተኛ መግባት ይጠይቃል።',
  'A cancelled ticket cannot be boarded.': 'የተሰረዘ ቲኬት መሳፈር አይቻልም።',
  'This ticket is awaiting payment confirmation and cannot be boarded yet.': 'ይህ ቲኬት የክፍያ ማረጋገጫ በመጠባበቅ ላይ ስለሆነ እስካሁን መሳፈር አይቻልም።',

  'Addis Ababa (Kaliti Gate)': 'አዲስ አበባ (ካሊቲ በር)',
  'Bishoftu Crater Lakes': 'ቢሾፍቱ የክሬተር ሐይቆች',
  'Mojo Expressway Toll': 'ሞጆ ኤክስፕረስዌይ ክፍያ በር',
  'Lake Ziway Oasis Stop': 'የዝዋይ ሐይቅ እረፍት ጣቢያ',
  'Shashemene Hub': 'ሻሸመኔ ማዕከል',
  'Hawassa Central Station': 'ሐዋሳ ማዕከላዊ ጣቢያ',
  'Addis Ababa (Autobus Tera)': 'አዲስ አበባ (አውቶቡስ ተራ)',
  'Sululta Mountain Pass': 'ሱሎልታ የተራራ መተላለፊያ',
  'Fiche Highland Station': 'ፍቼ ደጋ ጣቢያ',
  'Dejen (Abay River Gorge Bridge)': 'ደጀን (የአባይ ገደል ድልድይ)',
  'Debre Markos Hub': 'ደብረ ማርቆስ ማዕከል',
  'Injibara Green Hills': 'እንጅባራ አረንጓዴ ኮረብታዎች',
  'Bahir Dar Lake Tana Gate': 'ባሕር ዳር የጣና ሐይቅ በር',
  'Addis Ababa (Lamberet Depot)': 'አዲስ አበባ (ላምበረት ዲፖ)',
  'Adama Expressway Plaza': 'አዳማ ኤክስፕረስዌይ አደባባይ',
  'Awash Arba Scenic Valley': 'አዋሽ አርባ ውብ ሸለቆ',
  'Mieso Waypoint': 'ሜሶ ማለፊያ',
  'Dire Dawa Ashawa Terminal': 'ድሬዳዋ አሻዋ ጣቢያ',
  'Addis Ababa (Bole Express Hub)': 'አዲስ አበባ (ቦሌ ኤክስፕረስ ማዕከል)',
  'Mojo Expressway Junction': 'ሞጆ ኤክስፕረስዌይ መገናኛ',
  'Adama Central Express Terminal': 'አዳማ ማዕከላዊ ኤክስፕረስ ጣቢያ',
  'Addis Ababa ➔ Hawassa (Expressway Highway)': 'አዲስ አበባ ➔ ሐዋሳ (የኤክስፕረስዌይ አውራ ጎዳና)',
  'Addis Ababa ➔ Bahir Dar (Abay Gorge Express)': 'አዲስ አበባ ➔ ባሕር ዳር (የአባይ ገደል ኤክስፕረስ)',
  'Addis Ababa ➔ Dire Dawa (Eastern Corridor)': 'አዲስ አበባ ➔ ድሬዳዋ (የምስራቅ መስመር)',
  'Addis Ababa ➔ Adama (Fastest Bullet Non-Stop)': 'አዲስ አበባ ➔ አዳማ (ፈጣን ቀጥታ አገልግሎት)',
  'Addis Ababa ➔ Hawassa': 'አዲስ አበባ ➔ ሐዋሳ',
  'Addis Ababa ➔ Bahir Dar': 'አዲስ አበባ ➔ ባሕር ዳር',
  'Addis Ababa ➔ Dire Dawa': 'አዲስ አበባ ➔ ድሬዳዋ',
  'Addis Ababa ➔ Adama': 'አዲስ አበባ ➔ አዳማ'
});

/* Pattern rules for dynamic phrases (numbers, IDs, names) */
window.SB_AM_RULES = [
  [/^160.*Italian Leather Recliner$/, '160° የጣሊያን የቆዳ ተኝቶ መቀመጫ'],
  [/^Success! (.+) applied\.$/, function (m, label) { return 'ተሳክቷል! ' + (window.sbAmLookup(label) || label) + ' ተተግብሯል።'; }],
  [/^(.+) \((\d+) passengers?\)$/, function (m, pre, n) { return (window.sbAmLookup(pre) || pre) + ' (' + n + ' ተሳፋሪ)'; }],
  [/^Seat (.+) is no longer available\. Please choose another seat\.$/, function (m, s) { return 'መቀመጫ ' + s + ' ከእንግዲህ አይገኝም። እባክዎ ሌላ መቀመጫ ይምረጡ።'; }],
  [/^Seat (.+) is no longer available — please pick another seat\.$/, function (m, s) { return 'መቀመጫ ' + s + ' ከእንግዲህ አይገኝም — እባክዎ ሌላ መቀመጫ ይምረጡ።'; }],
  [/^Seat (\d+) is already booked\. Please choose a different seat\.$/, function (m, s) { return 'መቀመጫ ' + s + ' አስቀድሞ ተይዟል። እባክዎ ሌላ መቀመጫ ይምረጡ።'; }],
  [/^Seat (\d+) is already booked on (.+)\. Please choose a different seat\.$/, function (m, s, d) { return 'መቀመጫ ' + s + ' በ' + d + ' አስቀድሞ ተይዟል። እባክዎ ሌላ መቀመጫ ይምረጡ።'; }],
  [/^Seat (\d+) was just booked by another passenger on (.+)\. Please choose a different seat\.$/, function (m, s, d) { return 'መቀመጫ ' + s + ' በ' + d + ' አሁን በሌላ ተሳፋሪ ተይዟል። እባክዎ ሌላ መቀመጫ ይምረጡ።'; }],
  [/^No matching booking was found for ID "(.+)"\. Please inspect passenger paper pass or request online re-booking\.$/, function (m, id) { return 'ለቁጥር "' + id + '" የሚዛመድ ቦታ ማስያዝ አልተገኘም። እባክዎ የተሳፋሪውን የወረቀት ፓስ ይመርምሩ ወይም በመስመር ላይ እንደገና እንዲያስይዙ ይጠይቁ።'; }],
  [/^No tickets matched query "(.*)" under filter (\w+)$/, function (m, q, f) { return 'ከፍለጋ "' + q + '" እና ከማጣሪያ ' + (window.sbAmLookup(f) || f) + ' ጋር የሚዛመድ ቲኬት አልተገኘም'; }],
  [/^(\d+) Seat\(s\)$/, function (m, n) { return n + ' መቀመጫ'; }],
  [/^Seat #(\d+)$/, function (m, n) { return 'መቀመጫ #' + n; }],
  [/^Seat (\d+), (.+)$/, function (m, n, l) { return 'መቀመጫ ' + n + '፣ ' + (window.sbAmLookup(l) || l); }],
  [/^#(\d+) — (.+)$/, function (m, n, l) { return '#' + n + ' — ' + (window.sbAmLookup(l) || l); }],
  [/^Trip Reviewed \((\d+)\/5\) - Click to Edit$/, function (m, r) { return 'ጉዞ ተገምግሟል (' + r + '/5) — ለማስተካከል ይጫኑ'; }],
  [/^(\d+)\/5 Rated$/, function (m, r) { return 'ደረጃ ' + r + '/5'; }],
  [/^(\d+) \/ 5 Stars — (.*)$/, function (m, r, d) { return r + ' / 5 ኮከብ — ' + (window.sbAmLookup(d) || d); }],
  [/^(\d+) marked boarded$/, function (m, n) { return n + ' ተሳፍለዋል ተብለው ተመዝግበዋል'; }],
  [/^(\d+) Trips$/, function (m, n) { return n + ' ጉዞዎች'; }],
  [/^(\d+) Reclining$/, function (m, n) { return n + ' ዘንበል የሚል'; }],
  [/^([\d.]+) hours$/, function (m, n) { return n + ' ሰዓት'; }],
  [/^Bay (\d+)$/, function (m, n) { return 'በር ' + n; }],
  [/^Current Speed: (.+) km\/h$/, function (m, sp) { return 'የአሁኑ ፍጥነት፦ ' + sp + ' ኪሜ/ሰ'; }],
  [/^• Driver Vigilance: 100% Focused$/, '• የአሽከርካሪ ጥንቃቄ፦ 100% ትኩረት'],
  [/^(\d+)% of ([\d,]+) km$/, function (m, p, d) { return p + '% ከ' + d + ' ኪሜ'; }],
  [/^Milestone: (.+) km • ETA: (.+)$/, function (m, km, eta) { return 'ክልል፦ ' + km + ' ኪሜ • የመድረሻ ግምት፦ ' + eta; }],
  [/^Current Speed: (.+) km\/h • Driver Vigilance: 100% Focused$/, function (m, sp) { return 'የአሁኑ ፍጥነት፦ ' + sp + ' ኪሜ/ሰ • የአሽከርካሪ ጥንቃቄ፦ 100% ትኩረት'; }],
  [/^Departed: (.+)$/, function (m, v) { return 'የተነሳበት፦ ' + v; }],
  [/^Arrival: (.+)$/, function (m, v) { return 'የመድረሻ ሰዓት፦ ' + v; }],
  [/^LIVE • (.+) KM\/H$/, function (m, sp) { return 'ቀጥታ • ' + sp + ' ኪሜ/ሰ'; }],
  [/^LIVE · (.+) KM\/H$/, function (m, sp) { return 'ቀጥታ · ' + sp + ' ኪሜ/ሰ'; }],
  [/^LOCKED · (.+) KM\/H$/, function (m, sp) { return 'ተቆልፏል · ' + sp + ' ኪሜ/ሰ'; }],
  [/^Announcing gate\.\.\.$/, 'የበሩ ማስታወሻ በመተከተል ላይ...'],
  [/^Horn sounded$/, 'የአውቶቡስ ጥሪ ተሰማ'],
  [/^Coach (.+)$/, function (m, id) { return 'አውቶቡስ ' + id; }],
  [/^Highway route map from (.+) to (.+)$/, function (m, a, b) { return 'ከ' + (window.sbAmLookup(a) || a) + ' ወደ ' + (window.sbAmLookup(b) || b) + ' የአውራ ጎዳና ካርታ'; }],
  [/^BAG #(\d+) OF (\d+)$/, function (m, a, b) { return 'ሻንጣ #' + a + ' ከ' + b; }],
  [/^Baggage Claim Tags \((\d+)\)$/, function (m, n) { return 'የሻንጣ መለያ ቲኬቶች (' + n + ')'; }],
  [/^\(Plate: (.+)\)$/, function (m, p) { return '(ሰሌዳ፦ ' + p + ')'; }],
  [/^(.+) Tier$/, function (m, x) { return (window.sbAmLookup(x) || x) + ' ደረጃ'; }],
  [/^(.+) Payment Authorization$/, function (m, x) { return (window.sbAmLookup(x) || x) + ' የክፍያ ማረጋገጫ'; }],
  [/^Passenger (\d+) full name, e\.g\. (.+)$/, function (m, n, ex) { return 'የተሳፋሪ ' + n + ' ሙሉ ስም፣ ምሳሌ፦ ' + ex; }],
  [/^e\.g\. (.+)$/, function (m, ex) { return 'ምሳሌ፦ ' + ex; }],
  [/^Refund will be processed instantly to (.+) via (.+)\.$/, function (m, ph, via) { return 'ካሳው ወዲያውኑ ወደ ' + ph + ' በ' + (window.sbAmLookup(via) || via) + ' ይከፈላል።'; }],
  [/^Seats: #(.+)$/, function (m, s) { return 'መቀመጫዎች፦ #' + s; }],
  [/^(.+) • Seats: #(.+)$/, function (m, pre, s) { return pre + ' • መቀመጫዎች፦ #' + s; }],
  [/^© (\d{4}) Ethiopia$/, function (m, y) { return '© ' + y + ' ኢትዮጵያ'; }],
  [/^(\d+) seats left$/, function (m, n) { return n + ' ነጻ መቀመጫ'; }],
  [/^Payment is pending\. Staff confirm your payment before travel\. The booking expires if it stays unpaid\.(.*)$/, function (m, rest) { return 'ክፍያው በመጠባበቅ ላይ ነው። የክፍያ ሰራተኞች ከመነሻ በፊት ክፍያዎን ያረጋግጣሉ። ካልተከፈለ ቦታ ማስያዙ ጊዜው ያበቃል።' + (rest || ''); }],
  [/^Staff confirm your payment before travel\. Keep this booking reference safe\.$/, 'የክፍያ ሰራተኞች ከመነሻ በፊት ክፍያዎን ያረጋግጣሉ። ይህን የቦታ ማስያዝ ማጣቀሻ በጥንቃቄ ያስቀምጡ።'],
  [/^Payment confirmed\. Show your ticket at the boarding gate\.(.*)$/, function (m, rest) { return 'ክፍያው ተረጋግጧል። ቲኬትዎን በመሳፈሪያ በሩ ያሳዩ።' + (rest || ''); }],
  [/^Passenger has boarded\. This ticket cannot be changed\.(.*)$/, function (m, rest) { return 'ተሳፋሪው ተሳፍሯል። ይህ ቲኬት ሊቀየር አይችልም።' + (rest || ''); }],
  [/^This booking is cancelled\. Paid fares get the refund shown in the cancellation policy\.(.*)$/, function (m, rest) { return 'ይህ ቦታ ማስያዝ ተሰርዟል። የተከፈለ ዋጋ በሰረዛ መመሪያው መሰረት ይመለሳል።' + (rest || ''); }],
  [/^This unpaid booking expired and its seats were released\. Please book again\.(.*)$/, function (m, rest) { return 'ይህ ያልተከፈለ ቦታ ማስያዝ ጊዜው አልፏል፤ መቀመጫዎቹም ተለቀቀዋል። እባክዎ እንደገና ይያዙ።' + (rest || ''); }],
  [/^Station Fee \((\d+)%\):$/, function (m, p) { return 'የጣቢያ ክፍያ (' + p + '%)፦'; }],
  [/^Refund will be processed to (.+) via (.+)\. Policy: (\d+)% refund on confirmed payments before departure\.$/, function (m, ph, via, p) { return 'ካሳው ወደ ' + ph + ' በ' + (window.sbAmLookup(via) || via) + ' ይከፈላል። መመሪያ፦ ከመነሻ በፊት ለተረጋገጠ ክፍያ ' + p + '% ይመለሳል።'; }],
  [/^This booking is unpaid\. No money is refunded\. The seats are released now\.$/, 'ይህ ቦታ ማስያዝ ያልተከፈለ ነው። ምንም ገንዘብ አይመለስም። መቀመጫዎቹ አሁን ይለቀቃሉ።']
];

window.sbAmLookup = function (s) {
  if (typeof s !== 'string') return null;
  var norm = s.replace(/\s+/g, ' ').trim();
  if (!norm) return null;
  var UI = window.SB_AM_UI || {};
  if (Object.prototype.hasOwnProperty.call(UI, norm)) return UI[norm];
  var rules = window.SB_AM_RULES || [];
  for (var i = 0; i < rules.length; i++) {
    var m = norm.match(rules[i][0]);
    if (m) {
      try {
        return typeof rules[i][1] === 'function' ? rules[i][1].apply(null, m) : norm.replace(rules[i][0], rules[i][1]);
      } catch (e) { return null; }
    }
  }
  return null;
};

window.sbTranslateText = function (raw, lang) {
  if (lang !== 'am' || typeof raw !== 'string' || !raw) return raw;
  var lead = (raw.match(/^\s*/) || [''])[0];
  var trail = (raw.match(/\s*$/) || [''])[0];
  var core = raw.slice(lead.length, raw.length - trail.length);
  if (!core) return raw;
  var out = window.sbAmLookup(core);
  if (out != null) return lead + out + trail;
  // Lists such as review tags joined with bullets: translate each part.
  if (core.indexOf(' • ') > -1) {
    var parts = core.split(' • ');
    var changed = false;
    var mapped = parts.map(function (p) {
      var r = window.sbAmLookup(p);
      if (r != null) { changed = true; return r; }
      return p;
    });
    if (changed) return lead + mapped.join(' • ') + trail;
  }
  // Fallback for combined strings (e.g. "Addis Ababa → Bahir Dar" or "BUS-101 · Economy").
  var next = core;
  var partial = window.SB_AM_PARTIAL || [];
  for (var i = 0; i < partial.length; i++) {
    var key = partial[i];
    var safeKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var re = new RegExp('(^|[^A-Za-z])(' + safeKey + ')(?![A-Za-z])', 'g');
    var mappedKey = window.SB_AM_UI[key] || key;
    var replaced = next.replace(re, function (m, pre) { return pre + mappedKey; });
    if (replaced !== next) next = replaced;
  }
  return next !== core ? lead + next + trail : raw;
};

/* Words that are safe to translate inside combined sentences */
window.SB_AM_PARTIAL = [
  'Addis Ababa', 'Bahir Dar', 'Dire Dawa', 'Arba Minch', 'Shashemene',
  'Hawassa', 'Bishoftu', 'Mekelle', 'Gondar', 'Dessie', 'Jigjiga', 'Adama', 'Harar', 'Jimma',
  'VIP Premium', 'Economy', 'Standard', 'Luxury', 'Fastest',
  'Adult', 'Child', 'Student', 'Senior', 'Infant'
];

window.sbTr = function (text, lang) {
  return window.sbTranslateText(String(text == null ? '' : text), lang);
};

window.sbTranslateDOM = function (root, lang) {
  if (lang !== 'am' || !root) return;
  try {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var parent = node.parentElement;
      if (parent && /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/i.test(parent.tagName)) continue;
      if (parent && parent.closest && parent.closest('[data-no-i18n]')) continue;
      var next = window.sbTranslateText(node.nodeValue, lang);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
    var attrs = ['placeholder', 'title', 'aria-label', 'alt'];
    var els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label],[alt]') : [];
    Array.prototype.forEach.call(els, function (el) {
      for (var j = 0; j < attrs.length; j++) {
        var a = attrs[j];
        if (!el.hasAttribute(a)) continue;
        var v = el.getAttribute(a);
        var nv = window.sbTranslateText(v, lang);
        if (nv !== v) el.setAttribute(a, nv);
      }
    });
  } catch (e) {}
};
