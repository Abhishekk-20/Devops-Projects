# Project 01: Containerize a Multi-Tier Notes App

A 3-tier Notes application containerized with Docker and Docker Compose.
Frontend, backend and database run in separate containers, on separate
networks, and start with one command.

# Step-by-Step

### Step 1: Clone the repository

        git clone https://github.com/Abhishekk-20/Devops-Projects.git

        cd Devops-Projects/project-01-notes-app

### Step 2: Create the environment file.

      Passwords are not stored in docker-compose.yml. Never commit the real .env file
       to GitHub. Only commit .env.example.

![alt text](Images/env.png)

### Step 3: Build and start all containers

         docker compose up -d --build

![alt text](Images/buid-and-start-conatiners.png)

### Step 4: Check all services are healthy

    docker compose ps

![alt text](Images/status-conatiner.png)

### Step 5: Open the app and add a note

        Open in browser

![alt text](Images/notesweblocal.png)

### Step 6: Verify network isolation

Frontend must not reach the database directly

         docker compose exec frontend ping -c1 db

Output:

![alt text](Images/networkisolation.png)

This proves frontend is only on frontend-net,while database is only on backend-net.

### Step 7: Verify backend runs as non-root

![alt text](Images/non-rootcheck.png)
