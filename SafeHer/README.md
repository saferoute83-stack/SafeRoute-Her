# SafeHer Route - Full Stack Women's Safety Navigation Web Application

A comprehensive, real-time women's safety navigation web application built faithfully from the Stitch UI screen implementations with full Node.js, Express, Socket.IO, Leaflet OpenStreetMap, and Supabase database integrations.

---

## 🌟 Supported Web Implementations in this Project

1. **HTML, CSS & Vanilla JavaScript** (Direct standalone web app)
   - Entry point: [`index.html`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/index.html)
   - Styles: [`css/style.css`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/css/style.css)
   - Scripts: [`js/data.js`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/js/data.js), [`js/map.js`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/js/map.js), [`js/app.js`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/js/app.js)
   - Maps: Interactive **Leaflet with OpenStreetMap**
   - Served on **`http://localhost:5000/`** (or open `index.html` directly).

2. **React + Vite + TypeScript + Tailwind CSS**
   - Client directory: [`client/`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/client)
   - Active on **`http://localhost:5173/`**.

3. **Backend & Real-Time Server (Node.js + Express + Socket.IO + Supabase)**
   - Server directory: [`server/`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/server)
   - Connected to Supabase at `https://jokxdxtzyoiiqtidvlph.supabase.co`
   - Active on **`http://localhost:5000/`**.

---

## 🛡 Complete 30 Features Implemented

1. **User Registration & Login**: Modal with Sign In, Sign Up, and Quick Demo Login (Priya / Admin). Backed by `/api/auth/register` and `/api/auth/login`.
2. **User Profile Management**: Screen #11 & Edit Modal: Name, Email, Phone, Emergency Notes, Home & Work addresses, Blood Group.
3. **GPS-Based Location Detection**: Header **📍 GPS Detect** button using HTML5 `navigator.geolocation.getCurrentPosition()`, calculating accuracy and centering map.
4. **Interactive Map Integration**: Leaflet OpenStreetMap with custom SVG markers, support zone polygons, and route polylines.
5. **Smart Route Planning**: Calculates routes factoring well-lit roads (95%), CCTV coverage (88%), crowd density, and safety scores.
6. **Three-Route Comparison**: Support-Facility-Based Route (92 Score, Recommended), Shortest Route (74 Score), and Fastest Route (83 Score).
7. **Turn-by-Turn Navigation**: Step-by-step turn maneuvers, speed, ETA, and **Web Speech API Voice Guidance** (`window.speechSynthesis`).
8. **Nearby Police Station Detection**: Filter by Police Stations with live distance, address, phone number, and one-tap calling.
9. **Nearby Hospital & Clinic Detection**: Filter by 24/7 casualty hospitals and clinics with emergency hotlines.
10. **Nearby Metro & Railway Detection**: Transit safe shelters and railway stations with operational hours.
11. **Pharmacy & 24/7 Store Detection**: Filter by 24/7 night pharmacies (Apollo, MedPlus) with opening hours.
12. **Petrol Station Detection**: Filter by Petrol Stations (Indian Oil 24/7, Bharat Petroleum 24/7, Shell Select) with ratings and phone numbers.
13. **SOS Emergency Button**: High-visibility SOS buttons with a **3-second abort countdown**, **Web Audio API siren synthesizer**, and auto-dispatch.
14. **Trusted Contacts Management (Max 5)**: Add/delete up to 5 emergency contacts with relationship labels and active status toggles.
15. **WhatsApp Emergency Sharing**: Generates pre-formatted WhatsApp distress messages with live GPS coordinates and tracking URL.
16. **Secure Live Location Sharing**: Screen #5 generates tokenized tracking links (`https://safeherroute.com/live/7f3a9d24`) with duration selection.
17. **Real-Time Location Updates**: Moving GPS simulation with continuous WebSocket location streaming (`location:update`) and pulsing user marker.
18. **Emergency Support Zones**: Shaded green safe corridors drawn on Leaflet maps (Anna Nagar Women Safe Corridor & Central Transit Haven) with CCTV info popups.
19. **Link Expiry & Revocation**: "Revoke Sharing Link (Instant Stop)" button calling `/api/live/:sessionId` to immediately invalidate tracking.
20. **Manual Location Entry**: Origin and destination search inputs with location swap, "Use Current GPS", and destination presets.
21. **Recipient Live Location Tracking**: Screens #6 & #7 showing Priya's live location, battery percentage, distance remaining, and emergency dispatch.
22. **Privacy & Security Settings**: Toggles for Auto-Share on SOS, Voice Navigation, Night Safe Route Mode, and Vibration Alerts in Profile settings.
23. **Password Recovery**: Account recovery tab in Auth Modal with `/api/auth/forgot-password` sending verification instructions.
24. **Account Deletion**: "Delete Account & Data" button with confirmation modal, purging user records from Supabase and local state.
25. **Admin Dashboard**: Dedicated Screen #12 with 5 live KPI metric cards (Users, Active Trips, SOS Incidents, Monitored Facilities, Route Safety Score).
26. **User Management**: Admin Tab 1: Interactive table of registered users with role badges, Activate / Suspend toggle, and Delete User action.
27. **Facility Data Monitoring**: Admin Tab 2: Monitored facilities table with category filter, Remove button, and "+ Add Facility" modal.
28. **System Health Monitoring**: Admin Tab 3: Real-time telemetry displaying Node.js engine uptime, memory RSS/Heap, Supabase database connectivity, and WebSockets status.
29. **Error & Activity Logs**: Admin Tab 4: Live feed tracking logins, route searches, SOS events, and system alerts with severity badges.
30. **Admin Audit Logs**: Admin Tab 5: Immutable security audit trail recording administrative actions, facility verifications, and emergency broadcasts.

