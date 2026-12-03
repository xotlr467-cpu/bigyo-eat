import pool from '../db/pool.js';

export async function ping() {
  await pool.query('SELECT 1');
}
