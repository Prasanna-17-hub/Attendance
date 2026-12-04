import { Router } from 'express';
import { createAttendanceController } from '../controllers/attendanceController.js';

export function createAttendanceRouter(attendanceService) {
  const router = Router();
  const controller = createAttendanceController(attendanceService);

  router.get('/', controller.getAttendanceByDate);
  router.post('/scan', controller.scanAttendance);
  router.patch('/', controller.toggleAttendance);
  router.post('/sync', controller.syncAttendance);

  return router;
}
