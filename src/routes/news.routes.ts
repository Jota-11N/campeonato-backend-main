// src/routes/news.routes.ts - VERSIÓN CORREGIDA
import { Router } from 'express';
import { newsController } from '../controllers/news.controller';
import { adminRoutes, publicRoutes, userRoutes } from '../middleware/auth';

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
// Cualquiera puede ver noticias

router.get('/tournaments/:tournamentId/news', ...publicRoutes(), newsController.getTournamentNews);
router.get('/news/:id', ...publicRoutes(), newsController.getNewsById);

// ==================== RUTAS PARA BACK OFFICE ====================
// Solo administradores - Panel de control

router.get('/news', ...adminRoutes(), newsController.getAllNews); // TODAS las noticias
router.get('/news/stats', ...adminRoutes(), newsController.getNewsStats); // Estadísticas
router.post('/news', ...adminRoutes(), newsController.createNewsFromAdmin); // Crear desde Back Office

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Solo administradores pueden crear, actualizar y eliminar noticias

router.post('/tournaments/:tournamentId/news', ...adminRoutes(), newsController.createNews);
router.patch('/news/:id', ...adminRoutes(), newsController.updateNews);
router.delete('/news/:id', ...adminRoutes(), newsController.deleteNews);

// ==================== RUTAS PARA USUARIOS (OPCIONALES - FUTURO) ====================
// Descomentar cuando quieras que usuarios puedan interactuar con noticias

// router.post('/news/:id/like', ...userRoutes(), newsController.likeNews);
// router.post('/news/:id/comment', ...userRoutes(), newsController.addComment);

export default router;