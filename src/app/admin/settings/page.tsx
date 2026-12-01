'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Sliders,
  HardDrive,
  Cpu,
  Camera,
  Key,
  DatabaseBackup,
  Save,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  FolderOpen,
  Play,
} from 'lucide-react';

type TabId = 'general' | 'storage' | 'ai' | 'camera' | 'license' | 'backups';

interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  sha256: string;
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  // Settings state
  const [language, setLanguage] = useState('en');
  const [backupDir, setBackupDir] = useState('');
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(true);
  const [notifyOnUploadError, setNotifyOnUploadError] = useState(true);
  const [notifyOnProcessError, setNotifyOnProcessError] = useState(true);
  const [notifyOnDriveError, setNotifyOnDriveError] = useState(true);
  const [notifyOnCompletion, setNotifyOnCompletion] = useState(true);

  const [cameraWatchDir, setCameraWatchDir] = useState('');
  const [cameraAutoStart, setCameraAutoStart] = useState(false);
  const [fileStabilityMs, setFileStabilityMs] = useState(1500);
  const [faceMatchThreshold, setFaceMatchThreshold] = useState(0.42);
  const [maxConcurrentJobs, setMaxConcurrentJobs] = useState(1);

  // Storage config state
  const [provider, setProvider] = useState<'gdrive' | 'local'>('gdrive');
  const [preserveExif, setPreserveExif] = useState(true);
  const [previewMaxWidth, setPreviewMaxWidth] = useState(1920);
  const [thumbnailWidth, setThumbnailWidth] = useState(600);
  const [uploadOriginalsDrive, setUploadOriginalsDrive] = useState(true);
  const [uploadPreviewsDrive, setUploadPreviewsDrive] = useState(true);

  // AI Reindex state
  const [aiHealth, setAiHealth] = useState<any>(null);
  const [reindexEvents, setReindexEvents] = useState<Array<{ id: string; title: string; photoCount: number; faceCount: number }>>([]);
  const [reindexEventId, setReindexEventId] = useState('');
  const [dryRunResult, setDryRunResult] = useState<string | null>(null);

  // License state
  const [licenseInfo, setLicenseInfo] = useState<any>(null);
  const [licenseKeyInput, setLicenseKeyInput] = useState('');

  // Backups state
  const [backupsDir, setBackupsDir] = useState('');
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restoreConfirmText, setRestoreConfirmText] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, aiRes, licRes, bkpRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/ai/reindex'),
        fetch('/api/license'),
        fetch('/api/backups'),
      ]);

      if (sRes.ok) {
        const sData = await sRes.json();
        const s = sData.settings || {};
        setLanguage(s.language || 'en');
        setBackupDir(s.backupDir || '');
        setAutoBackupEnabled(s.autoBackupEnabled ?? true);
        setNotifyOnUploadError(s.notifyOnUploadError ?? true);
        setNotifyOnProcessError(s.notifyOnProcessError ?? true);
        setNotifyOnDriveError(s.notifyOnDriveError ?? true);
        setNotifyOnCompletion(s.notifyOnCompletion ?? true);
        setCameraWatchDir(s.cameraWatchDir || '');
        setCameraAutoStart(s.cameraAutoStart ?? false);
        setFileStabilityMs(s.fileStabilityMs ?? 1500);
        setFaceMatchThreshold(s.faceMatchThreshold ?? 0.42);
        setMaxConcurrentJobs(s.maxConcurrentJobs ?? 1);

        const st = sData.storageConfig || {};
        setProvider(st.provider === 'local' ? 'local' : 'gdrive');
        setPreserveExif(st.preserveExif ?? true);
        setPreviewMaxWidth(st.previewMaxWidth ?? 1920);
        setThumbnailWidth(st.thumbnailWidth ?? 600);
        setUploadOriginalsDrive(st.uploadOriginalsDrive ?? true);
        setUploadPreviewsDrive(st.uploadPreviewsDrive ?? true);
      }

      if (aiRes.ok) {
        const ai = await aiRes.json();
        setAiHealth(ai.health);
        setReindexEvents(ai.events || []);
      }

      if (licRes.ok) {
        setLicenseInfo(await licRes.json());
      }

      if (bkpRes.ok) {
        const bkp = await bkpRes.json();
        setBackupsDir(bkp.backupsDir || '');
        setBackups(bkp.backups || []);
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setIsDesktop(!!window.vowlensDesktop?.isElectron);
    loadAll();
  }, [loadAll]);

  const saveSettings = async () => {
    setBusy('save');
    setNotice(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            language,
            backupDir,
            autoBackupEnabled,
            notifyOnUploadError,
            notifyOnProcessError,
            notifyOnDriveError,
            notifyOnCompletion,
            cameraWatchDir,
            cameraAutoStart,
            fileStabilityMs,
            faceMatchThreshold,
            maxConcurrentJobs,
          },
          storageConfig: {
            provider,
            preserveExif,
            previewMaxWidth,
            thumbnailWidth,
            uploadOriginalsDrive,
            uploadPreviewsDrive,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save settings.');
      setNotice({ type: 'success', text: 'Studio settings saved cleanly.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const runDryReindex = async () => {
    setBusy('dry');
    setNotice(null);
    setDryRunResult(null);
    try {
      const res = await fetch('/api/ai/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun: true,
          eventId: reindexEventId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dry-run evaluation failed.');
      setDryRunResult(data.message || `${data.photosToEvaluate} photos ready to evaluate.`);
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const applyReindex = async () => {
    setBusy('apply');
    setNotice(null);
    try {
      const res = await fetch('/api/ai/reindex', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dryRun: false,
          apply: true,
          eventId: reindexEventId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Reindex failed.');
      setNotice({
        type: 'success',
        text: `Backup ${data.backupCreated || ''} created. Processed ${data.processed ?? 0} photo(s), indexed ${data.updatedFaces ?? 0} face(s) (${data.skipped ?? 0} skipped).`,
      });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('license');
    setNotice(null);
    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: licenseKeyInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid license key.');
      setLicenseKeyInput('');
      setNotice({ type: 'success', text: `License verified and activated (${data.license?.licenseType || 'STANDARD'}).` });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const handleStartTrial = async () => {
    setBusy('trial');
    setNotice(null);
    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'START_TRIAL' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start trial.');
      setNotice({ type: 'success', text: '14-day evaluation mode activated.' });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const handleBackupAction = async (action: 'CREATE' | 'VERIFY' | 'RESTORE', filename?: string) => {
    setBusy(`bkp-${action}`);
    setNotice(null);
    try {
      const res = await fetch('/api/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          filename,
          confirmRestore: action === 'RESTORE' && restoreConfirmText.trim() === 'RESTORE',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Backup ${action} failed.`);

      if (action === 'CREATE') {
        setNotice({ type: 'success', text: `Verified studio backup created: ${data.backup?.filename}` });
      } else if (action === 'VERIFY') {
        setNotice({
          type: data.valid ? 'success' : 'error',
          text: data.valid ? `Backup ${filename} passed SHA-256 verification.` : data.reason || 'Checksum mismatch.',
        });
      } else if (action === 'RESTORE') {
        setRestoreTarget(null);
        setRestoreConfirmText('');
        setNotice({
          type: 'success',
          text: `Restored ${data.restoredEvents ?? 0} event(s) and ${data.restoredPhotos ?? 0} photo record(s).`,
        });
      }
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'general', label: 'General', icon: Sliders },
    { id: 'storage', label: 'Storage', icon: HardDrive },
    { id: 'ai', label: 'AI & Reindex', icon: Cpu },
    { id: 'camera', label: 'Camera Watch', icon: Camera },
    { id: 'license', label: 'License', icon: Key },
    { id: 'backups', label: 'Backups', icon: DatabaseBackup },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
            Studio Settings &amp; Recovery
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            Configure local AI performance, hardware concurrency, license activation, and verified backups.
          </p>
        </div>

        <button
          onClick={saveSettings}
          disabled={busy !== null || loading}
          className="self-start sm:self-auto px-5 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{busy === 'save' ? 'Saving...' : 'Save Settings'}</span>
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

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-[#2B3142] pb-3" role="tablist">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition-colors ${
                active
                  ? 'bg-[#C9A96E] text-[#10131C] font-semibold'
                  : 'bg-[#181C26] text-[#9CA3AF] border border-[#2B3142] hover:text-[#F5F1E8]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* General Tab */}
      {activeTab === 'general' && (
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-6">
          <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">General &amp; Notifications</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="settings-language" className="block text-xs text-[#9CA3AF] mb-1.5">
                Interface Language
              </label>
              <select
                id="settings-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              >
                <option value="en">English (US/UK)</option>
              </select>
            </div>

            <div>
              <label htmlFor="settings-backup-dir" className="block text-xs text-[#9CA3AF] mb-1.5">
                Custom Backup Directory (optional)
              </label>
              <div className="flex gap-2">
                <input
                  id="settings-backup-dir"
                  type="text"
                  value={backupDir}
                  onChange={(e) => setBackupDir(e.target.value)}
                  placeholder="Default VowLens userData/backups"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] font-mono"
                />
                {isDesktop && (
                  <button
                    type="button"
                    onClick={async () => {
                      const p = await window.vowlensDesktop?.selectFolder('Select Backup Folder');
                      if (p) setBackupDir(p);
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8]"
                  >
                    <FolderOpen className="w-4 h-4 text-[#C9A96E]" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#F5F1E8]">
            {[
              { label: 'Automatic daily studio metadata backup', val: autoBackupEnabled, set: setAutoBackupEnabled },
              { label: 'Alert on camera upload errors', val: notifyOnUploadError, set: setNotifyOnUploadError },
              { label: 'Alert on AI face indexing failures', val: notifyOnProcessError, set: setNotifyOnProcessError },
              { label: 'Alert on Google Drive sync errors', val: notifyOnDriveError, set: setNotifyOnDriveError },
              { label: 'Notify on queue batch completion', val: notifyOnCompletion, set: setNotifyOnCompletion },
            ].map((item, idx) => (
              <label key={idx} className="flex items-center gap-2.5 p-3 rounded-xl bg-[#10131C] border border-[#2B3142] cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.val}
                  onChange={(e) => item.set(e.target.checked)}
                  className="accent-[#C9A96E]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Storage Tab */}
      {activeTab === 'storage' && (
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Image Pipeline &amp; Storage</h2>
            <Link href="/admin/storage" className="text-xs text-[#C9A96E] hover:underline">
              Manage Google Drive OAuth &rarr;
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label htmlFor="st-provider" className="block text-xs text-[#9CA3AF] mb-1.5">
                Primary Storage Mode
              </label>
              <select
                id="st-provider"
                value={provider}
                onChange={(e) => setProvider(e.target.value === 'local' ? 'local' : 'gdrive')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              >
                <option value="gdrive">Studio Google Drive + Local Cache</option>
                <option value="local">Local Windows Storage Only</option>
              </select>
            </div>
            <div>
              <label htmlFor="st-prev-width" className="block text-xs text-[#9CA3AF] mb-1.5">
                Guest Preview Max Width ({previewMaxWidth}px)
              </label>
              <input
                id="st-prev-width"
                type="number"
                min={800}
                max={3840}
                value={previewMaxWidth}
                onChange={(e) => setPreviewMaxWidth(parseInt(e.target.value, 10) || 1920)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>
            <div>
              <label htmlFor="st-thumb-width" className="block text-xs text-[#9CA3AF] mb-1.5">
                Thumbnail Width ({thumbnailWidth}px)
              </label>
              <input
                id="st-thumb-width"
                type="number"
                min={300}
                max={1000}
                value={thumbnailWidth}
                onChange={(e) => setThumbnailWidth(parseInt(e.target.value, 10) || 600)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#F5F1E8]">
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#10131C] border border-[#2B3142] cursor-pointer">
              <input type="checkbox" checked={preserveExif} onChange={(e) => setPreserveExif(e.target.checked)} className="accent-[#C9A96E]" />
              <span>Preserve EXIF metadata in originals</span>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#10131C] border border-[#2B3142] cursor-pointer">
              <input type="checkbox" checked={uploadOriginalsDrive} onChange={(e) => setUploadOriginalsDrive(e.target.checked)} className="accent-[#C9A96E]" />
              <span>Archive originals to Studio Drive</span>
            </label>
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#10131C] border border-[#2B3142] cursor-pointer">
              <input type="checkbox" checked={uploadPreviewsDrive} onChange={(e) => setUploadPreviewsDrive(e.target.checked)} className="accent-[#C9A96E]" />
              <span>Mirror previews to Studio Drive</span>
            </label>
          </div>
        </div>
      )}

      {/* AI & Reindexing Tab */}
      {activeTab === 'ai' && (
        <div className="space-y-6">
          <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5">
            <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">
              Local CPU Face Recognition (YuNet + SFace 128D)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label htmlFor="ai-threshold" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Cosine Similarity Threshold ({faceMatchThreshold.toFixed(2)} — Recommended: 0.42)
                </label>
                <input
                  id="ai-threshold"
                  type="range"
                  min={0.34}
                  max={0.65}
                  step={0.01}
                  value={faceMatchThreshold}
                  onChange={(e) => setFaceMatchThreshold(parseFloat(e.target.value))}
                  className="w-full accent-[#C9A96E]"
                />
                <p className="text-[11px] text-[#9CA3AF] mt-1">
                  Server-enforced on guest searches. Lower values find more lighting variations; higher values increase strictness.
                </p>
              </div>

              <div>
                <label htmlFor="ai-concurrency" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Worker Concurrency (Bounded for 8 GB RAM / Core i3)
                </label>
                <select
                  id="ai-concurrency"
                  value={maxConcurrentJobs}
                  onChange={(e) => setMaxConcurrentJobs(parseInt(e.target.value, 10))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                >
                  <option value={1}>1 Worker (Safest for 8 GB RAM / Live Tethering)</option>
                  <option value={2}>2 Workers (Faster Batch Import on Quad-Core+)</option>
                </select>
              </div>
            </div>

            {aiHealth && (
              <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs flex flex-wrap gap-6">
                <span>
                  YuNet Detector:{' '}
                  <strong className={aiHealth.yuNetLoaded ? 'text-emerald-400' : 'text-amber-300'}>
                    {aiHealth.yuNetLoaded ? 'Loaded' : 'Warm on demand'}
                  </strong>
                </span>
                <span>
                  SFace 128D:{' '}
                  <strong className={aiHealth.sfaceLoaded ? 'text-emerald-400' : 'text-amber-300'}>
                    {aiHealth.sfaceLoaded ? 'Loaded' : 'Warm on demand'}
                  </strong>
                </span>
                <span className="text-[#9CA3AF]">Provider: {aiHealth.executionProvider || 'CPU'}</span>
              </div>
            )}
          </div>

          {/* Safe Reindexing */}
          <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-semibold text-[#F5F1E8]">
              Safe Face Embedding Reindexing (Auto-Backup Protected)
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Always run a Dry-Run count first. Applying reindexing creates a verified studio backup automatically before updating embeddings and skips photos whose original/preview binary is unreachable.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <select
                aria-label="Select event to reindex"
                value={reindexEventId}
                onChange={(e) => setReindexEventId(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              >
                <option value="">All Studio Events</option>
                {reindexEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({ev.photoCount} photos, {ev.faceCount} faces)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={runDryReindex}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs font-medium text-[#F5F1E8]"
              >
                {busy === 'dry' ? 'Checking...' : '1. Run Dry-Run Preview'}
              </button>

              <button
                type="button"
                onClick={applyReindex}
                disabled={busy !== null}
                className="px-4 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] text-xs font-semibold flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{busy === 'apply' ? 'Backing Up & Indexing...' : '2. Backup & Reindex'}</span>
              </button>
            </div>

            {dryRunResult && (
              <div className="p-3 rounded-xl bg-[#10131C] border border-[#C9A96E]/40 text-xs text-[#F5F1E8]">
                {dryRunResult}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Camera Watch Tab */}
      {activeTab === 'camera' && (
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5">
          <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Camera Hot-Folder Defaults</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="cam-default-dir" className="block text-xs text-[#9CA3AF] mb-1.5">
                Default Tether / Watch Directory
              </label>
              <div className="flex gap-2">
                <input
                  id="cam-default-dir"
                  type="text"
                  value={cameraWatchDir}
                  onChange={(e) => setCameraWatchDir(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] font-mono"
                />
                {isDesktop && (
                  <button
                    type="button"
                    onClick={async () => {
                      const p = await window.vowlensDesktop?.selectFolder('Select Default Camera Folder');
                      if (p) setCameraWatchDir(p);
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142]"
                  >
                    <FolderOpen className="w-4 h-4 text-[#C9A96E]" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="cam-stability" className="block text-xs text-[#9CA3AF] mb-1.5">
                File Write Stability Delay (ms)
              </label>
              <input
                id="cam-stability"
                type="number"
                min={500}
                max={10000}
                step={250}
                value={fileStabilityMs}
                onChange={(e) => setFileStabilityMs(parseInt(e.target.value, 10) || 1500)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#F5F1E8] cursor-pointer">
            <input
              type="checkbox"
              checked={cameraAutoStart}
              onChange={(e) => setCameraAutoStart(e.target.checked)}
              className="accent-[#C9A96E]"
            />
            <span>Automatically resume hot-folder watcher when VowLens Studio launches</span>
          </label>
        </div>
      )}

      {/* License Tab */}
      {activeTab === 'license' && (
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-6 h-6 text-[#C9A96E]" />
              <div>
                <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">
                  Software License (Ed25519 Offline Verification)
                </h2>
                <p className="text-xs text-[#9CA3AF]">
                  One-time manual licensing by vendor key — works fully offline with no recurring payment gateway.
                </p>
              </div>
            </div>
            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                licenseInfo?.activated
                  ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border border-amber-500/30 text-amber-300'
              }`}
            >
              {licenseInfo?.status || 'UNACTIVATED'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">License Tier</p>
              <p className="text-base font-serif font-bold text-[#F5F1E8] mt-1">
                {licenseInfo?.licenseType || 'Not Activated'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">Issued Email</p>
              <p className="text-sm font-mono text-[#F5F1E8] mt-1 truncate">
                {licenseInfo?.issuedToEmail || '—'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142]">
              <p className="text-[#9CA3AF]">Validity</p>
              <p className="text-sm text-[#F5F1E8] mt-1">
                {licenseInfo?.expiresAt
                  ? `${new Date(licenseInfo.expiresAt).toLocaleDateString()} (${licenseInfo.daysRemaining ?? 0} days)`
                  : licenseInfo?.activated
                  ? 'Perpetual v1.x'
                  : 'Evaluation required'}
              </p>
            </div>
          </div>

          <form onSubmit={handleActivateLicense} className="space-y-3">
            <label htmlFor="license-key-input" className="block text-xs text-[#9CA3AF]">
              Paste Signed VowLens License Key (<code className="text-[#F5F1E8]">VL1.&lt;payload&gt;.&lt;signature&gt;</code>)
            </label>
            <textarea
              id="license-key-input"
              rows={3}
              value={licenseKeyInput}
              onChange={(e) => setLicenseKeyInput(e.target.value)}
              placeholder="VL1...."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs font-mono text-[#F5F1E8]"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={busy !== null || !licenseKeyInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs disabled:opacity-50"
              >
                {busy === 'license' ? 'Verifying...' : 'Activate License Key'}
              </button>
              {!licenseInfo?.activated && (
                <button
                  type="button"
                  onClick={handleStartTrial}
                  disabled={busy !== null}
                  className="px-5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8]"
                >
                  Start 14-Day Trial
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Backups Tab */}
      {activeTab === 'backups' && (
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2B3142] pb-4">
            <div>
              <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Studio Backups &amp; Recovery</h2>
              <p className="text-xs text-[#9CA3AF] font-mono mt-0.5">{backupsDir}</p>
            </div>
            <button
              type="button"
              onClick={() => handleBackupAction('CREATE')}
              disabled={busy !== null}
              className="px-4 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] text-xs font-semibold flex items-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'bkp-CREATE' ? 'animate-spin' : ''}`} />
              <span>Create Verified Backup</span>
            </button>
          </div>

          {backups.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] py-6 text-center">
              No studio backups created yet. Click &ldquo;Create Verified Backup&rdquo; to snapshot your events, photo metadata, and embeddings.
            </p>
          ) : (
            <div className="space-y-3">
              {backups.map((b) => (
                <div
                  key={b.filename}
                  className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#F5F1E8] truncate">{b.filename}</p>
                    <p className="text-[11px] text-[#9CA3AF] mt-1">
                      {new Date(b.createdAt).toLocaleString()} &bull; {(b.sizeBytes / 1024).toFixed(1)} KB &bull; SHA-256:{' '}
                      <span className="font-mono">{b.sha256.slice(0, 12)}...</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleBackupAction('VERIFY', b.filename)}
                      className="px-3 py-1.5 rounded-lg bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8]"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreTarget(b.filename);
                        setRestoreConfirmText('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300"
                    >
                      Restore
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {restoreTarget && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
              <p className="text-xs text-amber-200">
                Restoring <strong className="font-mono">{restoreTarget}</strong> will reconcile your studio metadata to this snapshot. Type{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/40 text-amber-300">RESTORE</code> to confirm:
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={restoreConfirmText}
                  onChange={(e) => setRestoreConfirmText(e.target.value)}
                  placeholder="Type RESTORE"
                  className="px-3 py-2 rounded-lg bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8]"
                />
                <button
                  type="button"
                  disabled={restoreConfirmText.trim() !== 'RESTORE' || busy !== null}
                  onClick={() => handleBackupAction('RESTORE', restoreTarget)}
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold disabled:opacity-50"
                >
                  Confirm Restore
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreTarget(null)}
                  className="px-3 py-2 rounded-lg bg-[#10131C] text-xs text-[#9CA3AF]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
