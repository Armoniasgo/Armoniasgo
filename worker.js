export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/catalog") {
      return handleCatalog(request, env);
    }
    return env.ASSETS.fetch(request);
  }
};

async function handleCatalog(request, env) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  try {
    const admin = new URL(request.url).searchParams.get("admin") === "1";
    const auth = request.headers.get("Authorization") || "";
    const authorized = Boolean(env.CATALOG_ADMIN_TOKEN) &&
      auth === `Bearer ${env.CATALOG_ADMIN_TOKEN}`;

    if (request.method === "GET") {
      if (admin && !authorized) {
        return json({ error: "No autorizado" }, 401, headers);
      }
      const raw = await env.CATALOG.get("products");
      let products = [];
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          products = Array.isArray(parsed.products) ? parsed.products : [];
        } catch {
          return json({ error: "Los datos del catálogo no son válidos" }, 500, headers);
        }
      }
      if (admin) return json({ products }, 200, headers);

      const publicProducts = products
        .filter(p => Number(p.stock) > 0)
        .map(p => ({
          id: p.id,
          name: p.name,
          price: p.price,
          stock: p.stock,
          image: p.image || ""
        }));
      return json({ products: publicProducts }, 200, headers);
    }

    if (request.method === "POST") {
      if (!authorized) return json({ error: "No autorizado" }, 401, headers);
      const body = await request.json();
      if (!body || !Array.isArray(body.products)) {
        return json({ error: "Formato de catálogo inválido" }, 400, headers);
      }
      const payload = JSON.stringify({ products: body.products });
      if (new TextEncoder().encode(payload).length > 24 * 1024 * 1024) {
        return json({ error: "El catálogo supera el límite de almacenamiento. Reducí el tamaño de las fotos." }, 413, headers);
      }
      await env.CATALOG.put("products", payload);
      return json({ ok: true }, 200, headers);
    }

    return json({ error: "Método no permitido" }, 405, headers);
  } catch (err) {
    return json({ error: "Error del servidor" }, 500, headers);
  }
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
}
