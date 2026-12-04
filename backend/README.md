# Smart Attendance — Express + PostgreSQL Backend

## Database Configuration
Matches your pgAdmin PostgreSQL settings:
- **Host:** `localhost`
- **Port:** `5432`
- **Username:** `postgres`
- **Maintenance DB:** `postgres`
- **Target DB:** `Smart_attendance`

## 1. Configure Password
Open `backend/.env` and enter your PostgreSQL password for `postgres`:

```env
PORT=5000
CORS_ORIGIN=http://localhost:5173

DB_HOST=localhost
DB_PORT=5432
DB_MAINTENANCE=postgres
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_NAME=Smart_attendance
```

## 2. Create Tables in `Smart_attendance`
You can either:
- **Automatic (recommended):** Run `npm run db:init` (or `npm start`) inside `backend/` — it automatically creates the `students` and `attendance` tables in `Smart_attendance` and seeds the 22 CSBS students.
- **Manual via pgAdmin:** Open **Query Tool** on your `Smart_attendance` database and run `backend/schema.sql`.

## 3. Start the Backend
```bash
cd backend
npm install
npm start
```

Verify connection at: `http://localhost:5000/api/health`