---

## 📱 Implemented Screens (All 12 Screens)

1. **#1 Landing Page** (`landing`) - Hero overview, female traveler illustration, 4 feature cards, sign in/up modal.
2. **#2 Home Map** (`home`) - Leaflet OSM, GPS permission banner, route search panel, safety markers, safe corridors.
3. **#3 Route Options** (`routes`) - 3-Route comparison cards (Support-Facility-Based, Shortest, Fastest) with interactive preview.
4. **#4 Live Navigation** (`navigation`) - Turn-by-turn instruction card, voice guidance audio toggle, speed, safety bar.
5. **#5 Share Live Location** (`share`) - Tokenized tracking link, duration selector, WhatsApp sharing, link revocation.
6. **#6 Recipient View 1** (`recipient1`) - Fullscreen live moving pin of sender, speed, battery, destination, safety corridor.
7. **#7 Recipient View 2** (`recipient2`) - Detailed recipient sheet with "Call Priya", "Call Police (112)", and breadcrumb path.
8. **#8 Community Alerts** (`alerts`) - Verified crowdsourced safety hazards feed, category filter pills, "+ Report Incident" modal.
9. **#9 Nearby Facilities** (`facilities`) - Split directory with Leaflet OSM, category filters (Police, Hospitals, Metro, Railway, Pharmacies, Petrol Stations).
10. **#10 SOS & Emergency** (`sos`) - Pulsing distress button, 3-second abort countdown, Web Audio alarm, trusted contacts list (max 5).
11. **#11 Profile & Settings** (`profile`) - User details, emergency notes, privacy & security preferences, account deletion.
12. **#12 Admin Operations** (`admin`) - 5 KPI cards, user management, facility monitoring, telemetry health, activity & audit logs.

---

## 🗄 Supabase Setup Instructions

The database schema and seed script are located in:
[`server/supabase_schema.sql`](file:///c:/Users/srava/OneDrive/Desktop/SafeHer/server/supabase_schema.sql)

To execute in your Supabase project:
1. Open your **[Supabase Project Dashboard](https://supabase.com/dashboard/project/jokxdxtzyoiiqtidvlph)**
2. Click **SQL Editor** on the left menu.
3. Click **New Query**, paste the contents of `server/supabase_schema.sql`, and click **Run**.
4. All tables, security policies, and seed data will be created in your Supabase project.

---

## 🎮 Running Applications

| Application | Technology | URL | Status |
| :--- | :--- | :--- | :--- |
| **HTML / CSS / JS Website & API** | HTML5, Tailwind, Leaflet, Node/Express | **`http://localhost:5000`** | **Active** |
| **React + Vite Application** | React 18, TypeScript, Tailwind, Leaflet | **`http://localhost:5173`** | **Active** |
