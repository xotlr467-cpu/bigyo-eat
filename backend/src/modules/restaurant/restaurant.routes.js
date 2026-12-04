// 공개: GET /restaurants, /restaurants/:id, /restaurants/:id/reviews
// 점주: /owner/restaurants, /owner/restaurants/:id/menus (multipart, 필드명 image)
import { Router } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { imageUpload, uploadedPath } from '../../middlewares/upload.js';
import { ah } from '../../utils/async-handler.js';
import { idParam } from '../../utils/validate.js';
import * as service from './restaurant.service.js';

const router = Router();

router.get('/restaurants', ah(async (req, res) => res.json(await service.listRestaurants(req.query))));
router.get('/restaurants/:id', ah(async (req, res) => res.json(await service.getRestaurant(idParam(req)))));
router.get('/restaurants/:id/reviews', ah(async (req, res) => res.json(await service.listReviews(idParam(req)))));

const ownerOnly = requireRole('owner');

router.get('/owner/restaurants', ownerOnly, ah(async (req, res) => {
  res.json(await service.listOwnerRestaurants(req.user.id));
}));

router.post('/owner/restaurants', ownerOnly, imageUpload, ah(async (req, res) => {
  res.status(201).json(await service.createRestaurant(req.user.id, req.body, uploadedPath(req.file)));
}));

router.patch('/owner/restaurants/:id', ownerOnly, imageUpload, ah(async (req, res) => {
  res.json(await service.updateRestaurant(req.user.id, idParam(req), req.body, uploadedPath(req.file)));
}));

router.post('/owner/restaurants/:id/menus', ownerOnly, imageUpload, ah(async (req, res) => {
  res.status(201).json(await service.createMenu(req.user.id, idParam(req), req.body, uploadedPath(req.file)));
}));

router.patch('/owner/restaurants/:id/menus/:menuId', ownerOnly, imageUpload, ah(async (req, res) => {
  res.json(await service.updateMenu(req.user.id, idParam(req), idParam(req, 'menuId'), req.body, uploadedPath(req.file)));
}));

router.delete('/owner/restaurants/:id/menus/:menuId', ownerOnly, ah(async (req, res) => {
  await service.deleteMenu(req.user.id, idParam(req), idParam(req, 'menuId'));
  res.status(204).end();
}));

export default router;
