import { Router } from 'express';
import { createAttendanceRouter } from './attendanceRoutes.js';
import { createHealthRouter } from './healthRoutes.js';
import { createStudentRouter } from './studentRoutes.js';

/**
 * Mounts all API domain routers under /api.
 */
export function createApiRouter(services = {}) {
  const router = Router();

  router.use('/health', createHealthRouter(services.healthService));
  router.use('/students', createStudentRouter(services.studentService));
  router.use('/attendance', createAttendanceRouter(services.attendanceService));

  return router;
}
