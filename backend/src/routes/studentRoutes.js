import { Router } from 'express';
import { createStudentController } from '../controllers/studentController.js';

export function createStudentRouter(studentService) {
  const router = Router();
  const controller = createStudentController(studentService);

  router.get('/', controller.listStudents);
  router.post('/', controller.upsertStudent);
  router.post('/bulk', controller.bulkImportStudents);
  router.delete('/', controller.clearAllStudents);
  router.delete('/:rollNumber', controller.deleteStudent);

  return router;
}
