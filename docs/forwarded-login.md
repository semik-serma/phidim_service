# Login through a forwarded port

Password login uses `/api/auth/login` on the frontend origin. Next.js sends the
request to Django's `/login/` endpoint from the development computer. This works
with both `http://localhost:3000` and the HTTPS URL for forwarded port 3000.

1. Set `NEXT_PUBLIC_DJANGO_API_URL` to the hosted Django origin. Set
   `DJANGO_API_URL` if Next.js needs a different server-side address.
   `DJANGO_LOCAL_API_URL` enables an optional development fallback.
2. Restart `npm run dev` after changing environment variables.
3. Forward port 3000 and open its HTTPS URL. Port 8000 does not need forwarding
   for password login, and Django does not need to allow the tunnel origin via
   CORS for this server-to-server request.

If login returns 502, check that Django is reachable from the Next.js server and
that its allowed hosts include the hostname in `DJANGO_API_URL`.

All Django service requests (bookings, technicians, comments, articles,
categories and announcements) use `/api/django/*`. Backend images from Django
use that proxy as well. Pagination URLs are validated by the service and then
sent through the proxy.

Registration uses the same-origin `/api/django/user/register/` proxy. Next.js
forwards it to Django's `/user/register/` endpoint.

Legacy chat/admin requests use `/api/backend/api/*`. They default to the
configured Django origin. Set `BACKEND_API_URL` or `NEXT_PUBLIC_BACKEND_URL`
when running those endpoints on a separate backend.

Weather uses `/api/weather`. Socket.IO uses `/api/realtime` with HTTP polling;
set `SOCKET_BACKEND_URL` to its upstream and restart Next.js after changing it.
Existing public backend URL settings remain supported as configuration fallbacks.

Legacy call signaling and Socket.IO are disabled by default. This prevents
background `/api/backend/api/calls/signal` polling and `/api/realtime` connection
attempts when these separate services are unavailable. Local browser call events
still work; cross-device calls require the signaling service.

To restore server signaling, renew the upstream TLS certificate (including its
certificate chain), configure `BACKEND_API_URL`, and set
`NEXT_PUBLIC_ENABLE_CALL_SIGNALING=true`. For Socket.IO, configure
`SOCKET_BACKEND_URL` and set `NEXT_PUBLIC_ENABLE_SOCKET_IO=true`. Restart the dev
server or rebuild the deployment after changing these public flags. An expired
certificate must be fixed on the backend host; TLS verification remains enabled.

Google OAuth exchanges already run server-side. To use Google sign-in through a
tunnel, its exact callback URL must still be registered with Google and set in
`GOOGLE_CALLBACK_URL`.
