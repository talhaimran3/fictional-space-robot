import express from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { resolveTenant } from '../middleware/resolveTenantMidlleware.js';
import { getMembers, getTeamOverview } from '../controllers/membersController.js';

const router = express.Router();




router.get('/all', authenticateToken, resolveTenant, getMembers)
router.get('/team', authenticateToken, getTeamOverview)



export default router;