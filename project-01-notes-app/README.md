# Project 01: Containerize a Multi-Tier Notes App

A multi-tier Notes application containerized with Docker Compose.
Frontend, backend and database run in separate containers, on separate
networks, and start with one command. Prometheus and Grafana monitoring
can be started with a Compose profile.

## Architecture

    Browser
       |
       | http://localhost:8080
       v
    frontend (Nginx) ---- frontend-net ---- backend (Node.js / 【entity-Express¦canonical_name=Express】)
                                                  |
                                                  | backend-net
                                                  v
                                             db (PostgreSQL)

    backend ---- monitoring-net ---- Prometheus ---- Grafana
                    /metrics           :9090          :3001

- Only frontend port 8080 is exposed in normal mode.
- Backend port 3000 and DB port 5432 are internal only.
- Frontend cannot reach DB directly. Backend is the only bridge.
- Prometheus scrapes backend /metrics every 15 seconds.
- Grafana dashboard is provisioned from code, not manual clicks.

## Tech Stack

| Layer      | Technology                                         |
| ---------- | -------------------------------------------------- |
| Frontend   | HTML, CSS, JavaScript, Nginx                       |
| Backend    | Node.js, 【entity-Express¦canonical_name=Express】 |
| Database   | PostgreSQL 16                                      |
| Containers | Docker, Docker Compose                             |
| Monitoring | Prometheus, Grafana                                |
| Registry   | Docker Hub abishekk20/notes-app:1.0                |

## Features

- Create, view, search and delete notes
- Note title and content stored in PostgreSQL
- Responsive dashboard UI with folder and note cards
- Healthchecks for frontend, backend and database
- Network isolation between frontend, backend and database
- Backend /metrics endpoint for Prometheus
- Grafana dashboard: backend up, requests, uptime, memory, status codes
- Named volumes for database, Prometheus and Grafana data
- Secrets in .env, never committed to 【entity-GitHub¦canonical_name=GitHub】

## Full Setup

### Step 1: Clone repository

    git clone https://github.com/Abhishekk-20/Devops-Projects.git
    cd Devops-Projects/project-01-notes-app

### Step 2: Create environment file

    cp .env.example .env
    nano .env

Set strong passwords in .env:

    POSTGRES_DB=notesdb
    POSTGRES_USER=notesuser
    POSTGRES_PASSWORD=change_me_strong_password
    GRAFANA_ADMIN_USER=admin
    GRAFANA_ADMIN_PASSWORD=change_me_grafana_password

Never commit real .env. Only commit .env.example.

![env file](Images/env.png)

### Step 3: Build and start app

    docker compose up -d --build

![build and start containers](Images/buid-and-start-conatiners.png)

### Step 4: Check services healthy

    docker compose ps

![container status](Images/status-conatiner.png)

Expected: frontend, backend, db all healthy.
Frontend 8080 exposed, backend 3000/tcp internal, db 5432/tcp internal.

### Step 5: Open app

Open http://localhost:8080 and add a note.

![notes app](Images/notesweblocal.png)

Test API:

    curl http://localhost:8080/api/notes
    curl -X POST http://localhost:8080/api/notes \
      -H "Content-Type: application/json" \
      -d '{"title":"Learn Docker","content":"Compose networks and volumes"}'
    curl http://localhost:8080/api/health

### Step 6: Verify network isolation

Frontend must not reach database directly:

    docker compose exec frontend ping -c1 db

![network isolation](Images/networkisolation.png)

Frontend is only on frontend-net, database only on backend-net.
Backend is on frontend-net, backend-net and monitoring-net.

### Step 7: Verify backend non-root

    docker compose exec backend whoami
    docker compose exec backend id

![non-root check](Images/non-rootcheck.png)

## Prometheus and Grafana Setup

Monitoring is optional. Normal mode runs 3 containers.
Monitoring mode runs 5 containers: frontend, backend, db, prometheus, grafana.

