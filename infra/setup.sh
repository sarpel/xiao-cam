#!/usr/bin/env bash
set -euo pipefail
ESP32_IP="${ESP32_IP:-192.168.1.100}"

# CamApp Setup Script
# Run as root on Ubuntu 24.04 LXC container

echo "=== CamApp Setup Script ==="

# Create system user
useradd -r -s /bin/false -d /opt/camapp camapp 2>/dev/null || true

# Create directories
mkdir -p /opt/camapp/{backend,frontend/dist,recordings,snapshots,data}
chown -R camapp:camapp /opt/camapp

# Install Node.js 22
if ! command -v node &>/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
fi

# Install FFmpeg
apt-get install -y ffmpeg

# Install go2rtc
GO2RTC_VERSION="1.9.4"
if [ ! -f /usr/local/bin/go2rtc ]; then
    wget -q "https://github.com/AlexxIT/go2rtc/releases/download/v${GO2RTC_VERSION}/go2rtc_linux_amd64" \
        -O /usr/local/bin/go2rtc
    chmod +x /usr/local/bin/go2rtc
fi

# Copy configs
cp go2rtc.yaml /opt/camapp/go2rtc.yaml
sed -i "s/192.168.1.100/${ESP32_IP}/g" /opt/camapp/go2rtc.yaml
cp go2rtc.service /etc/systemd/system/go2rtc.service
cp camapp-backend.service /etc/systemd/system/camapp-backend.service
chown camapp:camapp /opt/camapp/go2rtc.yaml

# Install cloudflared
if ! command -v cloudflared &>/dev/null; then
    curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg \
        | tee /usr/share/keyrings/cloudflare-archive-keyring.gpg >/dev/null
    echo "deb [signed-by=/usr/share/keyrings/cloudflare-archive-keyring.gpg] https://pkg.cloudflare.com/cloudflared $(lsb_release -cs) main" \
        | tee /etc/apt/sources.list.d/cloudflared.list
    apt-get update && apt-get install -y cloudflared
fi

# Enable services
systemctl daemon-reload
systemctl enable go2rtc camapp-backend

echo ""
echo "=== Setup complete! ==="
echo ""
echo "Next steps:"
echo "  1. Copy backend files to /opt/camapp/backend/"
echo "  2. Run: cd /opt/camapp/backend && npm install --production"
echo "  3. Build frontend and copy dist to /opt/camapp/frontend/dist/"
echo "  4. Create initial user: cd /opt/camapp/backend && npx tsx src/scripts/seed-user.ts admin yourpassword"
echo "  5. Edit JWT_SECRET in /etc/systemd/system/camapp-backend.service"
echo "  6. Edit ESP32_IP if different from 192.168.1.100"
echo "  7. Configure cloudflared: cloudflared tunnel login && cloudflared tunnel create camapp"
echo "  8. Copy cloudflared-config.yml to /etc/cloudflared/config.yml and fill in tunnel UUID"
echo "  9. Start services: systemctl start go2rtc camapp-backend"
echo " 10. cloudflared service install && systemctl enable --now cloudflared"
