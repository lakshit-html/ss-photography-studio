'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  HardDrive,
  Cloud,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Wifi,
  Globe,
  Shield,
  Link2,
  Unplug,
  FolderCog,
  Save,
  Info,
} from 'lucide-react';

interface DriveInfo {
  connection: {
    accountEmail?: string | null;
    accountName?: string | null;
    rootFolderId?: string | null;
    clientId?: string | null;
    scope?: string;
    status: string;
    storageQuotaTotalBytes?: number | null;
    storageQuotaUsedBytes?: number | null;
    hasClientSecretConfigured?: boolean;
  };
  storageConfig?: {
    provider?: string;
    localOriginalsDir?: string | null;
    uploadOriginalsDrive?: boolean;
    uploadPreviewsDrive?: boolean;
  };
  health: {
    connected: boolean;
    accountEmail?: string;
    quotaUsedBytes?: number;
    quotaTotalBytes?: number;
    error?: string;
  };
  canConnect: boolean;
  hasAppOAuthDefaults: boolean;
}

interface StorageMetrics {
  provider: string;
  storageBaseDir: string;
  publicUploadDir: string;
  originalsBytes: number;
  previewsBytes: number;
  thumbnailsBytes: number;
  totalBytes: number;
  totalOriginalsCount: number;
  totalPreviewsCount: number;
  totalThumbnailsCount: number;
}

interface HostConfig {
  mode: string;
  activeUrl: string;
  detectedLanIp?: string;
}

