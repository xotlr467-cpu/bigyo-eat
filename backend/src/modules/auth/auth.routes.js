// POST /auth/{customer|owner|rider}/signup, POST /auth/{customer|owner|rider|admin}/login
import { Router } from 'express';
import { ah } from '../../utils/async-handler.js';
import { notFound } from '../../utils/http-error.js';
import * as service from './auth.service.js';

const router = Router();
const SIGNUP_ROLES = ['customer', 'owner', 'rider'];
const LOGIN_ROLES = [...SIGNUP_ROLES, 'admin'];

router.post('/auth/:role/signup', ah(async (req, res) => {
  if (!SIGNUP_ROLES.includes(req.params.role)) throw notFound();
  res.status(201).json(await service.signup(req.params.role, req.body));
}));

router.post('/auth/:role/login', ah(async (req, res) => {
  if (!LOGIN_ROLES.includes(req.params.role)) throw notFound();
  res.json(await service.login(req.params.role, req.body));
}));

export default router;
