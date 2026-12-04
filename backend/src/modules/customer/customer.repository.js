// 내 정보·배송지 SQL
import { query } from '../../db/pool.js';

const PROFILE_SQL = {
  customer: 'SELECT customer_id AS id, name, phone, email FROM customers WHERE customer_id = $1',
  owner: 'SELECT owner_id AS id, name, phone, business_registration_number FROM owners WHERE owner_id = $1',
  rider: 'SELECT rider_id AS id, name, phone, transport_mode, status FROM riders WHERE rider_id = $1',
};

export async function findProfile(role, id) {
  const { rows } = await query(PROFILE_SQL[role], [id]);
  return rows[0];
}

const UPDATABLE = {
  customer: { table: 'customers', key: 'customer_id', cols: ['name', 'phone'] },
  owner: { table: 'owners', key: 'owner_id', cols: ['name', 'phone'] },
  rider: { table: 'riders', key: 'rider_id', cols: ['name', 'phone', 'transport_mode', 'status'] },
};

export async function updateProfile(role, id, fields) {
  const meta = UPDATABLE[role];
  const entries = Object.entries(fields).filter(([k, v]) => meta.cols.includes(k) && v !== undefined);
  if (entries.length) {
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    await query(`UPDATE ${meta.table} SET ${sets} WHERE ${meta.key} = $1`, [id, ...entries.map(([, v]) => v)]);
  }
  return findProfile(role, id);
}

const ADDRESS_COLS = 'address_id, customer_id, address, address_detail, recipient_phone';

export async function listAddresses(customerId) {
  const { rows } = await query(
    `SELECT ${ADDRESS_COLS},
       EXISTS (SELECT 1 FROM orders o WHERE o.address_id = a.address_id) AS used_in_orders
     FROM addresses a WHERE customer_id = $1 ORDER BY address_id`,
    [customerId],
  );
  return rows;
}

export async function findAddress(addressId) {
  const { rows } = await query(`SELECT ${ADDRESS_COLS} FROM addresses WHERE address_id = $1`, [addressId]);
  return rows[0];
}

export async function insertAddress(customerId, a) {
  const { rows } = await query(
    `INSERT INTO addresses (customer_id, address, address_detail, recipient_phone) VALUES ($1, $2, $3, $4)
     RETURNING ${ADDRESS_COLS}`,
    [customerId, a.address, a.address_detail, a.recipient_phone],
  );
  return rows[0];
}

export async function updateAddress(addressId, a) {
  const { rows } = await query(
    `UPDATE addresses SET address = $2, address_detail = $3, recipient_phone = $4 WHERE address_id = $1
     RETURNING ${ADDRESS_COLS}`,
    [addressId, a.address, a.address_detail, a.recipient_phone],
  );
  return rows[0];
}

export async function isAddressReferenced(addressId) {
  const { rows } = await query('SELECT EXISTS (SELECT 1 FROM orders WHERE address_id = $1) AS used', [addressId]);
  return rows[0].used;
}

export async function deleteAddress(addressId) {
  await query('DELETE FROM addresses WHERE address_id = $1', [addressId]);
}
