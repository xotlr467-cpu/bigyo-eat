// 업무 오류 → HTTP 응답 변환용 예외
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = '로그인이 필요합니다') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = '권한이 없습니다') => new HttpError(403, 'FORBIDDEN', message);
export const notFound = (message = '대상을 찾을 수 없습니다') => new HttpError(404, 'NOT_FOUND', message);
export const conflict = (message, code = 'CONFLICT', details) => new HttpError(409, code, message, details);
