// 내 정보·배송지 업무 규칙
import { RIDER_STATUS, TRANSPORT_MODES } from '../../constants/index.js';
import { conflict, forbidden, notFound } from '../../utils/http-error.js';
import { PHONE_RE, oneOf, optString, reqString } from '../../utils/validate.js';
import * as repo from './customer.repository.js';

export async function getMe(user) {
  if (user.role === 'admin') return { role: 'admin', id: 0, name: user.name };
  const profile = await repo.findProfile(user.role, user.id);
  if (!profile) throw notFound('회원 정보를 찾을 수 없습니다');
  return { role: user.role, ...profile };
}

export async function updateMe(user, body) {
  const fields = {
    name: optString(body, 'name', '이름', { max: 30 }) ?? undefined,
    phone: body?.phone !== undefined
      ? reqString(body, 'phone', '전화번호', { max: 20, pattern: PHONE_RE, patternMsg: '전화번호 형식이 올바르지 않습니다' })
      : undefined,
  };
  if (user.role === 'rider') {
    if (body?.transport_mode !== undefined) fields.transport_mode = oneOf(body.transport_mode, TRANSPORT_MODES, '운송수단');
    if (body?.status !== undefined) fields.status = oneOf(body.status, Object.values(RIDER_STATUS), '활동상태');
  }
  const profile = await repo.updateProfile(user.role, user.id, fields);
  return { role: user.role, ...profile };
}

function addressInput(body) {
  return {
    address: reqString(body, 'address', '주소', { max: 200 }),
    address_detail: reqString(body, 'address_detail', '상세주소', { max: 100 }),
    recipient_phone: reqString(body, 'recipient_phone', '수령연락처', { max: 20, pattern: PHONE_RE, patternMsg: '수령연락처 형식이 올바르지 않습니다' }),
  };
}

async function ownedAddress(customerId, addressId) {
  const a = await repo.findAddress(addressId);
  if (!a) throw notFound('배송지를 찾을 수 없습니다');
  if (a.customer_id !== customerId) throw forbidden('본인 배송지만 관리할 수 있습니다');
  return a;
}

export const listAddresses = (customerId) => repo.listAddresses(customerId);
export const createAddress = (customerId, body) => repo.insertAddress(customerId, addressInput(body));

export async function updateAddress(customerId, addressId, body) {
  await ownedAddress(customerId, addressId);
  // 주문은 배송정보를 복사 저장하므로 수정해도 과거 주문에는 영향 없음
  return repo.updateAddress(addressId, addressInput(body));
}

export async function deleteAddress(customerId, addressId) {
  await ownedAddress(customerId, addressId);
  // SPEC §12: 주문에서 참조 중인 배송지는 삭제 불가 → 409
  if (await repo.isAddressReferenced(addressId)) {
    throw conflict('주문에 사용된 배송지는 삭제할 수 없습니다. 수정만 가능합니다.', 'ADDRESS_IN_USE');
  }
  await repo.deleteAddress(addressId);
}
