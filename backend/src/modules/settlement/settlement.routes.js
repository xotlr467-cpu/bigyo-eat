// 관리자: POST /admin/settlements/{restaurant|rider}, PATCH /admin/settlements/:type/:id/paid, GET /admin/settlements,
//         GET /admin/settlement-targets, GET /admin/remainders
// 본인:   GET /owner/settlements, GET /rider/settlements
import { Router } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { ah } from '../../utils/async-handler.js';
import { idParam } from '../../utils/validate.js';
import * as service from './settlement.service.js';

const router = Router();
const admin = requireRole('admin');

router.post('/admin/settlements/restaurant', admin, ah(async (req, res) => res.status(201).json(await service.createRestaurantSettlement(req.body))));
router.post('/admin/settlements/rider', admin, ah(async (req, res) => res.status(201).json(await service.createRiderSettlement(req.body))));
router.patch('/admin/settlements/:type/:id/paid', admin, ah(async (req, res) => res.json(await service.markPaid(req.params.type, idParam(req)))));
router.get('/admin/settlements', admin, ah(async (_req, res) => res.json(await service.listAll())));
router.get('/admin/settlements/restaurant/:id', admin, ah(async (req, res) => res.json(await service.getRestaurantSettlement(idParam(req)))));
router.get('/admin/settlements/rider/:id', admin, ah(async (req, res) => res.json(await service.getRiderSettlement(idParam(req)))));
router.get('/admin/settlement-targets', admin, ah(async (_req, res) => res.json(await service.targets())));
router.get('/admin/remainders', admin, ah(async (_req, res) => res.json(await service.remainders())));

router.get('/owner/settlements', requireRole('owner'), ah(async (req, res) => res.json(await service.ownerSettlements(req.user.id))));
router.get('/rider/settlements', requireRole('rider'), ah(async (req, res) => res.json(await service.riderSettlements(req.user.id))));

export default router;
