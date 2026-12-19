import { getStore } from '@netlify/blobs';

const STORE_NAME = 'mi-emprendimiento-catalog';
const KEY = 'products.json';
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};
const json = (statusCode, body) => new Response(JSON.stringify(body), { status: statusCode, headers });
const authorized = request => {
  const secret = Netlify.env.get('CATALOG_ADMIN_TOKEN');
  return Boolean(secret && request.headers.get('authorization') === `Bearer ${secret}`);
};

export default async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'GET' && request.method !== 'POST') return json(405, { error: 'Método no permitido' });
  const store = getStore(STORE_NAME);
  if (request.method === 'GET') {
    const admin = new URL(request.url).searchParams.get('admin') === '1';
    if (admin && !authorized(request)) return json(401, { error: 'No autorizado' });
    const data = await store.get(KEY, { type: 'json' }) || { products: [] };
    const products = Array.isArray(data.products) ? data.products : [];
    if (admin) return json(200, { products });
    // Nunca enviar costos ni otros datos privados al catálogo público.
    return json(200, { products: products.filter(p => Number(p.stock) > 0).map(p => ({
      id: String(p.id), name: String(p.name || ''), price: Number(p.price) || 0,
      stock: Number(p.stock) || 0, image: typeof p.image === 'string' ? p.image : ''
    })) });
  }
  if (!authorized(request)) return json(401, { error: 'No autorizado' });
  let body;
  try { body = await request.json(); } catch { return json(400, { error: 'JSON inválido' }); }
  if (!body || !Array.isArray(body.products)) return json(400, { error: 'Falta la lista de productos' });
  if (body.products.length > 500) return json(413, { error: 'Demasiados productos' });
  const products = body.products.map(p => ({
    id: String(p.id ?? ''), name: String(p.name ?? '').slice(0, 160),
    price: Math.max(0, Number(p.price) || 0), cost: Math.max(0, Number(p.cost) || 0),
    stock: Math.max(0, Number(p.stock) || 0), image: typeof p.image === 'string' ? p.image : ''
  }));
  await store.setJSON(KEY, { products, updatedAt: new Date().toISOString() });
  return json(200, { ok: true, count: products.length });
};
