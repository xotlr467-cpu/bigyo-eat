// POST /price-compare (고객 미리보기), /admin/platforms·listings·menu-prices·guarantees (관리자)
import { Router } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { ah } from '../../utils/async-handler.js';
import { idParam } from '../../utils/validate.js';
import * as service from './pricing.service.js';

const router = Router();

router.post('/price-compare', requireRole('customer'), ah(async (req, res) => res.json(await service.preview(req.body))));

const admin = requireRole('admin');

router.get('/admin/platforms', admin, ah(async (_req, res) => res.json(await service.listPlatforms())));
router.post('/admin/platforms', admin, ah(async (req, res) => res.status(201).json(await service.createPlatform(req.body))));
router.patch('/admin/platforms/:id', admin, ah(async (req, res) => res.json(await service.updatePlatform(idParam(req), req.body))));
router.delete('/admin/platforms/:id', admin, ah(async (req, res) => {
  await service.deletePlatform(idParam(req));
  res.status(204).end();
}));

router.get('/admin/platforms/:id/listings', admin, ah(async (req, res) => res.json(await service.listListings(idParam(req)))));
router.put('/admin/platforms/:id/listings', admin, ah(async (req, res) => res.json(await service.upsertListing(idParam(req), req.body))));
router.delete('/admin/platforms/:id/listings/:restaurantId', admin, ah(async (req, res) => {
  await service.deleteListing(idParam(req), idParam(req, 'restaurantId'));
  res.status(204).end();
}));

router.get('/admin/menu-prices', admin, ah(async (req, res) => res.json(await service.listMenuPrices(req.query.restaurant_id))));
router.put('/admin/menu-prices', admin, ah(async (req, res) => res.json(await service.upsertMenuPrice(req.body))));
router.delete('/admin/menu-prices/:menuId/:platformId', admin, ah(async (req, res) => {
  await service.deleteMenuPrice(idParam(req, 'menuId'), idParam(req, 'platformId'));
  res.status(204).end();
}));

router.get('/admin/guarantees', admin, ah(async (_req, res) => res.json(await service.listGuarantees())));

export default router;