function formatBytes(bytes?: number | null) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(2)} ${units[idx]}`;
}

export default function StorageAndDrivePage() {
  const [drive, setDrive] = useState<DriveInfo | null>(null);
  const [metrics, setMetrics] = useState<StorageMetrics | null>(null);
  const [hostConfig, setHostConfig] = useState<HostConfig | null>(null);
  const [customHostInput, setCustomHostInput] = useState('');
  const [hostMode, setHostMode] = useState('LOCAL_WIFI');

  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [showCustomOAuth, setShowCustomOAuth] = useState(false);
  const [awaitingBrowserOAuth, setAwaitingBrowserOAuth] = useState(false);
  const [rootFolderId, setRootFolderId] = useState('');
  const [syncFolderDir, setSyncFolderDir] = useState('');
  const [isDesktop, setIsDesktop] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, mRes, tRes] = await Promise.all([
        fetch('/api/drive'),
        fetch('/api/storage/metrics'),
        fetch('/api/tunnel'),
      ]);

      if (dRes.ok) {
        const d = await dRes.json();
        setDrive(d);
        setRootFolderId(d.connection?.rootFolderId || '');
        setSyncFolderDir(d.storageConfig?.localOriginalsDir || '');
        if (d.connection?.clientId) setClientId(d.connection.clientId);
      }
      if (mRes.ok) {
        setMetrics(await mRes.json());
      }
      if (tRes.ok) {
        const t = await tRes.json();
        setHostConfig(t);
        setCustomHostInput(t.activeUrl || '');
        setHostMode(t.mode || 'LOCAL_WIFI');
      }
    } catch (err) {
      console.error('Storage page load error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setIsDesktop(!!window.vowlensDesktop?.isElectron);
    try {
      const params = new URLSearchParams(window.location.search);
      const driveStatus = params.get('drive');
      const driveMsg = params.get('message');
      if (driveStatus === 'connected') {
        setNotice({ type: 'success', text: 'Google Drive connected successfully!' });
        window.history.replaceState({}, '', window.location.pathname);
      } else if (driveStatus === 'error') {
        setNotice({ type: 'error', text: driveMsg || 'Could not link Google Drive.' });
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore search parsing errors
    }
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!awaitingBrowserOAuth) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch('/api/drive');
        if (res.ok) {
          const d = await res.json();
          if (d?.health?.connected || d?.connection?.status === 'CONNECTED') {
            setAwaitingBrowserOAuth(false);
            setBusy(null);
            setNotice({
              type: 'success',
              text: `Google Drive connected as ${d.health?.accountEmail || d.connection?.accountEmail || 'your studio account'}.`,
            });
            await loadAll();
          }
        }
      } catch {
        // continue polling
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [awaitingBrowserOAuth, loadAll]);

  const startGoogleSignIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusy('connect');
    setNotice(null);
    try {
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'START_OAUTH',
          ...(showCustomOAuth && clientId.trim() ? { clientId: clientId.trim() } : {}),
          ...(showCustomOAuth && clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
          returnTo: '/admin/storage',
          isDesktop: !!window.vowlensDesktop?.isElectron,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not initiate Google OAuth.');

      if (window.vowlensDesktop?.isElectron) {
        await window.vowlensDesktop.openExternalSafe(data.authUrl);
        setAwaitingBrowserOAuth(true);
        setNotice({
          type: 'success',
          text: 'Google Sign-In opened in your web browser. Approve Drive access there and VowLens will connect automatically.',
        });
      } else {
        window.location.assign(data.authUrl);
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
      setBusy(null);
    }
  };

  const saveSyncFolder = async (folderValue: string) => {
    setBusy('sync-folder');
    setNotice(null);
    try {
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SET_SYNC_FOLDER', syncFolderDir: folderValue }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save sync folder.');
      setSyncFolderDir(data.syncFolderDir || '');
      setNotice({
        type: 'success',
        text: data.syncFolderDir
          ? `Photos will automatically mirror to ${data.syncFolderDir}`
          : 'Auto-mirror folder cleared.',
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const handleDriveAction = async (action: 'TEST_CONNECTION' | 'DISCONNECT' | 'CONFIGURE_FOLDER') => {
    setBusy(action);
    setNotice(null);
    try {
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, rootFolderId }),
      });
      const data = await res.json();
      if (!res.ok && action !== 'TEST_CONNECTION') {
        throw new Error(data.error || 'Drive action failed.');
      }

      if (action === 'TEST_CONNECTION') {
        setNotice({
          type: data.health?.connected ? 'success' : 'error',
          text: data.health?.connected
            ? `Google Drive connection verified (${data.health.accountEmail || 'connected'}).`
            : data.health?.error || 'Google Drive is not connected yet.',
        });
      } else if (action === 'DISCONNECT') {
        setNotice({ type: 'success', text: 'Google Drive disconnected for this studio. Stored photos remain untouched.' });
      } else {
        setNotice({ type: 'success', text: 'Google Drive root folder ID saved.' });
      }
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Drive operation failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSaveHost = async (url: string, mode: string) => {
    setBusy('host');
    setNotice(null);
    try {
      const res = await fetch('/api/tunnel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activeUrl: url.trim(), mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update QR host URL.');
      setNotice({ type: 'success', text: data.message || 'QR host URL updated.' });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const quotaUsed = drive?.connection?.storageQuotaUsedBytes ?? drive?.health?.quotaUsedBytes ?? 0;
  const quotaTotal = drive?.connection?.storageQuotaTotalBytes ?? drive?.health?.quotaTotalBytes ?? 0;
  const quotaPct = quotaTotal > 0 ? Math.min(100, Math.round((quotaUsed / quotaTotal) * 100)) : 0;
  const isConnected = drive?.health?.connected || drive?.connection?.status === 'CONNECTED';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
            Storage &amp; Google Drive Sync
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            Studio-owned Google Drive vault (`drive.file` scope), local Windows disk cache, and guest QR host routing.
          </p>
        </div>

        <button
          onClick={loadAll}
          disabled={loading}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs font-medium text-[#F5F1E8] hover:border-[#C9A96E]/60 flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 text-[#C9A96E] ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Storage</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
            notice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Studio-Owned Google Drive Card */}
      <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#C9A96E]/10 border border-[#C9A96E]/30 flex items-center justify-center text-[#C9A96E]">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">
                Studio Google Drive Connection
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                {isConnected
                  ? `Connected as ${drive?.connection?.accountEmail || drive?.health?.accountEmail || 'Studio Account'}`
                  : 'Disconnected — operating with local Windows storage until linked'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                isConnected
                  ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
              }`}
            >
              {isConnected ? 'Connected' : 'Not Connected'}
            </span>
            <button
              type="button"
              onClick={() => handleDriveAction('TEST_CONNECTION')}
              disabled={busy !== null}
              className="px-3.5 py-2 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs font-medium text-[#F5F1E8]"
            >
              {busy === 'TEST_CONNECTION' ? 'Testing...' : 'Test Connection'}
            </button>
            {isConnected && (
              <button
                type="button"
                onClick={() => handleDriveAction('DISCONNECT')}
                disabled={busy !== null}
                className="px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-xs font-medium text-red-300 flex items-center gap-1.5"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>

        {/* Drive Quota Bar */}
        {quotaTotal > 0 && (
          <div className="bg-[#10131C] border border-[#2B3142] rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9CA3AF]">Studio Google Drive Quota</span>
              <span className="text-[#F5F1E8] font-medium tabular-nums">
                {formatBytes(quotaUsed)} / {formatBytes(quotaTotal)} ({quotaPct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#181C26] overflow-hidden border border-[#2B3142]">
              <div
                className="h-full bg-[#C9A96E] transition-all duration-500"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Option A: Simplest Zero-Token Sync Folder */}
          <div className="p-5 rounded-2xl bg-[#10131C] border border-[#C9A96E]/30 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-serif font-semibold text-[#F5F1E8]">
                Simple Sync Folder (Recommended — Zero Setup)
              </h3>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                Easiest
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Use <strong className="text-[#F5F1E8]">Google Drive for Desktop</strong>, OneDrive, or an external backup drive like a regular folder. Just pick a folder (e.g. <code className="text-[#F5F1E8]">G:\My Drive\VowLens</code>) and every wedding photo copies there automatically—zero passwords or tokens needed.
            </p>
            <div className="flex gap-2">
              <label htmlFor="sync-folder-dir" className="sr-only">
                Google Drive or Backup Folder Path
              </label>
              <input
                id="sync-folder-dir"
                type="text"
                value={syncFolderDir}
                onChange={(e) => setSyncFolderDir(e.target.value)}
                placeholder="e.g. G:\My Drive\VowLens or D:\WeddingBackups"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] font-mono"
              />
              {isDesktop && (
                <button
                  type="button"
                  onClick={async () => {
                    const p = await window.vowlensDesktop?.selectFolder('Choose Google Drive or Backup Folder');
                    if (p) setSyncFolderDir(p);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8]"
                >
                  Browse...
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => saveSyncFolder(syncFolderDir)}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] !text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{busy === 'sync-folder' ? 'Saving...' : 'Save Auto-Sync Folder'}</span>
              </button>
              {syncFolderDir && (
                <button
                  type="button"
                  onClick={() => saveSyncFolder('')}
                  disabled={busy !== null}
                  className="px-3.5 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#9CA3AF] hover:text-[#F5F1E8]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Option B: Direct Google Account OAuth */}
          <form onSubmit={startGoogleSignIn} className="p-5 rounded-2xl bg-[#10131C] border border-[#2B3142] space-y-4">
            <h3 className="text-sm font-serif font-semibold text-[#F5F1E8] flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#C9A96E]" />
              <span>{isConnected ? 'Switch Connected Google Account' : 'Direct Google Account Sign-In'}</span>
            </h3>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              {drive?.canConnect
                ? 'Click below to open Google in your browser and allow VowLens to organize your wedding albums directly inside your Drive.'
                : 'If your agency uses direct Google Cloud API sign-in instead of Google Drive for Desktop, expand Advanced Setup below.'}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {drive?.canConnect || showCustomOAuth ? (
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="px-5 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] !text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Cloud className="w-4 h-4" />
                  <span>
                    {awaitingBrowserOAuth
                      ? 'Waiting for Google Sign-In in Browser...'
                      : busy === 'connect'
                      ? 'Opening Google Sign-In...'
                      : isConnected
                      ? 'Reconnect Google Account'
                      : 'Sign in with Google'}
                  </span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => setShowCustomOAuth((v) => !v)}
                className="px-3 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-[11px] text-[#9CA3AF] hover:text-[#F5F1E8]"
              >
                {showCustomOAuth ? 'Hide Agency OAuth Setup' : 'Agency / Developer Google App Setup'}
              </button>
            </div>

            {showCustomOAuth && (
              <div className="space-y-3 p-4 rounded-xl bg-[#181C26] border border-[#2B3142]">
                <div>
                  <label htmlFor="gdrive-client-id" className="block text-xs text-[#9CA3AF] mb-1">
                    Google OAuth Client ID
                  </label>
                  <input
                    id="gdrive-client-id"
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder="xxxxxx.apps.googleusercontent.com"
                    className="w-full px-3.5 py-2 rounded-lg bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8] font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="gdrive-client-secret" className="block text-xs text-[#9CA3AF] mb-1">
                    Client Secret (leave empty for Desktop app)
                  </label>
                  <input
                    id="gdrive-client-secret"
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder="Optional for Desktop PKCE clients"
                    className="w-full px-3.5 py-2 rounded-lg bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8] font-mono"
                  />
                </div>
                <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                  Authorized Redirect URI in Google Cloud Console: <code className="text-[#F5F1E8]">http://localhost:8085/oauth2callback</code> (local/desktop) or <code className="text-[#F5F1E8]">https://&lt;your-domain&gt;/api/drive/callback</code> (cloud).
                </p>
              </div>
            )}

            {isConnected && (
              <div className="pt-2 border-t border-[#2B3142] space-y-2">
                <label htmlFor="gdrive-root-folder" className="block text-xs text-[#9CA3AF]">
                  Optional Google Drive Folder ID
                </label>
                <div className="flex gap-2">
                  <input
                    id="gdrive-root-folder"
                    type="text"
                    value={rootFolderId}
                    onChange={(e) => setRootFolderId(e.target.value)}
                    placeholder="Leave blank to auto-create /VowLens/<Studio>"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => handleDriveAction('CONFIGURE_FOLDER')}
                    disabled={busy !== null}
                    className="px-3.5 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] flex items-center gap-1"
                  >
                    <Save className="w-3.5 h-3.5 text-[#C9A96E]" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#9CA3AF] flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[#C9A96E] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#F5F1E8]">Storage Note:</strong> Free Google accounts include 15 GB total across Gmail, Photos, and Drive. Heavy multi-wedding archives fit best on your studio&apos;s own Google Workspace, Google One, or external hard drive.
          </span>
        </div>
      </div>

      {/* Local Storage Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5">
          <p className="text-xs text-[#9CA3AF]">Local Cache Total</p>
          <p className="text-2xl font-serif font-bold text-[#F5F1E8] tabular-nums mt-2">
            {formatBytes(metrics?.totalBytes)}
          </p>
          <p className="text-[11px] text-[#9CA3AF] mt-1 font-mono truncate">
            {metrics?.provider === 'gdrive' ? 'Drive Primary + Local Cache' : 'Local Disk Primary'}
          </p>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5">
          <p className="text-xs text-[#9CA3AF]">Originals Vault</p>
          <p className="text-2xl font-serif font-bold text-[#C9A96E] tabular-nums mt-2">
            {formatBytes(metrics?.originalsBytes)}
          </p>
          <p className="text-[11px] text-[#9CA3AF] mt-1">
            {metrics?.totalOriginalsCount ?? 0} encrypted/private files
          </p>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5">
          <p className="text-xs text-[#9CA3AF]">Guest Previews (1920px)</p>
          <p className="text-2xl font-serif font-bold text-[#F5F1E8] tabular-nums mt-2">
            {formatBytes(metrics?.previewsBytes)}
          </p>
          <p className="text-[11px] text-[#9CA3AF] mt-1">
            {metrics?.totalPreviewsCount ?? 0} optimized previews
          </p>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5">
          <p className="text-xs text-[#9CA3AF]">Gallery Thumbnails (600px)</p>
          <p className="text-2xl font-serif font-bold text-[#F5F1E8] tabular-nums mt-2">
            {formatBytes(metrics?.thumbnailsBytes)}
          </p>
          <p className="text-[11px] text-[#9CA3AF] mt-1">
            {metrics?.totalThumbnailsCount ?? 0} fast grid assets
          </p>
        </div>
      </div>

      {/* Guest QR Base URL Routing */}
      <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#10131C] border border-[#2B3142] flex items-center justify-center text-[#C9A96E]">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Guest QR Destination URL</h2>
            <p className="text-xs text-[#9CA3AF]">
              Controls the base link embedded into event QR posters for smartphones at the venue or online.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <button
            type="button"
            onClick={() => {
              const lanUrl = `http://${hostConfig?.detectedLanIp || '127.0.0.1'}:3000`;
              setCustomHostInput(lanUrl);
              setHostMode('LOCAL_WIFI');
              handleSaveHost(lanUrl, 'LOCAL_WIFI');
            }}
            className={`p-4 rounded-xl border text-left transition-colors ${
              hostConfig?.mode === 'LOCAL_WIFI'
                ? 'bg-[#C9A96E]/10 border-[#C9A96E]/40 text-[#F5F1E8]'
                : 'bg-[#10131C] border-[#2B3142] text-[#9CA3AF] hover:border-[#C9A96E]/40'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-[#F5F1E8] mb-1">
              <Wifi className="w-4 h-4 text-[#C9A96E]" />
              <span>Venue Wi-Fi LAN Mode</span>
            </div>
            <p>
              Use studio PC IP (<code className="text-[#F5F1E8]">http://{hostConfig?.detectedLanIp || '127.0.0.1'}:3000</code>) for fast offline venue QR scanning over shared Wi-Fi.
            </p>
          </button>

          <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-[#F5F1E8]">
              <Shield className="w-4 h-4 text-[#C9A96E]" />
              <span>Public HTTPS / Cloudflare Tunnel URL</span>
            </div>
            <div className="flex gap-2">
              <label htmlFor="qr-host-url" className="sr-only">
                Active guest base URL
              </label>
              <input
                id="qr-host-url"
                type="url"
                value={customHostInput}
                onChange={(e) => setCustomHostInput(e.target.value)}
                placeholder="https://gallery.yourstudio.com"
                className="flex-1 px-3 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] font-mono"
              />
              <button
                type="button"
                onClick={() => handleSaveHost(customHostInput, hostMode === 'LOCAL_WIFI' ? 'LOCAL_WIFI' : 'CUSTOM')}
                disabled={busy !== null}
                className="px-4 py-2 rounded-lg bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
