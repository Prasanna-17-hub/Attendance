# Smart Attendance — Modular Express + PostgreSQL Backend

## Folder Structure

```text
backend/
├── server.js                        # HTTP server bootstrap & graceful shutdown
├── setupDb.js                       # Database initialization CLI script
├── schema.sql                       # PostgreSQL DDL schema
├── package.json
├── .env.example
├── src/
│   ├── app.js                       # Express application factory
│   ├── config/
│   │   ├── env.js                   # Validated environment configuration
│   │   └── database.js              # PostgreSQL pool, transactions & auto-init
│   ├── constants/
│   │   └── attendance.js            # Domain constants & column limits
│   ├── errors/
│   │   └── AppError.js              # Operational error classes
│   ├── middlewares/
│   │   ├── securityHeaders.js       # Defensive HTTP response headers
│   │   ├── requestLogger.js         # Request duration logging
│   │   ├── notFoundHandler.js       # 404 route fallback
│   │   └── errorHandler.js          # Centralized error & PG error mapper
│   ├── utils/
│   │   ├── asyncHandler.js          # Async controller wrapper
│   │   ├── dateTime.js              # Calendar date & timestamp helpers
│   │   ├── logger.js                # Structured logger
│   │   └── rollNumber.js            # Roll number extraction & normalization
│   ├── repositories/
│   │   ├── studentRepository.js     # SQL queries for students table
│   │   └── attendanceRepository.js  # SQL queries for attendance table
│   ├── services/
│   │   ├── healthService.js         # DB connectivity check
│   │   ├── studentService.js        # Roster validation & business logic
│   │   └── attendanceService.js     # Scan, toggle, query & sync logic
│   ├── controllers/
│   │   ├── healthController.js
│   │   ├── studentController.js
│   │   └── attendanceController.js
│   └── routes/
│       ├── index.js                 # /api router mount point
│       ├── healthRoutes.js
│       ├── studentRoutes.js
│       └── attendanceRoutes.js
└── tests/
    ├── unit/
    │   ├── utils.test.js
    │   └── services.test.js
    └── integration/
        └── api.test.js
```

## Setup & Run

1. Copy environment template and configure PostgreSQL credentials:
   ```powershell
   cd backend
   Copy-Item .env.example .env
   ```
   - **Cloud / Neon PostgreSQL:** Set `DATABASE_URL` in `backend/.env` (SSL from `?sslmode=require` is handled automatically; you can also set `DB_SSL=true` if needed).
   - **Local PostgreSQL:** Leave `DATABASE_URL` unset and configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.
2. Install dependencies:
   ```powershell
   npm install
   ```
3. Initialize PostgreSQL database and tables:
   ```powershell
   npm run db:init
   ```
4. Start the API server:
   ```powershell
   npm start
   ```
5. Run unit and integration tests:
   ```powershell
   npm test
   ```

## API Endpoints

- `GET /api/health` — Database health status
- `GET /api/students?department=CSBS` — List students
- `POST /api/students` — Create or update a student
- `POST /api/students/bulk` — Transactional bulk student import
- `DELETE /api/students` — Truncate student and attendance tables
- `DELETE /api/students/:rollNumber` — Remove student by roll number
- `GET /api/attendance?date=YYYY-MM-DD` — Fetch attendance records for date
- `POST /api/attendance/scan` — Mark attendance from scanner payload
- `PATCH /api/attendance` — Manual Present/Absent toggle
- `POST /api/attendance/sync` — Transactional offline attendance sync
- `POST /api/attendance/send-hod` — Sends date-wise Present & Absent lists to the configured n8n webhook for HOD Gmail delivery

## n8n Workflow (HOD Gmail) Setup

1. Create an n8n workflow with a **Webhook** trigger (`GET`, matching `N8N_WEBHOOK_METHOD=GET`) connected to a **Gmail (Send a message)** node.
2. Copy the n8n Webhook URL into `N8N_WEBHOOK_URL` in `backend/.env` (or enter it in the **Send to HOD** settings popup inside the mobile app).
3. In the n8n **Gmail** node, map query fields:
   - **To:** `{{$json.query.hodEmail}}` (or your HOD Gmail address)
   - **Subject:** `{{$json.query.emailSubject}}`
   - **Email Type:** `HTML`
   - **Message:** `{{$json.query.emailHtml}}`
   *(You can also use `{{$json.query.present}}`, `{{$json.query.absent}}`, `{{$json.query.presentRolls}}`, `{{$json.query.absentRolls}}`, or `{{$json.query.emailText}}`.)*
