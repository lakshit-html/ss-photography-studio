# VowLens Troubleshooting Guide

## 1. Guests Cannot Open Event QR Code on Phones
- **Venue Wi-Fi Mode**: Ensure the studio laptop and guest smartphones are connected to the same Wi-Fi network (without AP/client isolation enabled on the router).
- Check **Storage & Drive -> Guest QR Destination URL** to verify the LAN IP or HTTPS Tunnel URL matches your active host.
- Allow TCP traffic on the VowLens port through Windows Defender Firewall on Private networks.

## 2. Selfie Search Returns Zero Matches
- Verify the target event shows indexed faces (`faceCount > 0`) under **Events**.
- Ensure the guest selfie is front-facing, well-lit, and uncropped around the forehead/chin.
- If needed, review the similarity threshold (`0.42` default) under **Settings -> AI & Reindex**.

## 3. Google Drive Upload Errors / Disconnected Status
- Open **Storage & Drive** and click **Test Connection**.
- Verify your Google Drive storage quota is not full.
- If your Google Cloud OAuth app is in **Testing** mode, refresh tokens expire after 7 days—click **Reconnect Google Drive** or publish your OAuth consent screen.

## 4. Collecting Support Diagnostics
- Open **Diagnostics** and click **Export JSON Report**.
- Diagnostic bundles automatically redact OAuth tokens, passwords, and API keys before saving.
