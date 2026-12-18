#!/bin/bash
# Barclays Full Setup & Deploy Script
# Runs on DRServer-1 (172.16.20.27)

set -e
LOG=/home/ciuser/barclays-deploy.log
exec > >(tee -a $LOG) 2>&1

echo "======================================"
echo "BARCLAYS DEPLOY - $(date)"
echo "======================================"

# Install Docker if not present
if ! command -v docker &> /dev/null; then
  echo "[1/5] Installing Docker..."
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl gnupg lsb-release
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  sudo systemctl enable docker
  sudo systemctl start docker
  sudo usermod -aG docker ciuser
  echo "[1/5] Docker installed successfully: $(sudo docker --version)"
else
  echo "[1/5] Docker already present: $(sudo docker --version)"
fi

# Extract project
echo "[2/5] Extracting project..."
mkdir -p /home/ciuser/barclays-project
cd /home/ciuser/barclays-project
tar -xf /home/ciuser/project.tar.gz
echo "[2/5] Extraction complete."

# Stop existing containers
echo "[3/5] Stopping old containers (if any)..."
cd /home/ciuser/barclays-project
sudo docker compose down || true
echo "[3/5] Done."

# Build & start containers
echo "[4/5] Building Docker images & starting containers..."
cd /home/ciuser/barclays-project
sudo docker compose up --build -d
echo "[4/5] Containers started."

# Show status
echo "[5/5] Verifying running containers..."
sudo docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

echo ""
echo "======================================"
echo "DEPLOYMENT COMPLETE!"
echo "Production : http://172.16.20.27"
echo "Testing    : http://172.16.20.27:3000"
echo "======================================"
     