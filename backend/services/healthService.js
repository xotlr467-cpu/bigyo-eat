import * as healthModel from '../models/healthModel.js';

export async function checkHealth() {
  try {
    await healthModel.ping();
    return { server: true, db: true };
  } catch (err) {
    console.error('DB 확인 실패:', err.message);
    return { server: true, db: false };
  }
}
