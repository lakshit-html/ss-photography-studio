require('dotenv').config();
const crypto = require('crypto');
const http = require('http');
const { execFile } = require('child_process');
const { URLSearchParams } = require('url');

const CLIENT_ID = (process.env.GDRIVE_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.GDRIVE_CLIENT_SECRET || '').trim();
const REDIRECT_URI = process.env.GDRIVE_REDIRECT_URI || 'http://localhost:3000/api/drive/callback';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Set GDRIVE_CLIENT_ID and GDRIVE_CLIENT_SECRET in environment before running CLI OAuth setup.');
  process.exit(1);
}

const state = crypto.randomBytes(24).toString('base64url');
const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email',
    access_type: 'offline',
    prompt: 'consent',
    state,
  }).toString();

console.log('Open this URL in your browser to authorize VowLens Drive access:\n', authUrl);

if (process.platform === 'win32') {
  execFile('cmd.exe', ['/c', 'start', '', authUrl], () => {});
}

const parsed = new URL(REDIRECT_URI);
const port = Number(parsed.port || 3000);

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    if (reqUrl.pathname !== parsed.pathname) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const returnedState = reqUrl.searchParams.get('state');
    const code = reqUrl.searchParams.get('code');
    const err = reqUrl.searchParams.get('error');

    if (err || !code || returnedState !== state) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h3>OAuth Failed</h3><p>${escapeHtml(err || 'Invalid OAuth state or missing code.')}</p>`);
      return;
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.refresh_token) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<p>Token exchange failed: ${escapeHtml(tokens.error_description || tokens.error || 'No refresh token')}</p>`);
      return;
    }

    console.log('\nGoogle Drive OAuth succeeded. Copy refresh token securely into your studio configuration.');
    console.log('GDRIVE_REFRESH_TOKEN=' + tokens.refresh_token);

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>VowLens Drive Authorization Complete</h2><p>You may close this tab and return to your terminal.</p>');
    setTimeout(() => {
      server.close();
      process.exit(0);
    }, 300);
  } catch (e) {
    res.writeHead(500);
    res.end('Internal error');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Listening on http://127.0.0.1:${port}${parsed.pathname} for Google OAuth callback...`);
});
