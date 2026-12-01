'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Camera,
  FolderOpen,
  Play,
  Pause,
  Square,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Upload,
  Usb,
  ArrowRight,
  HardDrive,
} from 'lucide-react';

interface EventOption {
  id: string;
  title: string;
  slug: string;
  status: string;
}

interface WatchStatus {
  watching: boolean;
  paused: boolean;
  folder: string | null;
  eventId: string | null;
}

interface UploaderStatus {
  isRunning: boolean;
  lastHeartbeat: string;
  activeEventId: string;
  activeEventTitle: string;
  tetherDir: string;
  detectedCount: number;
  uploadedCount: number;
  pendingCount: number;
  failedCount: number;
  lastUploadedFile: string | null;
  lastUploadedAt: string | null;
  recentLogs: string[];
}

export default function CameraWatchPage() {
  const [events, setEvents] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [folderPath, setFolderPath] = useState('');
  const [watchStatus, setWatchStatus] = useState<WatchStatus>({
    watching: false,
    paused: false,
    folder: null,
    eventId: null,
  });
  const [uploaderStatus, setUploaderStatus] = useState<UploaderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const [evRes, procRes, upRes, actRes] = await Promise.all([
        fetch('/api/events'),
        fetch('/api/processing'),
        fetch('/api/uploader/status'),
        fetch('/api/uploader/active-event'),
      ]);

      if (evRes.ok) {
        const evData = await evRes.json();
        setEvents(Array.isArray(evData) ? evData : []);
      }

      if (procRes.ok) {
        const procData = await procRes.json();
        setWatchStatus(procData.watchStatus || { watching: false, paused: false, folder: null, eventId: null });
        setFolderPath((prev) => prev || procData.watchStatus?.folder || procData.configuredWatchDir || '');
      }

      if (upRes.ok) {
        setUploaderStatus(await upRes.json());
      }

      if (actRes.ok) {
        const actData = await actRes.json();
        setSelectedEventId((prev) => prev || actData.eventId || '');
      }
    } catch (err) {
      console.error('Failed to load camera watch state:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setIsDesktop(!!window.vowlensDesktop?.isElectron);
    loadState();
    const timer = setInterval(loadState, 5000);
    return () => clearInterval(timer);
  }, [loadState]);

  const handleBrowseFolder = async () => {
    if (!window.vowlensDesktop?.selectFolder) return;
    const picked = await window.vowlensDesktop.selectFolder('Select Camera / Tether Hot Folder');
    if (picked) setFolderPath(picked);
  };

  const runProcessingAction = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusyAction(action);
    setNotice(null);
    try {
      const res = await fetch('/api/processing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Action ${action} failed`);
      }

      if (action === 'TEST_IMPORT') {
        const faces = data.result?.faceCount ?? 0;
        setNotice({
          type: 'success',
          text: `Sample portrait imported and indexed (${faces} face(s) detected).`,
        });
      } else if (action === 'IMPORT_FOLDER') {
        setNotice({
          type: 'success',
          text: `Folder scan queued: ${data.queued ?? 0} new photo(s) found (${data.skipped ?? 0} skipped).`,
        });
      } else {
        setNotice({
          type: 'success',
          text: `Camera watcher updated (${action.replace(/_/g, ' ').toLowerCase()}).`,
        });
      }
      await loadState();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Operation failed' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetActiveEvent = async (eventId: string) => {
    setSelectedEventId(eventId);
    if (!eventId) return;
    try {
      const res = await fetch('/api/uploader/active-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice({ type: 'success', text: `Default import target set to ${data.eventTitle || 'selected event'}.` });
      }
    } catch {
      // handled on next save
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
            Camera Watch &amp; Tether Import
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            Automatically ingest photographs from tethered camera software, SD card readers, or wedding hot folders.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              watchStatus.watching && !watchStatus.paused
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : watchStatus.watching && watchStatus.paused
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-[#181C26] border-[#2B3142] text-[#9CA3AF]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                watchStatus.watching && !watchStatus.paused
                  ? 'bg-emerald-400 animate-pulse'
                  : watchStatus.watching && watchStatus.paused
                  ? 'bg-amber-400'
                  : 'bg-[#9CA3AF]'
              }`}
            />
            {watchStatus.watching
              ? watchStatus.paused
                ? 'Watcher Paused'
                : 'Live Folder Watch Active'
              : 'Watcher Stopped'}
          </div>
          <button
            onClick={loadState}
            className="p-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-[#9CA3AF] hover:text-[#F5F1E8] hover:border-[#C9A96E]/50 transition-colors"
            title="Refresh camera watcher status"
            aria-label="Refresh camera watcher status"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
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

      {/* Watcher Configuration & Controls */}
      <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-[#2B3142] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C9A96E]/10 border border-[#C9A96E]/30 flex items-center justify-center text-[#C9A96E]">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Hot-Folder Automation</h2>
              <p className="text-xs text-[#9CA3AF]">
                Files are checked for stability before hashing, local face indexing, and Drive sync.
              </p>
            </div>
          </div>
          <Link
            href="/admin/processing"
            className="text-xs font-medium text-[#C9A96E] hover:underline flex items-center gap-1"
          >
            <span>Open Processing Queue</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <label htmlFor="watch-event-select" className="block text-xs font-medium text-[#9CA3AF] mb-2">
              Target Wedding Event
            </label>
            <select
              id="watch-event-select"
              value={selectedEventId}
              onChange={(e) => handleSetActiveEvent(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
            >
              <option value="">Auto-select most recent active event</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="watch-folder-input" className="block text-xs font-medium text-[#9CA3AF] mb-2">
              Watched Camera / Export Folder
            </label>
            <div className="flex gap-2">
              <input
                id="watch-folder-input"
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                placeholder="C:\Users\Studio\Pictures\WeddingTether"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] font-mono"
              />
              {isDesktop && (
                <button
                  type="button"
                  onClick={handleBrowseFolder}
                  className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs font-medium text-[#F5F1E8] flex items-center gap-1.5"
                >
                  <FolderOpen className="w-4 h-4 text-[#C9A96E]" />
                  <span>Browse</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {!watchStatus.watching ? (
            <button
              onClick={() => runProcessingAction('START_WATCH', { eventId: selectedEventId || undefined, folder: folderPath })}
              disabled={busyAction !== null}
              className="px-5 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>{busyAction === 'START_WATCH' ? 'Starting...' : 'Start Folder Watch'}</span>
            </button>
          ) : (
            <>
              {watchStatus.paused ? (
                <button
                  onClick={() => runProcessingAction('RESUME_WATCH')}
                  disabled={busyAction !== null}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  <span>Resume Watch</span>
                </button>
              ) : (
                <button
                  onClick={() => runProcessingAction('PAUSE_WATCH')}
                  disabled={busyAction !== null}
                  className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause Watch</span>
                </button>
              )}
              <button
                onClick={() => runProcessingAction('STOP_WATCH')}
                disabled={busyAction !== null}
                className="px-4 py-2.5 rounded-xl bg-red-600/20 border border-red-500/40 hover:bg-red-600/30 text-red-200 font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Watch</span>
              </button>
            </>
          )}

          <button
            onClick={() => runProcessingAction('IMPORT_FOLDER', { eventId: selectedEventId || undefined, folder: folderPath })}
            disabled={busyAction !== null || !folderPath.trim()}
            className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-[#F5F1E8] text-xs font-medium flex items-center gap-2 disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-[#C9A96E]" />
            <span>{busyAction === 'IMPORT_FOLDER' ? 'Scanning...' : 'Scan & Import Existing Folder'}</span>
          </button>

          <button
            onClick={() => runProcessingAction('TEST_IMPORT', { eventId: selectedEventId || undefined })}
            disabled={busyAction !== null}
            className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-[#F5F1E8] text-xs font-medium flex items-center gap-2 disabled:opacity-50"
          >
            <Camera className="w-4 h-4 text-[#B98591]" />
            <span>{busyAction === 'TEST_IMPORT' ? 'Testing...' : 'Import Sample Portrait'}</span>
          </button>
        </div>
      </div>

      {/* Live Stats & Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-serif font-semibold text-[#F5F1E8]">Companion Uploader Metrics</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">Detected</p>
              <p className="text-xl font-serif font-bold text-[#F5F1E8] tabular-nums mt-1">
                {uploaderStatus?.detectedCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">Processed</p>
              <p className="text-xl font-serif font-bold text-emerald-400 tabular-nums mt-1">
                {uploaderStatus?.uploadedCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">Pending</p>
              <p className="text-xl font-serif font-bold text-[#C9A96E] tabular-nums mt-1">
                {uploaderStatus?.pendingCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">Failed</p>
              <p className="text-xl font-serif font-bold text-red-400 tabular-nums mt-1">
                {uploaderStatus?.failedCount ?? 0}
              </p>
            </div>
          </div>
          {uploaderStatus?.lastUploadedFile && (
            <p className="text-xs text-[#9CA3AF] truncate">
              Last photo: <span className="text-[#F5F1E8] font-mono">{uploaderStatus.lastUploadedFile}</span>
            </p>
          )}
        </div>

        <div className="lg:col-span-2 bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-serif font-semibold text-[#F5F1E8]">Recent Ingestion Activity</h3>
            <span className="text-[11px] text-[#9CA3AF]">
              Key management moved to Studio Branding
            </span>
          </div>
          <div className="bg-[#10131C] border border-[#2B3142] rounded-xl p-3.5 font-mono text-xs text-[#9CA3AF] space-y-1.5 max-h-48 overflow-y-auto">
            {(uploaderStatus?.recentLogs?.length ? uploaderStatus.recentLogs : ['Standing by for incoming camera photos.']).map(
              (line, i) => (
                <div key={i} className="leading-relaxed text-[#D1D5DB]">
                  {line}
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* Compatible Camera Workflows */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
            <Usb className="w-4 h-4" />
            <span>USB Tethered Shooting</span>
          </div>
          <h3 className="text-sm font-serif font-semibold text-[#F5F1E8]">
            Nikon NX Tether / digiCamControl / Lightroom
          </h3>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Configure your tethering app (e.g. Nikon D750 USB transfer) to save JPEGs or exported previews directly into the watched folder above. VowLens waits for the file write to finish, indexes faces, and generates thumbnails automatically.
          </p>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
            <HardDrive className="w-4 h-4" />
            <span>SD Card / Dual-Slot Batch Import</span>
          </div>
          <h3 className="text-sm font-serif font-semibold text-[#F5F1E8]">
            Direct Card Reader Imports
          </h3>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Insert your SD card, select the DCIM folder, and click <strong className="text-[#F5F1E8]">Scan &amp; Import Existing Folder</strong>. SHA-256 deduplication skips files already indexed for that wedding.
          </p>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
            <Camera className="w-4 h-4" />
            <span>CLI Background Daemon</span>
          </div>
          <h3 className="text-sm font-serif font-semibold text-[#F5F1E8]">
            Standalone Uploader (`watch-uploader.mjs`)
          </h3>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            For multi-laptop teams on venue Wi-Fi, rotate your studio ingest key in{' '}
            <Link href="/admin/branding" className="text-[#C9A96E] hover:underline">
              Studio Branding
            </Link>{' '}
            and set <code className="text-[#F5F1E8]">CAMERA_INGEST_API_KEY</code> before launching the CLI watcher.
          </p>
        </div>
      </div>
    </div>
  );
}