### Monitoring Step 1: Backend metrics endpoint

Backend exposes /metrics internally. It counts HTTP requests by
method, path and status, plus process uptime and memory.

    http_requests_total{method="GET",path="/api/notes",status="200"} 51
    process_uptime_seconds 644
    process_memory_bytes 73400320

Verify inside container:

    docker compose exec backend wget -qO- http://127.0.0.1:3000/metrics

### Monitoring Step 2: Prometheus config file

Create monitoring/prometheus.yml:

    global:
      scrape_interval: 15s
    scrape_configs:
      - job_name: prometheus
        static_configs:
          - targets: ["localhost:9090"]
      - job_name: notes-backend
        metrics_path: /metrics
        static_configs:
          - targets: ["backend:3000"]

Prometheus reaches backend by Docker service name backend:3000 on
monitoring-net. Backend port is not exposed to host.
YAML indentation must be exact, list items use two spaces before dash
under scrape_configs, as shown above.

### Monitoring Step 3: Grafana provisioning files

Grafana is configured from code. No manual datasource or dashboard
creation needed after clone.

    grafana/
    ├── provisioning/
    │   ├── datasources/prometheus.yml
    │   └── dashboards/dashboard.yml
    └── dashboards/
        └── notes-app.json

grafana/provisioning/datasources/prometheus.yml:

    apiVersion: 1
    datasources:
      - name: Prometheus
        uid: prometheus
        type: prometheus
        access: proxy
        url: http://prometheus:9090
        isDefault: true
        editable: true

Fixed uid prometheus is important, dashboard panels reference it.

grafana/provisioning/dashboards/dashboard.yml:

    apiVersion: 1
    providers:
      - name: default
        folder: ""
        type: file
        disableDeletion: false
        options:
          path: /var/lib/grafana/dashboards

grafana/dashboards/notes-app.json contains dashboard
Notes App Monitoring with panels:

| Panel               | PromQL                                      |
| ------------------- | ------------------------------------------- |
| Backend Up          | up{job="notes-backend"}                     |
| HTTP Requests / min | sum(rate(http_requests_total[5m]))\*60          |
| Backend Uptime      | process_uptime_seconds                      |
| Backend Memory      | process_memory_bytes                        |
| Requests by Status  | sum by (status) (rate(http_requests_total[5m])) |

Use in rate queries. gave No data because Prometheus
scrapes every 15 seconds.

### Monitoring Step 4: Compose services with profile

Prometheus and Grafana in docker-compose.yml:

    prometheus:
      image: prom/prometheus:latest
      container_name: notes-prometheus
      profiles: ["monitoring"]
      ports: ["9090:9090"]
      volumes:
        - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
        - prometheus-data:/prometheus
      networks: [monitoring-net]
      restart: unless-stopped

    grafana:
      image: grafana/grafana:latest
      container_name: notes-grafana
      profiles: ["monitoring"]
      ports: ["3001:3000"]
      environment:
        GF_SECURITY_ADMIN_USER: ${GRAFANA_ADMIN_USER:-admin}
        GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD:-admin123}
        GF_USERS_ALLOW_SIGN_UP: "false"
      volumes:
        - grafana-data:/var/lib/grafana
        - ./grafana/provisioning:/etc/grafana/provisioning:ro
        - ./grafana/dashboards:/var/lib/grafana/dashboards:ro
      depends_on: [prometheus]
      networks: [monitoring-net]
      restart: unless-stopped

Volumes section must include db-data, prometheus-data, grafana-data.
Networks section must include frontend-net, backend-net, monitoring-net.

Verify compose file before starting:

    docker compose --profile monitoring config --services
    docker compose --profile monitoring config --quiet && echo "compose OK"

Services list: frontend, backend, db, prometheus, grafana.

### Monitoring Step 5: Start monitoring

    docker compose --profile monitoring up -d --build
    sleep 20
    docker compose --profile monitoring ps
    curl http://localhost:9090/-/healthy
    curl http://localhost:3001/api/health

