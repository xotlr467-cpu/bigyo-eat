import * as healthModel from '../models/healthModel.js';

export async function checkHealth() {
  try {
    await healthModel.ping();
    return { server: true, db: true };
  } catch (err) {
    // localhost 연결 실패는 message가 비어 있을 수 있어 code도 출력한다.
    console.error('DB 확인 실패:', err.code ?? '', err.message);
    return { server: true, db: false };
  }
}
