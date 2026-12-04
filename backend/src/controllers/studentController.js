import { studentService as defaultStudentService } from '../services/studentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Creates HTTP handlers for student roster endpoints.
 */
export function createStudentController(service = defaultStudentService) {
  return {
    listStudents: asyncHandler(async (req, res) => {
      const result = await service.listStudents(req.query.department);
      res.status(200).json(result);
    }),

    upsertStudent: asyncHandler(async (req, res) => {
      const result = await service.upsertStudent(req.body);
      res.status(201).json(result);
    }),

    bulkImportStudents: asyncHandler(async (req, res) => {
      const result = await service.bulkImportStudents(req.body?.students);
      res.status(200).json(result);
    }),

    clearAllStudents: asyncHandler(async (_req, res) => {
      const result = await service.clearAllStudents();
      res.status(200).json(result);
    }),

    deleteStudent: asyncHandler(async (req, res) => {
      const result = await service.deleteStudent(req.params.rollNumber);
      res.status(200).json(result);
    })
  };
}
