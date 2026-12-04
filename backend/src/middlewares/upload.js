// 이미지 업로드 (backend/uploads 로컬 저장, DB에는 /uploads/파일명 경로만 — SPEC §12)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config/index.js';
import { badRequest } from '../utils/http-error.js';

fs.mkdirSync(config.uploadDir, { recursive: true });

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp' };

const storage = multer.diskStorage({
  destination: config.uploadDir,
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT[file.mimetype]}`),
});

export const imageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (EXT[file.mimetype]) cb(null, true);
    else cb(badRequest('이미지는 JPG, PNG, GIF, WEBP 형식만 올릴 수 있습니다'));
  },
}).single('image');

export const uploadedPath = (file) => (file ? `/uploads/${file.filename}` : undefined);

/** 교체·실패 시 기존 업로드 파일 정리 (실패해도 무시) */
export function removeUpload(imagePath) {
  if (!imagePath || !imagePath.startsWith('/uploads/')) return;
  const target = path.join(config.uploadDir, path.basename(imagePath));
  fs.promises.unlink(target).catch(() => {});
}
