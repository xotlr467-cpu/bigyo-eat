// Express 4에서 async 핸들러 오류를 에러 미들웨어로 전달
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
