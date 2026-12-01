'use client';

import React, { useState, useEffect } from 'react';
import {
  Palette,
  Building2,
  KeyRound,
  Save,
  Upload,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Image as ImageIcon,
} from 'lucide-react';

export default function BrandingAndProfilePage() {
  const [studioName, setStudioName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [studioLogoUrl, setStudioLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  const [rotatedKey, setRotatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [wmStudioName, setWmStudioName] = useState('VowLens Studio');
  const [wmLogoUrl, setWmLogoUrl] = useState<string | null>(null);
  const [wmFile, setWmFile] = useState<File | null>(null);
  const [opacity, setOpacity] = useState(0.7);
  const [sizePercentage, setSizePercentage] = useState(15);
  const [position, setPosition] = useState('BOTTOM_RIGHT');
  const [applyToAll, setApplyToAll] = useState(true);
  const [allowOriginalDownload, setAllowOriginalDownload] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    Promise.all([fetch('/api/studio/profile'), fetch('/api/branding')])
      .then(async ([pRes, bRes]) => {
        if (pRes.ok) {
          const pData = await pRes.json();
          const st = pData.studio || {};
          setStudioName(st.name || '');
          setOwnerName(st.ownerName || '');
          setPhone(st.phone || '');
          setLocation(st.location || '');
          setStudioLogoUrl(st.logoUrl || null);
        }
        if (bRes.ok) {
          const bData = await bRes.json();
          if (bData.studioName) setWmStudioName(bData.studioName);
          if (bData.logoUrl) setWmLogoUrl(bData.logoUrl);
          if (bData.opacity !== undefined) setOpacity(bData.opacity);
          if (bData.sizePercentage !== undefined) setSizePercentage(bData.sizePercentage);
          if (bData.position) setPosition(bData.position);
          if (bData.applyToAll !== undefined) setApplyToAll(bData.applyToAll);
          if (bData.allowOriginalDownload !== undefined) setAllowOriginalDownload(bData.allowOriginalDownload);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const saveStudioProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving('profile');
    setNotice(null);
    try {
      const res = await fetch('/api/studio/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: studioName, ownerName, phone, location }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update studio profile.');

      if (logoFile) {
        const fd = new FormData();
        fd.append('logo', logoFile);
        fd.append('name', studioName);
        const logoRes = await fetch('/api/studio/profile', { method: 'PUT', body: fd });
        const logoData = await logoRes.json();
        if (!logoRes.ok) throw new Error(logoData.error || 'Could not upload studio logo.');
        setStudioLogoUrl(logoData.studio?.logoUrl || studioLogoUrl);
        setLogoFile(null);
      }

      setNotice({ type: 'success', text: 'Studio profile saved.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(null);
    }
  };

  const handleRotateKey = async () => {
    setSaving('key');
    setNotice(null);
    try {
      const res = await fetch('/api/studio/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ROTATE_INGEST_KEY' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to rotate camera ingest key.');
      setRotatedKey(data.ingestApiKey);
      setNotice({
        type: 'success',
        text: 'New studio ingest key generated. Copy it now — it will not be shown again.',
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(null);
    }
  };

  const saveWatermarkSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving('watermark');
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('studioName', wmStudioName || studioName || 'VowLens Studio');
      fd.append('opacity', String(opacity));
      fd.append('sizePercentage', String(sizePercentage));
      fd.append('position', position);
      fd.append('applyToAll', String(applyToAll));
      fd.append('allowOriginalDownload', String(allowOriginalDownload));
      if (wmFile) fd.append('logo', wmFile);

      const res = await fetch('/api/branding', { method: 'PUT', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update watermark settings.');
      if (data.logoUrl) setWmLogoUrl(data.logoUrl);
      setWmFile(null);
      setNotice({ type: 'success', text: 'Watermark styling saved and applied to future exports.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-[#9CA3AF]">
        Loading studio branding settings...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
          Studio Profile &amp; Watermark Branding
        </h1>
        <p className="text-sm text-[#9CA3AF] mt-1">
          Configure your photography studio identity shown on guest galleries, QR posters, and downloaded photo watermarks.
        </p>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Studio Profile + Ingest API Key */}
        <div className="space-y-6">
          <form
            onSubmit={saveStudioProfile}
            className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center gap-3 border-b border-[#2B3142] pb-4">
              <Building2 className="w-5 h-5 text-[#C9A96E]" />
              <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Studio Identity</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="studio-name" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Studio Display Name
                </label>
                <input
                  id="studio-name"
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div>
                <label htmlFor="studio-owner" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Lead Photographer / Owner
                </label>
                <input
                  id="studio-owner"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div>
                <label htmlFor="studio-phone" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Business Phone
                </label>
                <input
                  id="studio-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div>
                <label htmlFor="studio-location" className="block text-xs text-[#9CA3AF] mb-1.5">
                  City / Location
                </label>
                <input
                  id="studio-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 pt-1">
              {studioLogoUrl && (
                <img
                  src={studioLogoUrl}
                  alt="Studio logo"
                  className="w-12 h-12 rounded-xl object-contain bg-[#10131C] border border-[#2B3142] p-1"
                />
              )}
              <div className="flex-1">
                <label htmlFor="studio-logo-file" className="block text-xs text-[#9CA3AF] mb-1">
                  Studio Header Logo (PNG/JPEG/WebP, max 2 MB)
                </label>
                <input
                  id="studio-logo-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="text-xs text-[#9CA3AF] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#2B3142] file:bg-[#10131C] file:text-[#F5F1E8]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving !== null}
              className="px-5 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving === 'profile' ? 'Saving...' : 'Save Studio Profile'}</span>
            </button>
          </form>

          {/* Ingest Key Management */}
          <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <KeyRound className="w-5 h-5 text-[#C9A96E]" />
              <div>
                <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">
                  Camera Uploader Ingest Key
                </h2>
                <p className="text-xs text-[#9CA3AF]">
                  Stored hashed in SQLite for multi-studio isolation. Rotate to issue a key for external CLI uploaders.
                </p>
              </div>
            </div>

            {rotatedKey && (
              <div className="p-3.5 rounded-xl bg-[#10131C] border border-[#C9A96E]/50 flex items-center justify-between gap-3">
                <code className="text-xs font-mono text-[#C9A96E] break-all">{rotatedKey}</code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(rotatedKey);
                    setCopiedKey(true);
                    setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8] flex items-center gap-1 shrink-0"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleRotateKey}
              disabled={saving !== null}
              className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs font-medium text-[#F5F1E8]"
            >
              {saving === 'key' ? 'Generating...' : 'Rotate Studio Ingest Key'}
            </button>
          </div>
        </div>

        {/* Watermark Configuration */}
        <form
          onSubmit={saveWatermarkSettings}
          className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center gap-3 border-b border-[#2B3142] pb-4">
            <Palette className="w-5 h-5 text-[#C9A96E]" />
            <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">Photo Watermark Settings</h2>
          </div>

          <div>
            <label htmlFor="wm-text" className="block text-xs text-[#9CA3AF] mb-1.5">
              Watermark Signature Text
            </label>
            <input
              id="wm-text"
              type="text"
              value={wmStudioName}
              onChange={(e) => setWmStudioName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wm-opacity" className="block text-xs text-[#9CA3AF] mb-1.5">
                Opacity ({Math.round(opacity * 100)}%)
              </label>
              <input
                id="wm-opacity"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                onChange={(e) => setOpacity(parseFloat(e.target.value))}
                className="w-full accent-[#C9A96E]"
              />
            </div>

            <div>
              <label htmlFor="wm-size" className="block text-xs text-[#9CA3AF] mb-1.5">
                Relative Scale ({sizePercentage}%)
              </label>
              <input
                id="wm-size"
                type="range"
                min={5}
                max={30}
                step={1}
                value={sizePercentage}
                onChange={(e) => setSizePercentage(parseInt(e.target.value, 10))}
                className="w-full accent-[#C9A96E]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="wm-position" className="block text-xs text-[#9CA3AF] mb-1.5">
              Corner Placement
            </label>
            <select
              id="wm-position"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
            >
              <option value="BOTTOM_RIGHT">Bottom Right</option>
              <option value="BOTTOM_LEFT">Bottom Left</option>
              <option value="TOP_RIGHT">Top Right</option>
              <option value="TOP_LEFT">Top Left</option>
              <option value="CENTER">Center Stamp</option>
            </select>
          </div>

          <div>
            <label htmlFor="wm-logo-file" className="block text-xs text-[#9CA3AF] mb-1.5">
              Custom Transparent Watermark PNG (optional)
            </label>
            <div className="flex items-center gap-3">
              <label
                htmlFor="wm-logo-file"
                className="cursor-pointer px-4 py-2 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8] flex items-center gap-2"
              >
                <Upload className="w-3.5 h-3.5 text-[#C9A96E]" />
                <span>{wmFile ? wmFile.name : 'Choose PNG/WebP'}</span>
              </label>
              <input
                id="wm-logo-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => setWmFile(e.target.files?.[0] || null)}
              />
              {wmLogoUrl && (
                <img
                  src={wmLogoUrl}
                  alt="Watermark asset"
                  className="h-9 object-contain bg-[#10131C] rounded-lg px-2 border border-[#2B3142]"
                />
              )}
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-[#F5F1E8]">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToAll}
                onChange={(e) => setApplyToAll(e.target.checked)}
                className="accent-[#C9A96E]"
              />
              <span>Embed watermark on guest preview &amp; download renders</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowOriginalDownload}
                onChange={(e) => setAllowOriginalDownload(e.target.checked)}
                className="accent-[#C9A96E]"
              />
              <span>Default new events to permit clean original downloads when event allows</span>
            </label>
          </div>

          {/* Live Watermark Preview */}
          <div className="relative h-44 rounded-xl overflow-hidden bg-gradient-to-br from-[#23293A] via-[#181C26] to-[#10131C] border border-[#2B3142] flex items-center justify-center">
            <ImageIcon className="w-10 h-10 text-[#2B3142]" />
            <div
              className={`absolute px-3 py-1.5 rounded bg-black/40 backdrop-blur-sm border border-[#C9A96E]/30 text-[#F5F1E8] font-serif text-xs tracking-wide ${
                position === 'TOP_LEFT'
                  ? 'top-3 left-3'
                  : position === 'TOP_RIGHT'
                  ? 'top-3 right-3'
                  : position === 'BOTTOM_LEFT'
                  ? 'bottom-3 left-3'
                  : position === 'CENTER'
                  ? 'inset-0 m-auto w-fit h-fit'
                  : 'bottom-3 right-3'
              }`}
              style={{ opacity }}
            >
              {wmStudioName || 'VowLens Studio'}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving !== null}
            className="w-full py-3 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving === 'watermark' ? 'Saving...' : 'Save Watermark Styling'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
