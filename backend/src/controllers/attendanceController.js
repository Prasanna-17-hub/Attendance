import { attendanceService as defaultAttendanceService } from '../services/attendanceService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Creates HTTP handlers for attendance endpoints.
 */
export function createAttendanceController(service = defaultAttendanceService) {
  return {
    getAttendanceByDate: asyncHandler(async (req, res) => {
      const result = await service.getAttendanceByDate(req.query.date);
      res.status(200).json(result);
    }),

    scanAttendance: asyncHandler(async (req, res) => {
      const { statusCode, body } = await service.scanAttendance(req.body);
      res.status(statusCode).json(body);
    }),

    toggleAttendance: asyncHandler(async (req, res) => {
      const result = await service.toggleAttendance(req.body);
      res.status(200).json(result);
    }),

    syncAttendance: asyncHandler(async (req, res) => {
      const result = await service.syncAttendance(req.body?.records);
      res.status(200).json(result);
    }),

    sendHodReport: asyncHandler(async (req, res) => {
      const payload = req.method === 'GET' ? req.query : req.body;
      const result = await service.sendHodReport(payload);
      res.status(200).json(result);
    })
  };
}
