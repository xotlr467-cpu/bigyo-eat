// GET·PATCH /me, /me/addresses CRUD
import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { ah } from '../../utils/async-handler.js';
import { forbidden } from '../../utils/http-error.js';
import { idParam } from '../../utils/validate.js';
import * as service from './customer.service.js';

const router = Router();

router.get('/me', authenticate, ah(async (req, res) => res.json(await service.getMe(req.user))));

router.patch('/me', authenticate, ah(async (req, res) => {
  if (req.user.role === 'admin') throw forbidden('관리자 계정은 환경변수로 관리합니다');
  res.json(await service.updateMe(req.user, req.body));
}));

const customerOnly = requireRole('customer');

router.get('/me/addresses', customerOnly, ah(async (req, res) => res.json(await service.listAddresses(req.user.id))));

router.post('/me/addresses', customerOnly, ah(async (req, res) => {
  res.status(201).json(await service.createAddress(req.user.id, req.body));
}));

router.patch('/me/addresses/:id', customerOnly, ah(async (req, res) => {
  res.json(await service.updateAddress(req.user.id, idParam(req), req.body));
}));

router.delete('/me/addresses/:id', customerOnly, ah(async (req, res) => {
  await service.deleteAddress(req.user.id, idParam(req));
  res.status(204).end();
}));

export default router;
