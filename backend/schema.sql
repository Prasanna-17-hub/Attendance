-- Run this script inside your PostgreSQL database: Smart_Attendance
-- (In pgAdmin: right-click "Smart_Attendance" -> Query Tool -> Execute)

CREATE TABLE IF NOT EXISTS students (
  roll_number VARCHAR(20) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  department VARCHAR(30) NOT NULL DEFAULT 'CSBS',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance (
  id BIGSERIAL PRIMARY KEY,
  attendance_date DATE NOT NULL,
  roll_number VARCHAR(20) NOT NULL REFERENCES students(roll_number) ON DELETE CASCADE ON UPDATE CASCADE,
  status VARCHAR(10) NOT NULL DEFAULT 'Present' CHECK (status IN ('Present', 'Absent')),
  checked_in_at TIMESTAMPTZ NULL,
  method VARCHAR(30) NOT NULL DEFAULT 'barcode',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uniq_date_roll UNIQUE (attendance_date, roll_number)
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance (attendance_date);
