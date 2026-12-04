// 회원 테이블 SQL
import { query } from '../../db/pool.js';

export async function insertCustomer({ name, passwordHash, phone, email }) {
  const { rows } = await query(
    `INSERT INTO customers (name, password_hash, phone, email) VALUES ($1, $2, $3, $4)
     RETURNING customer_id AS id, name, phone, email`,
    [name, passwordHash, phone, email],
  );
  return rows[0];
}

export async function insertOwner({ name, passwordHash, phone, brn }) {
  const { rows } = await query(
    `INSERT INTO owners (name, password_hash, phone, business_registration_number) VALUES ($1, $2, $3, $4)
     RETURNING owner_id AS id, name, phone, business_registration_number`,
    [name, passwordHash, phone, brn],
  );
  return rows[0];
}

export async function insertRider({ name, passwordHash, phone, transportMode }) {
  const { rows } = await query(
    `INSERT INTO riders (name, password_hash, phone, transport_mode) VALUES ($1, $2, $3, $4)
     RETURNING rider_id AS id, name, phone, transport_mode, status`,
    [name, passwordHash, phone, transportMode],
  );
  return rows[0];
}

export async function findCustomerByEmail(email) {
  const { rows } = await query('SELECT customer_id AS id, name, password_hash FROM customers WHERE email = $1', [email]);
  return rows[0];
}

export async function findOwnerByBrn(brn) {
  const { rows } = await query(
    'SELECT owner_id AS id, name, password_hash FROM owners WHERE business_registration_number = $1',
    [brn],
  );
  return rows[0];
}

export async function findRiderByPhone(phone) {
  const { rows } = await query('SELECT rider_id AS id, name, password_hash FROM riders WHERE phone = $1', [phone]);
  return rows[0];
}
