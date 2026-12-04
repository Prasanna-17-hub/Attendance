# Smart Attendance — CSBS (Panimalar Engineering College)

A React Native (Expo) + Node.js/Express + PostgreSQL mobile attendance application.

```text
├── mobile/     # React Native (Expo) mobile app for Android & iOS (Expo Go)
└── backend/    # Node.js + Express + PostgreSQL (DB: Smart_Attendance)
```

## Quick Start

### 1. Start the PostgreSQL Backend (Terminal 1)
```powershell
cd backend
npm run db:init
npm start
```
*(Verify health check at `http://localhost:5000/api/health`.)*

### 2. Run on Your Mobile Phone (Terminal 2)
1. Install **Expo Go** on your Android (Play Store) or iOS (App Store) phone.
2. Connect your phone and PC to the same Wi-Fi network.
3. Start Expo:
   ```powershell
   cd mobile
   npx expo start
   ```
   *(If college Wi-Fi blocks local peer access, use `npx expo start --tunnel`.)*
4. Scan the terminal QR code with **Expo Go**.
5. Tap **DB Live / Set IP** in the app header if your PC's Wi-Fi IP changes (default: `http://10.173.51.77:5000/api`).
