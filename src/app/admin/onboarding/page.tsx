'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Building2,
  KeyRound,
  HardDrive,
  Camera,
  Cpu,
  Sparkles,
  AlertCircle,
  FolderOpen,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import VowLensLogo from '@/components/VowLensLogo';

const STEPS = [
  'Welcome',
  'Studio Profile',
  'License',
  'Google Drive',
  'Camera Setup',
  'AI Engine',
  'Test Event',
  'Complete',
];

export default function OnboardingPage() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Step 2: Studio Profile
  const [profile, setProfile] = useState({
    name: '',
    ownerName: '',
    email: '',
    phone: '',
    location: '',
  });

  // Step 3: License
  const [licenseKey, setLicenseKey] = useState('');
  const [licenseInfo, setLicenseInfo] = useState<any>(null);

  // Step 4: Drive
  const [driveState, setDriveState] = useState<any>(null);
  const [syncFolderDir, setSyncFolderDir] = useState('');
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthClientSecret, setOauthClientSecret] = useState('');
  const [showAdvancedDrive, setShowAdvancedDrive] = useState(false);
  const [awaitingDriveOAuth, setAwaitingDriveOAuth] = useState(false);

  // Step 5: Camera
  const [cameraWatchDir, setCameraWatchDir] = useState('');
  const [testImportResult, setTestImportResult] = useState<string | null>(null);

  // Step 6: AI Engine
  const [aiHealth, setAiHealth] = useState<any>(null);

  // Step 7: Demo Event
  const [demoEvent, setDemoEvent] = useState<any>(null);

  const loadState = async () => {
    try {
      setLoading(true);
      const [onbRes, licRes, drvRes] = await Promise.all([
        fetch('/api/studio/onboarding'),
        fetch('/api/license'),
        fetch('/api/drive'),
      ]);
      if (onbRes.ok) {
        const d = await onbRes.json();
        if (d.studio) {
          setProfile({
            name: d.studio.name || '',
            ownerName: d.studio.ownerName || '',
            email: d.studio.email || '',
            phone: d.studio.phone || '',
            location: d.studio.location || '',
          });
          setStep(Math.min(8, Math.max(1, d.studio.onboardingStep || 1)));
        }
        if (d.settings?.cameraWatchDir) {
          setCameraWatchDir(d.settings.cameraWatchDir);
        }
      }
      if (licRes.ok) setLicenseInfo(await licRes.json());
      if (drvRes.ok) {
        const dData = await drvRes.json();
        setDriveState(dData);
        if (dData.storageConfig?.localOriginalsDir) {
          setSyncFolderDir(dData.storageConfig.localOriginalsDir);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const driveStatus = params.get('drive');
      const driveMsg = params.get('message');
      if (driveStatus === 'connected') {
        setNotice('Google Drive connected successfully!');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (driveStatus === 'error') {
        setError(driveMsg || 'Could not link Google Drive.');
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore search parsing errors
    }
    loadState();
  }, []);

  const saveProfileAndNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/studio/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SAVE_PROFILE', ...profile }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save studio profile');
      setStep(3);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const activateLicense = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid license key');
      setLicenseInfo(data);
      setNotice('License activated and cryptographically verified.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startTrial = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch('/api/license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'START_TRIAL' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to start trial');
      setLicenseInfo(data);
      setNotice('14-day evaluation trial activated.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!awaitingDriveOAuth) return;
    const t = setInterval(async () => {
      try {
        const res = await fetch('/api/drive');
        if (res.ok) {
          const d = await res.json();
          if (d?.health?.connected || d?.connection?.status === 'CONNECTED') {
            setDriveState(d);
            setAwaitingDriveOAuth(false);
            setBusy(false);
            setNotice(`Google Drive connected as ${d.health?.accountEmail || 'Studio Account'}.`);
          }
        }
      } catch {}
    }, 2000);
    return () => clearInterval(t);
  }, [awaitingDriveOAuth]);

  const startDriveOAuth = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'START_OAUTH',
          clientId: oauthClientId || undefined,
          clientSecret: oauthClientSecret || undefined,
          returnTo: '/admin/onboarding',
          isDesktop: !!window.vowlensDesktop?.isElectron,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not initiate Google Drive OAuth');
      if (window.vowlensDesktop?.isElectron) {
        await window.vowlensDesktop.openExternalSafe(data.authUrl);
        setAwaitingDriveOAuth(true);
        setNotice('Browser opened for Google Sign-In. Approve Drive permission to finish connecting.');
      } else {
        window.location.assign(data.authUrl);
      }
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  const disconnectDrive = async () => {
    setBusy(true);
    await fetch('/api/drive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'DISCONNECT' }),
    });
    const dRes = await fetch('/api/drive');
    if (dRes.ok) setDriveState(await dRes.json());
    setBusy(false);
  };

  const browseCameraFolder = async () => {
    if (window.vowlensDesktop?.selectFolder) {
      const folder = await window.vowlensDesktop.selectFolder('Select Camera Tether / Import Folder');
      if (folder) setCameraWatchDir(folder);
    }
  };

  const saveCameraSetup = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/studio/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'SAVE_CAMERA_SETTINGS', cameraWatchDir }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save camera folder');
      setStep(6);
      await verifyAiEngine();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verifyAiEngine = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/studio/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'VERIFY_AI_ENGINE' }),
      });
      const data = await res.json();
      setAiHealth(data.health);
      if (!data.success) setError(data.health?.error || 'ONNX AI models could not be verified.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createDemoEvent = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/studio/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_DEMO_EVENT' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create demo event');
      setDemoEvent(data);
      setTestImportResult(
        data.demoPhoto
          ? `Demo photo indexed (${data.demoPhoto.photo?.faceCount ?? 0} face detected).`
          : 'Demo event created.'
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const completeSetup = async () => {
    setBusy(true);
    await fetch('/api/studio/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'COMPLETE' }),
    });
    window.location.assign('/admin');
  };

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center text-xs text-[#9CA3AF] gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#C9A96E]" />
        <span>Loading VowLens setup wizard...</span>
      </div>
    );
  }

  return (
    <div className="p-6 sm:p-10 max-w-4xl mx-auto w-full space-y-8">
      {/* Stepper Header */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-[#C9A96E] font-medium">
              Step {step} of {STEPS.length}
            </p>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#F5F1E8]">
              {STEPS[step - 1]}
            </h1>
          </div>
          <Link href="/admin" className="text-xs text-[#9CA3AF] hover:text-[#F5F1E8]">
            Skip to Dashboard →
          </Link>
        </div>

        <div className="grid grid-cols-8 gap-1.5" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={8}>
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(num)}
                title={label}
                className={`h-2 rounded-full transition-colors ${
                  num <= step ? 'bg-[#C9A96E]' : 'bg-[#2B3142]'
                }`}
              />
            );
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Main Step Card */}
      <div className="rounded-2xl bg-[#181C26] border border-[#2B3142] p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-6 text-center max-w-xl mx-auto py-4">
            <div className="flex justify-center">
              <VowLensLogo theme="dark" size="lg" subtitle="Every moment. Every guest. Found." />
            </div>
            <div className="space-y-2">
              <h2 className="font-serif text-3xl font-bold text-[#F5F1E8]">Welcome to VowLens</h2>
              <p className="text-sm text-[#C9A96E] font-medium">Every moment. Every guest. Found.</p>
              <p className="text-xs text-[#9CA3AF] leading-relaxed pt-2">
                VowLens runs local YuNet + SFace facial recognition directly on your Windows workstation, stores your
                wedding originals in your own Google Drive, and delivers private QR-code selfie galleries to guests without
                expensive central photo hosting fees.
              </p>
            </div>
            <button
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-8 py-3 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-sm hover:bg-[#D8BC87]"
            >
              <span>Begin Studio Setup</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={saveProfileAndNext} className="space-y-4">
            <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
              <Building2 className="w-4 h-4" />
              <span>Studio Registration</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#F5F1E8]">Studio Name *</label>
                <input
                  type="text"
                  required
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#F5F1E8]">Owner Name</label>
                <input
                  type="text"
                  value={profile.ownerName}
                  onChange={(e) => setProfile({ ...profile, ownerName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#F5F1E8]">Contact Email *</label>
                <input
                  type="email"
                  required
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-[#F5F1E8]">Phone (Optional)</label>
                <input
                  type="tel"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#F5F1E8]">Studio Location (Optional)</label>
              <input
                type="text"
                placeholder="City, Country"
                value={profile.location}
                onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>

            <div className="pt-4 flex justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF] hover:text-[#F5F1E8]"
              >
                <ArrowLeft className="w-4 h-4 inline mr-1" /> Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs"
              >
                {busy ? 'Saving...' : 'Save & Continue'}
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
              <KeyRound className="w-4 h-4" />
              <span>One-Time License Activation (Offline Ed25519 Verified)</span>
            </div>

            <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#9CA3AF]">Current License Status</p>
                <p className="text-sm font-semibold text-[#F5F1E8] mt-0.5">
                  {licenseInfo?.status || 'UNACTIVATED'} {licenseInfo?.licenseType ? `(${licenseInfo.licenseType})` : ''}
                </p>
                {licenseInfo?.expiresAt && (
                  <p className="text-xs text-[#9CA3AF]">
                    Expires: {new Date(licenseInfo.expiresAt).toLocaleDateString()} ({licenseInfo.daysRemaining}d left)
                  </p>
                )}
              </div>
              {!licenseInfo?.activated && (
                <button
                  type="button"
                  onClick={startTrial}
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-[#181C26] border border-[#C9A96E]/50 text-[#C9A96E] text-xs font-semibold hover:bg-[#C9A96E]/10"
                >
                  Start 14-Day Free Trial
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[#F5F1E8]">Enter Signed VowLens License Key</label>
              <textarea
                rows={3}
                placeholder="VL1.<payload>.<signature>"
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs font-mono text-[#F5F1E8]"
              />
              <button
                type="button"
                onClick={activateLicense}
                disabled={busy || !licenseKey.trim()}
                className="px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold disabled:opacity-50"
              >
                Activate License Key
              </button>
            </div>

            <div className="pt-4 flex justify-between border-t border-[#2B3142]">
              <button type="button" onClick={() => setStep(2)} className="px-4 py-2 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF]">
                Back
              </button>
              <button type="button" onClick={() => setStep(4)} className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold">
                Continue to Google Drive →
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
              <HardDrive className="w-4 h-4" />
              <span>Photo Backup &amp; Google Drive (Simple Setup)</span>
            </div>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              VowLens already saves every wedding safely on your computer. To also back up photos to your Google Drive with <strong className="text-[#F5F1E8]">zero technical setup</strong>, pick your Windows Google Drive folder (for example <code className="text-[#C9A96E]">G:\My Drive\VowLens</code>), or skip to keep photos on this PC.
            </p>

            {/* Simple Folder Sync Box */}
            <div className="p-4 rounded-xl bg-[#10131C] border border-[#C9A96E]/30 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#F5F1E8]">
                  Option A (Easiest): Choose Google Drive / Backup Folder
                </p>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                  Zero Setup
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Optional: G:\My Drive\VowLens or D:\WeddingBackups"
                  value={syncFolderDir}
                  onChange={(e) => setSyncFolderDir(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] font-mono"
                />
                {typeof window !== 'undefined' && window.vowlensDesktop?.isElectron && (
                  <button
                    type="button"
                    onClick={async () => {
                      const p = await window.vowlensDesktop?.selectFolder('Choose Google Drive or Backup Folder');
                      if (p) setSyncFolderDir(p);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] flex items-center gap-1"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#C9A96E]" />
                    <span>Browse</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || !syncFolderDir.trim()}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      const res = await fetch('/api/drive', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'SET_SYNC_FOLDER', syncFolderDir }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || 'Could not set sync folder');
                      setNotice(`Photos will copy automatically to ${data.syncFolderDir}`);
                    } catch (err: any) {
                      setError(err.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[#C9A96E] !text-[#10131C] font-semibold text-xs disabled:opacity-50"
                >
                  Save Folder
                </button>
              </div>
            </div>

            {/* Option B: Direct Google Sign-In when configured */}
            <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#9CA3AF]">Direct Google Sign-In Status</p>
                <p className="text-sm font-semibold text-[#F5F1E8]">
                  {driveState?.health?.connected ? 'Connected' : 'Optional — Using Computer Storage'}
                </p>
                {driveState?.health?.accountEmail && (
                  <p className="text-xs text-[#C9A96E]">{driveState.health.accountEmail}</p>
                )}
              </div>
              <div className="flex gap-2">
                {driveState?.health?.connected ? (
                  <>
                    <button
                      type="button"
                      onClick={startDriveOAuth}
                      className="px-4 py-2 rounded-lg border border-[#2B3142] text-xs text-[#F5F1E8]"
                    >
                      Reconnect
                    </button>
                    <button
                      type="button"
                      onClick={disconnectDrive}
                      className="px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-xs text-red-300"
                    >
                      Disconnect
                    </button>
                  </>
                ) : driveState?.canConnect || showAdvancedDrive ? (
                  <button
                    type="button"
                    onClick={startDriveOAuth}
                    disabled={busy || (!driveState?.canConnect && !oauthClientId.trim())}
                    className="px-5 py-2.5 rounded-xl bg-[#C9A96E] !text-[#10131C] text-xs font-semibold disabled:opacity-50"
                  >
                    {awaitingDriveOAuth ? 'Waiting for Browser Sign-In...' : 'Sign in with Google'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAdvancedDrive(true)}
                    className="px-3.5 py-2 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF] hover:text-[#F5F1E8]"
                  >
                    Agency OAuth Setup
                  </button>
                )}
              </div>
            </div>

            {showAdvancedDrive && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#10131C]/60 border border-[#2B3142]">
                <input
                  type="text"
                  placeholder="Google OAuth Client ID"
                  value={oauthClientId}
                  onChange={(e) => setOauthClientId(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8]"
                />
                <input
                  type="password"
                  placeholder="Client Secret (optional for Desktop app)"
                  value={oauthClientSecret}
                  onChange={(e) => setOauthClientSecret(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8]"
                />
              </div>
            )}

            <div className="pt-4 flex justify-between border-t border-[#2B3142]">
              <button type="button" onClick={() => setStep(3)} className="px-4 py-2 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF]">
                Back
              </button>
              <button type="button" onClick={() => setStep(5)} className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold">
                {driveState?.health?.connected ? 'Continue to Camera Setup →' : 'Skip for Now (Local Mode) →'}
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
              <Camera className="w-4 h-4" />
              <span>Camera & Tethered Folder Setup</span>
            </div>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Point your tethering software (digiCamControl, Lightroom Classic, NX Tether, or SD card copy) to a monitored
              folder. VowLens waits for camera file writes to finish before indexing faces and syncing.
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={cameraWatchDir}
                onChange={(e) => setCameraWatchDir(e.target.value)}
                placeholder="C:\Users\...\tether_inbox"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs font-mono text-[#F5F1E8]"
              />
              {typeof window !== 'undefined' && window.vowlensDesktop?.isElectron && (
                <button
                  type="button"
                  onClick={browseCameraFolder}
                  className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8] flex items-center gap-1.5"
                >
                  <FolderOpen className="w-4 h-4 text-[#C9A96E]" />
                  <span>Browse</span>
                </button>
              )}
            </div>

            <div className="pt-4 flex justify-between border-t border-[#2B3142]">
              <button type="button" onClick={() => setStep(4)} className="px-4 py-2 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF]">
                Back
              </button>
              <button type="button" onClick={saveCameraSetup} disabled={busy} className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold">
                Save Folder & Verify AI Engine →
              </button>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
                <Cpu className="w-4 h-4" />
                <span>Local AI Face Recognition Engine Verification</span>
              </div>
              <button
                type="button"
                onClick={verifyAiEngine}
                disabled={busy}
                className="px-3.5 py-1.5 rounded-lg bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8]"
              >
                {busy ? 'Checking...' : 'Run Check'}
              </button>
            </div>

            {aiHealth ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142]">
                  <p className="text-[#9CA3AF]">ONNX Runtime CPU</p>
                  <p className="text-sm font-semibold text-emerald-300 mt-1">
                    {aiHealth.onnxRuntimeLoaded ? 'Ready (CPU)' : 'Not Ready'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142]">
                  <p className="text-[#9CA3AF]">YuNet Face Detection</p>
                  <p className="text-sm font-semibold text-[#F5F1E8] mt-1">
                    {aiHealth.yunetPresent ? `Verified (${aiHealth.yunetSizeMB} MB)` : 'Missing'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142]">
                  <p className="text-[#9CA3AF]">SFace 128D Recognition</p>
                  <p className="text-sm font-semibold text-[#F5F1E8] mt-1">
                    {aiHealth.sfacePresent ? `Verified (${aiHealth.sfaceSizeMB} MB)` : 'Missing'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142]">
                  <p className="text-[#9CA3AF]">Host Hardware</p>
                  <p className="text-sm font-semibold text-[#F5F1E8] mt-1">
                    {aiHealth.cpuCores} threads • {aiHealth.totalRamGB} GB RAM
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#9CA3AF]">Click Run Check to verify YuNet, SFace, Sharp, and CPU compatibility.</p>
            )}

            <div className="pt-4 flex justify-between border-t border-[#2B3142]">
              <button type="button" onClick={() => setStep(5)} className="px-4 py-2 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF]">
                Back
              </button>
              <button type="button" onClick={() => setStep(7)} className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold">
                Continue to Demo Event →
              </button>
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 text-[#C9A96E] text-xs font-semibold">
              <Sparkles className="w-4 h-4" />
              <span>Test Event & End-to-End Pipeline Check</span>
            </div>
            <p className="text-xs text-[#9CA3AF]">
              Create a demo event to verify photo import, face detection, 128D embedding indexing, QR generation, and guest selfie search.
            </p>

            <button
              type="button"
              onClick={createDemoEvent}
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold"
            >
              {busy ? 'Creating Demo Event...' : 'Create & Index Demo Event'}
            </button>

            {testImportResult && (
              <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] space-y-3 text-xs">
                <p className="text-emerald-300 font-semibold">{testImportResult}</p>
                {demoEvent?.event?.slug && (
                  <Link
                    href={`/event/${demoEvent.event.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 text-[#C9A96E] hover:underline"
                  >
                    <span>Test Guest Selfie Search Gallery</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}

            <div className="pt-4 flex justify-between border-t border-[#2B3142]">
              <button type="button" onClick={() => setStep(6)} className="px-4 py-2 rounded-xl border border-[#2B3142] text-xs text-[#9CA3AF]">
                Back
              </button>
              <button type="button" onClick={() => setStep(8)} className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold">
                Continue to Completion →
              </button>
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="py-6 text-center space-y-5 max-w-lg mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300 mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="font-serif text-3xl font-bold text-[#F5F1E8]">VowLens Studio Is Ready</h2>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Your studio workspace, local AI face recognition engine, and storage configuration are ready.
              Create your first client event to start importing photos and generating guest QR posters.
            </p>
            <button
              type="button"
              onClick={completeSetup}
              disabled={busy}
              className="px-8 py-3 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-sm hover:bg-[#D8BC87]"
            >
              {busy ? 'Finishing...' : 'Open Studio Dashboard'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
