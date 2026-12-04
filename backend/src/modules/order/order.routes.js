// 고객: POST /orders, GET /orders, GET /orders/:id, POST /orders/:id/review
// 점주: GET /owner/orders, POST /owner/orders/:id/{accept|reject|cooked}
import { Router } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { ah } from '../../utils/async-handler.js';
import { idParam } from '../../utils/validate.js';
import * as service from './order.service.js';

const router = Router();
const customer = requireRole('customer');
const owner = requireRole('owner');

router.post('/orders', customer, ah(async (req, res) => {
  const { created, order } = await service.createOrder(req.user.id, req.body);
  res.status(created ? 201 : 200).json({ created, order });
}));
router.get('/orders', customer, ah(async (req, res) => res.json(await service.listCustomerOrders(req.user.id))));
router.get('/orders/:id', customer, ah(async (req, res) => res.json(await service.getCustomerOrder(req.user.id, idParam(req)))));
router.post('/orders/:id/review', customer, ah(async (req, res) => {
  res.status(201).json(await service.createReview(req.user.id, idParam(req), req.body));
}));

router.get('/owner/orders', owner, ah(async (req, res) => res.json(await service.listOwnerOrders(req.user.id, req.query))));
router.post('/owner/orders/:id/accept', owner, ah(async (req, res) => res.json(await service.acceptOrder(req.user.id, idParam(req)))));
router.post('/owner/orders/:id/reject', owner, ah(async (req, res) => res.json(await service.rejectOrder(req.user.id, idParam(req), req.body))));
router.post('/owner/orders/:id/cooked', owner, ah(async (req, res) => res.json(await service.markCooked(req.user.id, idParam(req)))));

export default router;
