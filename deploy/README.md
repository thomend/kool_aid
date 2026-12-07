# Deploying Walkable Basel

Two containers on one VM: **app** (FastAPI + built frontend, non-root, read-only filesystem, not reachable from outside) and **caddy** (HTTPS on 80/443, blocks dev endpoints, adds security headers). Tested with Ubuntu 26.04, Docker Compose v2 and Caddy 2.11.

```
Internet ──443──▶ caddy ──▶ app:8000 (internal Docker network only)
```

## What the production setup does

| Risk | Handled by |
|---|---|
| `POST /api/graph/reload` lets anyone trigger a full reload | Not registered when `KOOL_ENV=production` (set in the image); Caddy also blocks it and every non-GET request |
| `/docs`, `/openapi.json` map out the API | Disabled in production; Caddy also returns 404 |
| `/api/route` is CPU-heavy (~50–100 ms each) and can be flooded | At most `KOOL_ROUTE_CONCURRENCY` run at once, the rest get `503` |
| Route URLs contain start/end coordinates (often someone's home) | No access log in uvicorn (`--no-access-log`) or Caddy (no `log` directive). Don't add one |
| Database is a Git LFS pointer if LFS is missing | The image build fails with a clear message instead of the app failing later |
| Dev image runs as root with compilers, Jupyter, Node | Slim runtime image, only `requirements-prod.txt`, user `app`, `cap_drop: ALL`, `no-new-privileges`, read-only root fs, memory/pid limits |
| Logs fill the disk | Docker logs rotated (3 × 10 MB per container) |
| CC BY 4.0 / ODbL attribution | Map attribution credits OSM, OpenFreeMap, Stadtklimaanalyse Basel-Stadt, data.bs.ch and swisstopo |

## 1. Prepare the VM (once)

Log in as a user with sudo, **not** root.

```bash
# Updates first; Ubuntu installs security updates automatically (unattended-upgrades), check it's on:
sudo apt update && sudo apt full-upgrade -y
systemctl status unattended-upgrades --no-pager

# Docker and git from the Ubuntu archive (then unattended-upgrades also patches Docker)
sudo apt install -y docker.io docker-compose-v2 git git-lfs
sudo usermod -aG docker "$USER"   # log out and back in afterwards
```

**Firewall**: only SSH, HTTP and HTTPS.

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443        # tcp + udp (HTTP/3)
sudo ufw enable
```

> Docker writes its own iptables rules and **bypasses ufw for published ports**. That's why only Caddy publishes ports (80, 443) and the app has none. Never add `ports:` to the app service. If your cloud provider has a security group / network firewall, restrict it to 22, 80 and 443 too.

**SSH**: keys only. First make sure your key login works, then in `/etc/ssh/sshd_config.d/hardening.conf`:

```
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
```

```bash
sudo sshd -t && sudo systemctl reload ssh     # keep your current session open until a new login works
sudo apt install -y fail2ban                  # optional, bans IPs that brute-force SSH
```

## 2. Get the code

The app only needs `data/basel.duckdb` from Git LFS (27 MB), not the rasters and terrain tiles.

```bash
git lfs install
GIT_LFS_SKIP_SMUDGE=1 git clone <repo-url> kool_aid
cd kool_aid
git lfs pull --include data/basel.duckdb
ls -lh data/basel.duckdb    # must be ~27 MB, not ~130 bytes
```

## 3. Configure and start

```bash
cp deploy/.env.example deploy/.env
nano deploy/.env            # SITE_ADDRESS = the VM's public IP
docker compose -f deploy/compose.yaml up -d --build
docker compose -f deploy/compose.yaml ps          # app should be "healthy"
docker compose -f deploy/compose.yaml logs caddy  # look for "certificate obtained successfully"
```

Open `https://<your-ip>`.

### HTTPS without a domain

`TLS_MODE=ip` gets a Let's Encrypt certificate for the bare IP address. These certificates last ~6 days; Caddy renews them automatically, so nothing to do as long as ports 80 and 443 are reachable from the internet (Let's Encrypt validates through them).