Expected:
Prometheus Server is Healthy.
Grafana database ok.

### Monitoring Step 6: Verify Prometheus targets

Open http://localhost:9090/targets
Both prometheus and notes-backend must show UP.

![prometheus targets](Images/prometus.png)

Check by API:

    curl -s "http://localhost:9090/api/v1/targets" | grep -o '"health":"[^"]*"'
    curl -s -G "http://localhost:9090/api/v1/query" --data-urlencode "query=up"

### Monitoring Step 7: Open Grafana dashboard

Open http://localhost:3001
Login with GRAFANA_ADMIN_USER and GRAFANA_ADMIN_PASSWORD from .env.

![grafana login](Images/grafanalogin.png)

Go to Dashboards, open Notes App Monitoring.
Set time range Last 30 minutes.

![grafana dashboard](Images/grafanadashboard.png)

Generate traffic so graphs move, wait 15 seconds for scrape:

    for i in $(seq 1 30); do curl -s http://localhost:8080/api/notes > /dev/null; sleep 0.5; done

### Monitoring Step 8: Stop monitoring only

    docker compose --profile monitoring stop prometheus grafana

App keeps running. Start again with profile up command.

## Database Failure Test

    docker compose stop db
    docker compose ps
    docker compose start db
    sleep 15
    docker compose ps

![postgres container fails](Images/pg-container-fails.png)
![postgres container up](Images/pg-container-up.png)

## Easy Commands to Remember

    docker compose up -d --build                    # start app
    docker compose --profile monitoring up -d       # app + monitoring
    docker compose ps                               # status
    docker compose logs -f backend                  # logs
    docker compose stop backend                     # stop one service
    docker compose start backend                    # start one service
    docker compose down                             # stop all, keep data
    docker compose down -v                          # stop all, delete volumes

## API

| Method | Endpoint       | Description                  |
| ------ | -------------- | ---------------------------- |
| GET    | /api/notes     | List notes                   |
| POST   | /api/notes     | Create note                  |
| DELETE | /api/notes/:id | Delete note                  |
| GET    | /api/health    | Backend and DB health        |
| GET    | /metrics       | Prometheus metrics, internal |

## Project Structure

    project-01-notes-app/
    ├── frontend/
    ├── backend/
    ├── monitoring/
    ├── grafana/
    ├── Images/
    ├── docker-compose.yml
    ├── .env.example
    └── README.md

## Problems I Faced

- **Container kept restarting / exited after `docker compose up`.**
  - Answer: Checked logs with `docker compose logs <service> --tail=50`.
  - Frontend error was `host not found in upstream`.
  - Fixed with Docker DNS resolver `127.0.0.11` in nginx.conf and correct `depends_on` order.
  - Rebuilt with `docker compose up -d --build` and verified with `docker compose ps`.

- **Grafana container restarting and dashboard panels showing No data.**
  - Answer: Logs showed YAML error in dashboard provisioning file.
  - Fixed indentation in `grafana/provisioning/dashboards/dashboard.yml`.
  - Panels No data fixed by changing PromQL to `rate(http_requests_total[5m])`.
  - Restarted Grafana and verified with `curl http://localhost:3001/api/health`.
- **Docker service fails to start / containers not starting.**
  - Answer: Checked Docker service status with `systemctl status docker`.
  - Checked logs with `journalctl -u docker --tail=50`.
  - Restarted Docker service with `sudo systemctl restart docker`.
  - Verified with `docker ps` and `docker compose version`.
  - Then started project again with `docker compose up -d --build`.

## What I Learned

- Docker Compose services, networks, volumes, healthchecks, profiles
- Network isolation between tiers
- Environment variables and secret handling
- Prometheus scraping, targets and PromQL basics
- Grafana provisioning datasource and dashboard from code
- Debugging with ps, logs, exec and curl
