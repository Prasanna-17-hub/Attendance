# Smart Attendance — CSBS (Panimalar Engineering College)

A complete full-stack barcode/QR attendance system consisting of:

- **`backend/`** — Modular Node.js + Express + PostgreSQL (NeonDB or local PostgreSQL) REST API
- **`mobile/`** — React Native (Expo) mobile app for Android, iOS, and Web
- **`n8n/`** — Optional n8n webhook automation for sending daily attendance reports to HOD / Class Incharge via Gmail *(see [`n8n/README.md`](n8n/README.md))*

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Clone the Repository](#2-clone-the-repository)
3. [Step 1 — Configure &amp; Run the Backend](#3-step-1--configure--run-the-backend)
4. [Step 2 — Install &amp; Run the Mobile App](#4-step-2--install--run-the-mobile-app)
5. [Step 3 — Connect the Mobile App to the Backend](#5-step-3--connect-the-mobile-app-to-the-backend)
6. [Step 4 — Optional n8n Email Automation](#6-step-4--optional-n8n-email-automation)
7. [Running Tests](#7-running-tests)
8. [Project Structure &amp; API Reference](#8-project-structure--api-reference)
9. [Troubleshooting](#9-troubleshooting)
10. [License](#10-license)

---

## 1. Prerequisites

- **Node.js** v20+ (tested on Node.js v22) and **npm**
- **PostgreSQL** — either:
  - A **NeonDB** (cloud PostgreSQL) connection string, **or**
  - Local **PostgreSQL 15+** running on `localhost:5432`
- **Expo Go** installed on your Android / iOS phone (or Android Studio / Xcode / Web browser)
- *(Optional)* An **n8n** instance (local or hosted, e.g., Render) with Gmail OAuth2 if using the automated email report feature

---

## 2. Clone the Repository

```powershell
git clone https://github.com/Prasanna-17-hub/Attendance.git
cd Attendance
```

---

## 3. Step 1 — Configure & Run the Backend

Open **Terminal 1** in `backend/`:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

*(On macOS/Linux, use `cp .env.example .env`.)*

### Configure `backend/.env`

Edit `backend/.env` and choose **Option A (NeonDB)** or **Option B (Local PostgreSQL)** — never commit `.env` to Git:

- **Option A — NeonDB / Cloud PostgreSQL (recommended):**
  ```env
  PORT=5000
  HOST=0.0.0.0
  CORS_ORIGIN=*

  DATABASE_URL=postgresql://<user>:<password>@<neon-host>/<database>?sslmode=verify-full&channel_binding=require
  DB_CONNECTION_TIMEOUT_MS=10000
  ```
- **Option B — Local PostgreSQL:**
  Leave `DATABASE_URL` commented out and fill in:
  ```env
  PORT=5000
  HOST=0.0.0.0
  CORS_ORIGIN=*

  DB_HOST=localhost
  DB_PORT=5432
  DB_MAINTENANCE=postgres
  DB_USER=postgres
  DB_PASSWORD=your_postgres_password
  DB_NAME=Smart_attendance
  ```

*(Optional)* To enable the **Send to HOD** button from the app, also set in `backend/.env`:

```env
N8N_WEBHOOK_URL=https://<your-n8n-host>/webhook/hod-attendance-report
N8N_WEBHOOK_METHOD=POST
HOD_EMAIL=hod@example.com
N8N_WEBHOOK_SECRET=
N8N_TIMEOUT_MS=30000
```

### Initialize Database Tables & Start the Server

```powershell
npm run db:init
npm start
```

- `npm run db:init` runs [`backend/setupDb.js`](backend/setupDb.js) and creates the `students` and `attendance` tables from [`backend/schema.sql`](backend/schema.sql).
- For development auto-reload, run `npm run dev` (`node --watch server.js`) instead of `npm start`.
- Verify the API is live in your browser or terminal:

  ```powershell
  Invoke-RestMethod http://localhost:5000/api/health
  ```

  Expected response:
  ```json
  { "ok": true, "engine": "postgresql", "database": "neondb" }
  ```

Keep **Terminal 1** running.

---

## 4. Step 2 — Install & Run the Mobile App

Open **Terminal 2** in `mobile/`:

```powershell
cd mobile
npm install
npx expo start
```

Available launch modes:

| Command                     | Target                                                              |
| :-------------------------- | :------------------------------------------------------------------ |
| `npx expo start`          | Start Metro bundler (scan QR code with **Expo Go**)           |
| `npx expo start --tunnel` | Tunnel mode when college/office Wi-Fi blocks local peer connections |
| `npm run android`         | Launch on Android emulator / USB-connected device                   |
| `npm run ios`             | Launch on iOS simulator (macOS)                                     |
| `npm run web`             | Launch in a desktop web browser                                     |

---

## 5. Step 3 — Connect the Mobile App to the Backend

By default, [`mobile/src/services/api.js`](mobile/src/services/api.js) points to `http://10.173.51.77:5000/api`. Update it to match your PC's current IP address:

1. Find your PC's Wi-Fi IPv4 address:
   ```powershell
   ipconfig
   ```

   *(Look for `IPv4 Address` under Wireless LAN adapter Wi-Fi, e.g., `192.168.1.42`.)*
2. Connect your phone and PC to the **same Wi-Fi network**.
3. Open the app in **Expo Go**, tap **DB Live / Set IP** in the top header, and enter:
   ```text
   http://<YOUR_PC_IPV4>:5000/api
   ```
4. Confirm the header status switches to connected, then:
   - Use **Roster** to add students manually or bulk-import a CSV/Excel file.
   - Use **Scanner** to scan student ID barcodes/QR codes (live camera, photo capture, or manual entry).
   - Use **Summary** to toggle Present/Absent, export `.xlsx`, or trigger **Send to HOD**.

---

## 6. Step 4 — Optional n8n Email Automation

For automated HOD / Class Incharge emails with absentee roll numbers and a CSV attachment, follow [`n8n/README.md`](n8n/README.md) to import [`n8n/hod-attendance-report.workflow.json`](n8n/hod-attendance-report.workflow.json) and bind your NeonDB + Gmail credentials.

---

## 7. Running Tests

Run backend unit & integration tests:

```powershell
cd backend
npm test
```

Run mobile utility tests:

```powershell
cd mobile
npm test
```

---

## 8. Project Structure & API Reference

```text
Attendance/
├── README.md                              # Complete project setup & run guide
├── LICENSE                                # MIT License
├── backend/                               # Express + PostgreSQL REST API
│   ├── README.md                          # Backend architecture & API details
│   ├── server.js                          # Server entrypoint
│   ├── setupDb.js                         # DB initialization script
│   ├── schema.sql                         # students & attendance tables
│   ├── .env.example                       # Environment template
│   ├── src/                               # Modular routes, controllers, services, repositories
│   └── tests/                             # Unit & HTTP integration tests
├── mobile/                                # React Native (Expo) app
│   ├── App.js                             # Main app shell, theme & server IP modal
│   ├── app.json                           # Expo permissions & config
│   └── src/                               # Scanner, Summary, Roster screens & API client
└── n8n/                                   # n8n automation workflow & docs
    ├── README.md                          # n8n webhook & credential guide
    └── hod-attendance-report.workflow.json
```

### Key Backend Endpoints

| Method             | Endpoint                            | Purpose                               |
| :----------------- | :---------------------------------- | :------------------------------------ |
| `GET`            | `/api/health`                     | Check PostgreSQL connection           |
| `GET`            | `/api/students?department=CSBS`   | List students                         |
| `POST`           | `/api/students`                   | Add or update a student               |
| `POST`           | `/api/students/bulk`              | Bulk import students                  |
| `DELETE`         | `/api/students/:rollNumber`       | Delete a student                      |
| `DELETE`         | `/api/students`                   | Clear all students & attendance       |
| `GET`            | `/api/attendance?date=YYYY-MM-DD` | Get attendance records for a date     |
| `POST`           | `/api/attendance/scan`            | Mark student present via barcode/QR   |
| `PATCH`          | `/api/attendance`                 | Toggle Present / Absent manually      |
| `POST`           | `/api/attendance/sync`            | Batch sync offline attendance records |
| `GET` / `POST` | `/api/attendance/send-hod`        | Send attendance report to n8n webhook |

---

## 9. Troubleshooting

- **Mobile app shows backend unreachable:**
  - Verify `http://localhost:5000/api/health` works on your PC first.
  - Ensure your PC and phone are on the same Wi-Fi and you entered your current `ipconfig` IPv4 address (`http://<IP>:5000/api`) in **DB Live / Set IP**.
  - Allow inbound TCP port `5000` in Windows Defender Firewall if private/public network rules block Express.
- **NeonDB connection error on `npm run db:init`:**
  - Verify `DATABASE_URL` in `backend/.env` has no extra spaces and uses `?sslmode=verify-full&channel_binding=require`.
- **Expo Go fails to load bundle on college Wi-Fi:**
  - Start Expo with `npx expo start --tunnel` (note: your backend must still be reachable by IP or hosted URL).
- **n8n timeout on Render free tier:**
  - Keep `N8N_TIMEOUT_MS=30000` in `backend/.env` (`mobile/src/services/api.js` waits `35000` ms on `sendHodReport`).

---

## 10. License

Licensed under the [MIT License](LICENSE).
