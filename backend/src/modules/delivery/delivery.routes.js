// 라이더: /rider/deliveries/available, /rider/deliveries/mine, POST /rider/deliveries/:id/{accept|pickup|complete},
//         PUT /rider/deliveries/:id/location
// 고객:   GET /orders/:id/delivery, GET /orders/:id/delivery/location
import { Router } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { ah } from '../../utils/async-handler.js';
import { idParam } from '../../utils/validate.js';
import * as service from './delivery.service.js';

const router = Router();
const rider = requireRole('rider');
const customer = requireRole('customer');

router.get('/rider/deliveries/available', rider, ah(async (_req, res) => res.json(await service.listAvailable())));
router.get('/rider/deliveries/mine', rider, ah(async (req, res) => res.json(await service.listMine(req.user.id))));
router.post('/rider/deliveries/:id/accept', rider, ah(async (req, res) => res.json(await service.acceptDelivery(req.user.id, idParam(req)))));
router.post('/rider/deliveries/:id/pickup', rider, ah(async (req, res) => res.json(await service.pickup(req.user.id, idParam(req)))));
router.post('/rider/deliveries/:id/complete', rider, ah(async (req, res) => res.json(await service.complete(req.user.id, idParam(req)))));
router.put('/rider/deliveries/:id/location', rider, ah(async (req, res) => {
  res.json(await service.updateLocation(req.user.id, idParam(req), req.body));
}));

router.get('/orders/:id/delivery', customer, ah(async (req, res) => res.json(await service.getOrderDelivery(req.user.id, idParam(req)))));
router.get('/orders/:id/delivery/location', customer, ah(async (req, res) => {
  res.json(await service.getOrderLocation(req.user.id, idParam(req)));
}));

export default router;
