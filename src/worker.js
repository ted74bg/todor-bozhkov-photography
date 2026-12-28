
const COOKIE = "tb_admin";
const OWNER = "ted74bg";
const REPO = "todor-bozhkov-photos";
const BRANCH = "main";
const MANIFEST = "manifest.json";

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers
    }
  });

function base64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(binary);
}

function decodeBase64(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function githubHeaders(env) {
  return {
    "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
    "User-Agent": "Todor-Bozhkov-Photography/1.0"
  };
}

function githubUrl(path) {
  const safePath = path.split("/").map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${OWNER}/${REPO}/contents/${safePath}`;
}

async function githubRequest(env, path, options = {}) {
  const response = await fetch(githubUrl(path), {
    ...options,
    headers: {
      ...githubHeaders(env),
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `GitHub error ${response.status}: ${detail.slice(0, 500)}`
    );
  }

  return response.status === 204 ? null : response.json();
}

async function readGithubFile(env, path) {
  const response = await fetch(
    `${githubUrl(path)}?ref=${encodeURIComponent(BRANCH)}`,
    { headers: githubHeaders(env) }
  );

  if (response.status === 404) return null;

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `GitHub error ${response.status}: ${detail.slice(0, 500)}`
    );
  }

  const file = await response.json();

  return {
    sha: file.sha,
    content: file.content
      ? decodeBase64(file.content)
      : null
  };
}

async function writeGithubFile(env, path, bytes, message) {
  const existing = await readGithubFile(env, path);

  const body = {
    message,
    content: base64(bytes),
    branch: BRANCH
  };

  if (existing) body.sha = existing.sha;

  return githubRequest(env, path, {
    method: "PUT",
    body: JSON.stringify(body)
  });
}

async function getManifest(env) {
  const file = await readGithubFile(env, MANIFEST);

  if (!file) return [];

  if (file.content === null) {
    throw new Error("Cannot read the photo manifest.");
  }

  try {
    const items = JSON.parse(file.content);
    return Array.isArray(items) ? items : [];
  } catch {
    throw new Error("The photo manifest is invalid.");
  }
}

async function saveManifest(env, items) {
  const bytes = new TextEncoder().encode(
    JSON.stringify(items, null, 2)
  );

  await writeGithubFile(
    env,
    MANIFEST,
    bytes,
    "Update photo gallery"
  );
}

function cleanName(value) {
  return String(value || "photo")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(0, 80) || "photo";
}

function base64Url(bytes) {
  return base64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );

  return base64Url(new Uint8Array(signature));
}

async function createToken(secret) {
  const expiry = String(Date.now() + 8 * 60 * 60 * 1000);
  return `${expiry}.${await sign(expiry, secret)}`;
}

async function validSession(request, secret) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)tb_admin=([^;]+)/);

  if (!match) return false;

  const [expiry, signature] = match[1].split(".");

  if (!expiry || !signature || Number(expiry) < Date.now()) {
    return false;
  }

  return signature === await sign(expiry, secret);
}

function cookieHeader(value, maxAge) {
  return `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/login" && method === "POST") {
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
      return json({
        error: "Admin secrets are not configured in Cloudflare."
      }, 503);
    }

    const body = await request.json().catch(() => ({}));

    if (body.password !== env.ADMIN_PASSWORD) {
      return json({ error: "Incorrect password." }, 401);
    }

    const session = await createToken(env.SESSION_SECRET);

    return json(
      { ok: true },
      200,
      { "set-cookie": cookieHeader(session, 28800) }
    );
  }

  if (path === "/api/logout" && method === "POST") {
    return json(
      { ok: true },
      200,
      { "set-cookie": cookieHeader("", 0) }
    );
  }

  if (!env.GITHUB_TOKEN) {
    return json({
      error: "GitHub token is not configured in Cloudflare."
    }, 503);
  }

  if (path === "/api/photos" && method === "GET") {
    const items = await getManifest(env);

    return json(
      items.map(({ key, titleEn, titleBg }) => ({
        key,
        titleEn,
        titleBg
      })),
      200,
      { "cache-control": "public, max-age=60" }
    );
  }

  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
    return json({
      error: "Admin secrets are not configured in Cloudflare."
    }, 503);
  }

  if (!await validSession(request, env.SESSION_SECRET)) {
    return json({ error: "Please sign in again." }, 401);
  }

  if (path === "/api/photos" && method === "POST") {
    const form = await request.formData();
    const file = form.get("file");

    if (
      !file ||
      typeof file === "string" ||
      !file.type.startsWith("image/")
    ) {
      return json({ error: "Please select an image." }, 400);
    }

    if (file.size > 15 * 1024 * 1024) {
      return json({ error: "Maximum image size is 15 MB." }, 413);
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return json({ error: "Use JPG, PNG or WebP." }, 415);
    }

    const key = `${crypto.randomUUID()}-${cleanName(file.name)}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    await writeGithubFile(
      env,
      `photos/${key}`,
      bytes,
      `Add photograph ${key}`
    );

    const items = await getManifest(env);

    items.push({
      key,
      titleEn: String(form.get("titleEn") || "").slice(0, 100),
      titleBg: String(form.get("titleBg") || "").slice(0, 100)
    });

    await saveManifest(env, items);

    return json({ ok: true, key }, 201);
  }

  if (path === "/api/reorder" && method === "PUT") {
    const keys = await request.json();

    if (!Array.isArray(keys)) {
      return json({ error: "Invalid order." }, 400);
    }

    const old = await getManifest(env);

    if (
      keys.length !== old.length ||
      new Set(keys).size !== old.length ||
      keys.some(key => !old.some(photo => photo.key === key))
    ) {
      return json({ error: "Invalid photo list." }, 400);
    }

    const byKey = new Map(old.map(photo => [photo.key, photo]));

    await saveManifest(
      env,
      keys.map(key => byKey.get(key))
    );

    return json({ ok: true });
  }

  if (path.startsWith("/api/photos/") && method === "DELETE") {
    const key = decodeURIComponent(
      path.slice("/api/photos/".length)
    );

    if (!/^[a-zA-Z0-9._-]+$/.test(key)) {
      return json({ error: "Invalid photo name." }, 400);
    }

    const items = await getManifest(env);

    if (!items.some(photo => photo.key === key)) {
      return json({ error: "Photo not found." }, 404);
    }

    const file = await readGithubFile(env, `photos/${key}`);

    if (!file) {
      return json({
        error: "Photo file not found in GitHub."
      }, 404);
    }

    await githubRequest(env, `photos/${key}`, {
      method: "DELETE",
      body: JSON.stringify({
        message: `Delete photograph ${key}`,
        sha: file.sha,
        branch: BRANCH
      })
    });

    await saveManifest(
      env,
      items.filter(photo => photo.key !== key)
    );

    return json({ ok: true });
  }

  return json({ error: "Not found." }, 404);
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      // Serve sitemap.xml directly
      if (
        url.pathname === "/sitemap.xml" &&
        (request.method === "GET" || request.method === "HEAD")
      ) {
        const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://todorbozhkov.com/</loc>
  </url>
</urlset>`;

        return new Response(
          request.method === "HEAD" ? null : sitemap,
          {
            status: 200,
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=3600"
            }
          }
        );
      }

      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url);
      }

      if (url.pathname.startsWith("/media/")) {
        const key = decodeURIComponent(
          url.pathname.slice("/media/".length)
        );

        if (!/^[a-zA-Z0-9._-]+$/.test(key)) {
          return new Response("Not found", { status: 404 });
        }

        const imageUrl =
          `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/photos/${encodeURIComponent(key)}`;

        return Response.redirect(imageUrl, 302);
      }

      return env.ASSETS.fetch(request);
    } catch (error) {
      return json({
        error: error.message || "Unexpected server error."
      }, 500);
    }
  }
};