If Caddy's log shows the certificate can't be issued, set `TLS_MODE=internal` and restart: HTTPS then works with Caddy's own certificate, but browsers show a warning. Better long term: point a (sub)domain at the IP, then `SITE_ADDRESS=yourdomain.ch` and `TLS_MODE=domain`.

## 4. Check it

```bash
IP=<your-ip>
curl -s -o /dev/null -w "%{http_code}\n" https://$IP/api/graph/meta            # 200
curl -s -o /dev/null -w "%{http_code}\n" https://$IP/docs                      # 404
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://$IP/api/graph/reload  # 405
curl -s -o /dev/null -w "%{http_code}\n" --max-time 3 http://$IP:8000/         # 000 (not reachable)
```

## Updating

```bash
cd kool_aid
git pull && git lfs pull --include data/basel.duckdb
docker compose -f deploy/compose.yaml pull          # newer Caddy
docker compose -f deploy/compose.yaml up -d --build # rebuilds the app with the new code/data
docker image prune -f
```

A restart is also how you reload data in production (the reload endpoint is dev-only). Startup takes ~30 s while the 24 cost-space layouts are built.

Python dependencies for the image live in `requirements-prod.in`; recompile with `uv pip compile requirements-prod.in -c requirements.txt -o requirements-prod.txt` so versions match the dev environment. Update both now and then (security fixes), rebuild and redeploy.

## Monitoring

- **Uptime**: an external check on `https://<your-ip>/api/graph/meta` (e.g. UptimeRobot, Uptime Kuma on another machine). Docker restarts crashed containers itself (`restart: always`, healthcheck).
- **Disk**: `df -h /` now and then; `docker system df` shows image/build cache, `docker system prune` frees it.
- **Memory**: the app uses ~400 MB (`docker stats`). `APP_MEM_LIMIT` in `.env` caps it.

## Privacy

- The server keeps no access logs, so no route coordinates or IPs are stored. Keep it that way: don't add `log` to the Caddyfile or remove `--no-access-log`.
- Visitors' browsers load map tiles from OpenFreeMap (`tiles.openfreemap.org`), which sees their IP. Mention this in a short privacy notice if the app is promoted publicly.

## Tuning

- `KOOL_ROUTE_CONCURRENCY` (default 4): how many route computations may be in progress at once. They share one CPU core (Python's GIL), so a higher number doesn't add throughput, it only lets more requests wait; lower it if routes get slow under load.
- One uvicorn worker is deliberate: each worker loads its own copy of the graph and rebuilds all layouts. Only add workers (in `deploy/Dockerfile`) if the VM has spare cores and RAM and the app is busy.

## After a reboot

Both containers have `restart: always`, so they start again on their own once Docker runs. Ubuntu's `docker.io` package starts Docker at boot; check with `systemctl is-enabled docker` (should say `enabled`). After a reboot the site is back in ~30 s (Caddy may answer 502 for a few seconds while the app builds its layouts).

## Podman

The same files work with `podman compose` (Podman 5, as in Ubuntu 26.04). Run the same commands with `podman` in place of `docker`. Differences:

- **Start after reboot**: Podman has no daemon, so `restart: always` alone doesn't survive a reboot. Enable the service that restarts those containers at boot:
  - rootful (`sudo podman ...`): `sudo systemctl enable podman-restart.service`
  - rootless: `systemctl --user enable podman-restart.service` and `sudo loginctl enable-linger $USER` (so your user's services run without you being logged in)
- **Ports 80/443 when rootless**: normal users can't bind ports below 1024. Allow it once:
  ```bash
  echo 'net.ipv4.ip_unprivileged_port_start=80' | sudo tee /etc/sysctl.d/90-unprivileged-ports.conf
  sudo sysctl --system
  ```
- **Startup order**: older `podman-compose` versions ignore "wait until the app is healthy", so Caddy may start first and answer 502 for ~30 s. Harmless.
- **Firewall**: the same rule applies, only Caddy publishes ports.
