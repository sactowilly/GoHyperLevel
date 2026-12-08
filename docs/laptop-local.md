# Run HyperLevel locally on Windows

This guide runs a disposable, fictional demo on your laptop. It does not publish the app or use port 4700, which remains available for the later Coolify deployment.

## Requirements

- Windows with PowerShell
- Git
- Node.js 22.13 or later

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
