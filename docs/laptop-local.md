# Run HyperLevel locally on Windows

This guide runs a disposable, fictional demo on your laptop. It does not publish the app or use port 4700, which remains available for the later Coolify deployment.

## Requirements

- Windows with PowerShell
- Git
- Node.js 22.13 or later
- Docker Desktop (for the container install below)

## Local Docker demo

The laptop demo currently runs from the repository Dockerfile at [http://127.0.0.1:4703](http://127.0.0.1:4703). It is bound to localhost, so it is not public. Sign in with `demo@example.com` / `demo1234`. The demo uses fictional records and logs outbound messages and payment actions instead of sending them.

To rebuild it after code changes while keeping the demo database, run these commands in PowerShell from the repository folder:

```powershell
docker build -t gohyperlevel-laptop:english .
docker stop gohyperlevel-laptop-demo
docker rm gohyperlevel-laptop-demo
docker run -d --name gohyperlevel-laptop-demo --restart unless-stopped -p 127.0.0.1:4703:4700 -e PGHL_BASE_URL=http://127.0.0.1:4703 -v gohyperlevel-laptop-demo-data-20261208:/data gohyperlevel-laptop:english
```

Check [http://127.0.0.1:4703/healthz](http://127.0.0.1:4703/healthz); the container also reports its health to Docker. The named volume preserves the fictional demo data across image rebuilds. To start over, remove that volume only after stopping and removing the demo container.

## First run

Open PowerShell in the repository folder and build the app:

```powershell
node --run build
```

Create the demo database once:

```powershell
node --run demo:seed -- --data-dir ./data/laptop-demo
```

The seed command only accepts a new or empty data folder. It creates fictional contacts, appointments, invoices, conversations, and other records. The demo login is `demo@example.com` / `demo1234`.

## Start the app

In PowerShell, set the local address and start the production build:

```powershell
$env:PGHL_DATA_DIR = "$PWD\data\laptop-demo"
$env:PGHL_BASE_URL = "http://127.0.0.1:4701"
$env:PORT = "4701"
node --run start
```

Open [http://127.0.0.1:4701](http://127.0.0.1:4701). Check [http://127.0.0.1:4701/healthz](http://127.0.0.1:4701/healthz) for the health response. Press **Ctrl+C** in PowerShell to stop the app.

The database stays in `data/laptop-demo` between restarts. Rebuild after code changes, then restart the app. To start with a clean demo later, remove that demo folder and run the seed command again; this does not affect any other app data.

## Review safety

Use only the fictional demo records. The seeded app displays a demo notice and logs outbound messages and payment actions instead of sending them. Do not connect real provider credentials to this test instance.
