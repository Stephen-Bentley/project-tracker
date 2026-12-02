# HTTPS on the homeserver

The tracker publishes its internal HTTP frontend on loopback. Run a TLS reverse proxy on the same Linux host to serve the app at `https://<LAN IP>:7448/`. The previous HTTPS address on port 443 redirects to port 7448. Login and API requests use the same HTTPS origin, so the browser can store and send the Secure session cookie.

1. In a directory on the homeserver, copy this directory’s `compose.yaml` and `nginx.conf.template`.
2. Place the server certificate (plus intermediates if required) at `tls/tracker.crt` and the corresponding private key at `tls/tracker.key`. The certificate must match the LAN IP. Keep the key readable only by the owner and keep the private CA signing key off the homeserver.
3. Set `TRACKER_LAN_IP` in the proxy directory’s `.env`. Set `TRACKER_HTTP_PORT` if the tracker uses a host port other than 7448.
4. Run `docker compose --project-name project-tracker-https up -d --wait` in that directory. Configure each browser device to trust the certificate issuer before opening the HTTPS address.

For existing deployments, set `FRONTEND_HOST_PORT=127.0.0.1:7448` and `CORS_ORIGINS=https://<LAN IP>:7448` in the tracker deployment environment before the next rollout. The loopback address keeps the HTTP service available to the proxy while the LAN address serves HTTPS on the same port. Sign in once at the port 7448 address if you previously signed in on port 443.

The proxy is a separate Compose project so it stays up during application deploys. Replace the server certificate before it expires and restart the proxy. The loopback listener remains available to host-local tooling.
