# Deploy GoHyperLevel on Oracle Cloud ARM64 with Coolify

This guide starts with a fresh installation on an Oracle Cloud Ampere server already connected to Coolify. The app builds from the fork's repository Dockerfile and stores its SQLite database, uploads, and keys in `/data`.

## Check the server and domain

1. In Coolify, verify that the Oracle server is reachable and that its proxy is running. On the Oracle server, `uname -m` should report `aarch64`. If the server still needs connecting, follow Coolify's Oracle Cloud notes. [Add a Coolify server](https://coolify.io/docs/core/infrastructure/servers/add-server#oracle-cloud-free-arm-notes)
2. Point an `A` record for your app hostname, for example `crm.example.com`, at the Oracle server's public IPv4 address. Add an `AAAA` record only if the server also serves IPv6. Allow inbound TCP `80` and `443` in the Oracle security list or network security group and in the server firewall. Coolify needs its existing SSH access. [Coolify DNS](https://coolify.io/docs/core/networking/dns) · [Coolify firewall](https://coolify.io/docs/core/infrastructure/servers/firewall)

## Create the application

Open the target project and environment in Coolify, select **+ New**, and choose **Public Repository**. For a private fork, use a GitHub App or deploy key with access to the fork. Select the Oracle ARM64 server and its Docker destination.

| Setting | Value |
| --- | --- |
| Repository | `https://github.com/sactowilly/GoHyperLevel` |
| Branch | `feat/english-only` to deploy the PR branch after review. Use `main` once it contains the merged changes. |
| Build Pack / Build strategy | `Dockerfile` |
| Base Directory | `/` |
| Dockerfile Location | `/Dockerfile` |
| Docker Build Stage Target | Leave blank to build the final image. |
| Build server | Keep Coolify's default deployment-server build; the Oracle ARM64 server builds the image. If you use a dedicated build server, it must also be ARM64 and its image must be available to the deployment server. |
| Ports Exposes | `4700` |
| Port Mappings | Leave blank. The Coolify proxy connects on the Docker network. |
| Auto deploy | **Manual deployments only** under **Advanced → Deployment**. |

[Coolify Dockerfile deployments](https://coolify.io/docs/applications/builds/dockerfile) · [Coolify application settings](https://coolify.io/docs/applications/configuration/general) · [Coolify automatic deployments](https://coolify.io/docs/applications/deployments/automatic-deployments)

In **Domains → Add domain**, select `https`, enter your hostname, and set **Port** to `4700`. Leave **Path** blank. The resulting public URL is `https://crm.example.com`. If your Coolify version uses a **Domains** text field, enter `https://crm.example.com:4700` there. The suffix selects the internal port. [Coolify domains and HTTPS](https://coolify.io/docs/core/networking/domains)

In **Advanced → Container**, choose **Consistent name (no rolling updates)**. Keep one app container on the volume so replacement containers open the database only after the previous container stops. Expect a brief interruption during a redeploy. [Coolify rolling updates](https://coolify.io/docs/applications/deployments/rolling-updates)

## Mount the data volume

In **Persistent Storage → Add → Volume Mount**, use a stable volume name such as `gohyperlevel-data` and set **Destination Path** to `/data`. Leave **Source Path** blank for a Docker-managed named volume. Save the mount before the first deploy. Reuse that volume for future deployments.

If you use **Directory Mount** instead, create a dedicated directory on the Oracle server. For a fresh directory, `sudo install -d -o 1000 -g 1000 -m 0750 /srv/gohyperlevel/data` sets the ownership and mode. Set the source to that directory and the destination to `/data`. The image's startup process starts as root by default, fixes ownership when the mount is owned by another user, and runs the app as UID/GID `1000:1000`. If you override the startup user to `1000:1000`, give that user read and write access to the mount before deploying. [Coolify volume mounts](https://coolify.io/docs/core/persistent-storage/storage-mounts/volume-mounts)

## Set runtime variables

In **Environment Variables**, enable runtime availability and disable build-time availability for these values. Replace the example hostname with your own. [Coolify application environment variables](https://coolify.io/docs/applications/configuration/environment-variables)

| Variable | Value |
| --- | --- |
| `PGHL_BASE_URL` | `https://crm.example.com`. Use the public HTTPS origin without `:4700` for generated links and integration callbacks. |
| `PORT` | `4700`. The image already sets this. |
| `PGHL_DATA_DIR` | `/data`. The image already sets this. |
| `PGHL_BEHIND_PROXY` | `1`. The image already sets this. It binds to `0.0.0.0` and uses the proxy's forwarded client address. |
| `PGHL_ADMIN_EMAIL` and `PGHL_ADMIN_PASSWORD` | Recommended for the first public deployment. Set both to create the first admin before browser traffic reaches the app. Use a strong password with at least eight characters. |
| `PGHL_SECRET` | Optional. Set a long random value if you manage the signing secret in Coolify. Otherwise the app generates it in `/data/secret`. Preserve the chosen secret across deployments and restores. |

Leave `PGHL_HOST` unset so the proxy-mode bind address takes effect. See the [environment variable reference](self-hosting.md) for additional configuration.

## Deploy and verify

1. Keep the dashboard **Healthcheck** disabled so Coolify uses the image's built-in `GET http://127.0.0.1:4700/healthz` probe. It runs inside the container using Node.js. [Coolify health check precedence](https://coolify.io/docs/applications/configuration/health-checks#define-the-check-with-the-application)
2. Select **Deploy**. Check that the deployment log shows a successful Dockerfile build from the expected Git commit, then verify that the container is healthy in Coolify.
3. From outside the Oracle server, check the HTTPS route:

   ```sh
   curl --fail --show-error --silent https://crm.example.com/healthz
   curl --fail --show-error --silent https://crm.example.com/api/version
   ```

   The health endpoint should return HTTP `200`, and the version endpoint should report `HyperLevel` and the app version. If the public route fails while the container is healthy, check DNS, ports `80` and `443`, and the domain's internal port in Coolify.
4. Open the HTTPS URL and sign in. If you left the admin variables unset, complete the setup form immediately from a controlled network. The first successful setup request creates the admin. When the admin exists, remove `PGHL_ADMIN_PASSWORD` and `PGHL_ADMIN_EMAIL` from the runtime settings.
5. Redeploy with the same volume and confirm that the same admin can sign in and the first sub-account still exists. Follow the [backup and restore guide](backups.md) to protect `/data`, including its keys.

GitHub's CI builds and runs the repository Dockerfile on native Linux AMD64 and ARM64 runners. It checks the image architecture, Docker health, HTTP responses, the unprivileged app process, and reuse of `/data` after replacing the container.
