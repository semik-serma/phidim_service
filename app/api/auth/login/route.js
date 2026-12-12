import { fetchDjangoApi } from "../../../../lib/djangoApi.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const responseHeaders = { "Cache-Control": "no-store" };

export async function POST(request) {
  let credentials;
  try {
    credentials = await request.json();
  } catch {
    return Response.json({ detail: "Invalid login request." }, { status: 400, headers: responseHeaders });
  }
  if (typeof credentials?.email !== "string" || typeof credentials?.password !== "string") {
    return Response.json({ detail: "Email and password are required." }, { status: 400, headers: responseHeaders });
  }

  try {
    const upstream = await fetchDjangoApi("/login/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: credentials.email, password: credentials.password }),
      cache: "no-store",
      redirect: "error",
      signal: request.signal,
    }, { timeout: 10000 });
    const data = await upstream.json();
    return Response.json(data, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json(
      { detail: "Could not reach the login backend. Check the Django server and its URL configuration." },
      { status: 502, headers: responseHeaders },
    );
  }
}
