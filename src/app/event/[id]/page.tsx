'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import JSZip from 'jszip';
import {
  Camera,
  Upload,
  Search,
  Sparkles,
  Download,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  Lock,
  Calendar,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Package,
  ShieldCheck,
  Images,
} from 'lucide-react';
import VowLensLogo from '@/components/VowLensLogo';

interface EventInfo {
  id: string;
  studioName: string;
  studioLogoUrl?: string | null;
  title: string;
  slug: string;
  eventType: string;
  brideName?: string | null;
  groomName?: string | null;
  eventDate: string;
  location?: string | null;
  coverPhoto?: string | null;
  description?: string | null;
  status: string;
  allowGuestDownloads: boolean;
  downloadWatermarkedOnly: boolean;
  requirePrivacyConsent: boolean;
  privacyMode: 'SEARCH_ONLY' | 'EVENT_GALLERY';
  photoCount: number;
  photos: PhotoItem[];
}

interface PhotoItem {
  id: string;
  filename: string;
  originalUrl?: string | null;
  previewUrl: string;
  thumbnailUrl?: string | null;
  similarityScore?: number;
  createdAt: string;
}

const PAGE_SIZE = 24;

export default function GuestEventPage() {
  const params = useParams();
  const idOrSlug = params?.id as string;

  const [event, setEvent] = useState<EventInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'SELFIE' | 'GALLERY'>('SELFIE');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [matchedPhotos, setMatchedPhotos] = useState<PhotoItem[] | null>(null);
  const [allowDownloads, setAllowDownloads] = useState(true);
  const [allowOriginals, setAllowOriginals] = useState(true);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!idOrSlug) return;
    setLoading(true);
    setLoadError(null);
    fetch(`/api/events/${encodeURIComponent(idOrSlug)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'This wedding gallery is unavailable.');
        }
        setEvent(data);
        setAllowDownloads(!!data.allowGuestDownloads);
        setAllowOriginals(!data.downloadWatermarkedOnly);
        if (!data.requirePrivacyConsent) {
          setConsentAccepted(true);
        }
      })
      .catch((err) => {
        setLoadError(err.message || 'Gallery could not be opened.');
      })
      .finally(() => setLoading(false));
  }, [idOrSlug]);

  const activePhotos: PhotoItem[] =
    viewMode === 'GALLERY' && event?.privacyMode === 'EVENT_GALLERY'
      ? event.photos || []
      : matchedPhotos || [];

  const visiblePhotos = activePhotos.slice(0, visibleCount);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((i) => (i === null ? null : (i + 1) % activePhotos.length));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((i) => (i === null ? null : (i - 1 + activePhotos.length) % activePhotos.length));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, activePhotos.length]);

  const startCamera = async () => {
    setSearchError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setSearchError('Camera permission unavailable. Please upload a clear selfie from your phone instead.');
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const vw = video.videoWidth || 720;
    const vh = video.videoHeight || 720;
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      setSelfiePreview(dataUrl);
      setSelfieFile(null);
      stopCamera();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSearchError('Please choose a selfie under 5 MB.');
      return;
    }
    setSearchError(null);
    setSelfieFile(file);
    const reader = new FileReader();
    reader.onload = () => setSelfiePreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const runSelfieMatch = async () => {
    if (!event) return;
    if (event.requirePrivacyConsent && !consentAccepted) {
      setSearchError('Please accept the privacy notice below before searching.');
      return;
    }
    if (!selfieFile && !selfiePreview) {
      setSearchError('Take or upload a clear selfie first.');
      return;
    }

    setSearching(true);
    setSearchError(null);
    setSearchMessage(null);
    setMatchedPhotos(null);
    setVisibleCount(PAGE_SIZE);

    try {
      const fd = new FormData();
      fd.append('eventId', event.id);
      fd.append('consentAccepted', String(consentAccepted));
      if (selfieFile) {
        fd.append('selfie', selfieFile);
      } else if (selfiePreview) {
        fd.append('selfieBase64', selfiePreview);
      }

      const res = await fetch('/api/face/match', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not complete selfie search.');
      }

      setViewMode('SELFIE');
      setAllowDownloads(data.allowGuestDownloads ?? event.allowGuestDownloads);
      setAllowOriginals(data.allowOriginalDownload ?? !event.downloadWatermarkedOnly);
      setMatchedPhotos(data.matches || []);
      setSearchMessage(data.message || null);
    } catch (err: any) {
      setSearchError(err.message || 'Face search failed. Please retry.');
    } finally {
      setSearching(false);
    }
  };

  const getDownloadUrl = (photo: PhotoItem) => {
    if (allowOriginals && photo.originalUrl) {
      return photo.originalUrl.includes('?')
        ? `${photo.originalUrl}&download=true`
        : `${photo.originalUrl}?download=true`;
    }
    return photo.previewUrl;
  };

  const downloadSinglePhoto = async (photo: PhotoItem) => {
    if (!allowDownloads) return;
    try {
      const response = await fetch(getDownloadUrl(photo));
      if (!response.ok) throw new Error('Download unavailable');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = photo.filename || `vowlens-${photo.id}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(photo.previewUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const downloadAllZip = async () => {
    if (!allowDownloads || activePhotos.length === 0) return;
    setDownloadingZip(true);
    setZipProgress('Preparing album archive...');
    try {
      const zip = new JSZip();
      const targetList = activePhotos.slice(0, 60);
      for (let i = 0; i < targetList.length; i++) {
        const photo = targetList[i];
        setZipProgress(`Packing ${i + 1} of ${targetList.length}...`);
        const res = await fetch(getDownloadUrl(photo));
        if (res.ok) {
          const blob = await res.blob();
          const baseName = (photo.filename || `photo-${i + 1}.jpg`).replace(/\.[^.]+$/, '');
          zip.file(`${i + 1}_${baseName}.jpg`, blob);
        }
      }
      setZipProgress('Creating ZIP download...');
      const archive = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archive);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${event?.slug || 'wedding'}-photos.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingZip(false);
      setZipProgress('');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col items-center justify-center p-6 space-y-4">
        <div className="w-10 h-10 rounded-full border-2 border-[#C9A96E] border-t-transparent animate-spin" />
        <p className="text-sm text-[#9CA3AF]">Opening your wedding gallery...</p>
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#181C26] border border-[#2B3142] rounded-3xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#10131C] border border-[#2B3142] flex items-center justify-center mx-auto text-[#C9A96E]">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-serif font-bold text-[#F5F1E8]">Gallery Unavailable</h1>
          <p className="text-sm text-[#9CA3AF] leading-relaxed">
            {loadError || 'This gallery could not be found or guest access has been closed.'}
          </p>
          <Link
            href="/"
            className="inline-flex px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs"
          >
            Return to VowLens
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      {/* Studio & VowLens Guest Header */}
      <header className="sticky top-0 z-40 bg-[#10131C]/90 backdrop-blur-md border-b border-[#2B3142] px-4 sm:px-8 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {event.studioLogoUrl ? (
              <img
                src={event.studioLogoUrl}
                alt={event.studioName}
                className="w-9 h-9 rounded-lg object-contain bg-[#181C26] border border-[#2B3142] p-0.5 shrink-0"
              />
            ) : (
              <VowLensLogo variant="icon" size="sm" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#C9A96E] truncate">{event.studioName}</p>
              <p className="text-xs text-[#9CA3AF] truncate">{event.title}</p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#9CA3AF] px-3 py-1 rounded-full bg-[#181C26] border border-[#2B3142]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C9A96E]" />
            <span>Private VowLens Guest Search</span>
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-10">
        {/* Event Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-[#181C26] border border-[#2B3142] p-6 sm:p-10 text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C9A96E]/10 border border-[#C9A96E]/30 text-[#C9A96E] text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{event.eventType}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-bold text-[#F5F1E8] tracking-tight">
            {event.title}
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm text-[#9CA3AF]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#C9A96E]" />
              {new Date(event.eventDate).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#C9A96E]" />
                {event.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Images className="w-4 h-4 text-[#C9A96E]" />
              {event.photoCount} photos indexed
            </span>
          </div>

          {event.privacyMode === 'EVENT_GALLERY' && (
            <div className="pt-2 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('SELFIE')}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  viewMode === 'SELFIE'
                    ? 'bg-[#C9A96E] text-[#10131C]'
                    : 'bg-[#10131C] text-[#9CA3AF] border border-[#2B3142]'
                }`}
              >
                Find My Photos
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('GALLERY');
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  viewMode === 'GALLERY'
                    ? 'bg-[#C9A96E] text-[#10131C]'
                    : 'bg-[#10131C] text-[#9CA3AF] border border-[#2B3142]'
                }`}
              >
                All Event Photos ({event.photos.length})
              </button>
            </div>
          )}
        </section>

        {/* Selfie Search Box */}
        {viewMode === 'SELFIE' && (
          <section className="max-w-xl mx-auto bg-[#181C26] border border-[#2B3142] rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="text-center space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-serif font-semibold text-[#F5F1E8]">
                Take or Upload a Quick Selfie
              </h2>
              <p className="text-xs sm:text-sm text-[#9CA3AF]">
                Face straight toward the camera in clear light to find every moment you appear in.
              </p>
            </div>

            {/* Camera / Preview Viewport */}
            {cameraActive ? (
              <div className="space-y-4">
                <div className="relative aspect-square max-w-xs mx-auto rounded-2xl overflow-hidden bg-black border-2 border-[#C9A96E]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </div>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={captureSelfie}
                    className="px-6 py-3 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture Selfie</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-4 py-3 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#9CA3AF]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : selfiePreview ? (
              <div className="space-y-4 text-center">
                <div className="relative w-44 h-44 mx-auto rounded-2xl overflow-hidden border-2 border-[#C9A96E] bg-[#10131C]">
                  <img src={selfiePreview} alt="Your selfie preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setSelfiePreview(null);
                      setSelfieFile(null);
                      setMatchedPhotos(null);
                    }}
                    aria-label="Clear selfie"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-[#F5F1E8] hover:bg-black"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={runSelfieMatch}
                    disabled={searching || (event.requirePrivacyConsent && !consentAccepted)}
                    className="px-6 py-3 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {searching ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Searching Album...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" />
                        <span>Find My Photos</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelfiePreview(null);
                      setSelfieFile(null);
                    }}
                    className="px-4 py-3 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8]"
                  >
                    Retake
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={startCamera}
                  className="py-4 px-5 rounded-2xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-sm flex items-center justify-center gap-2 transition-colors min-h-[52px]"
                >
                  <Camera className="w-5 h-5" />
                  <span>Use Phone Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-4 px-5 rounded-2xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-[#F5F1E8] font-medium text-sm flex items-center justify-center gap-2 transition-colors min-h-[52px]"
                >
                  <Upload className="w-5 h-5 text-[#C9A96E]" />
                  <span>Upload Selfie</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                  aria-label="Upload selfie photo"
                />
              </div>
            )}

            {/* Explicit Biometric Consent Notice */}
            {event.requirePrivacyConsent && (
              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#9CA3AF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 accent-[#C9A96E]"
                />
                <span>
                  I consent to temporary facial matching against this wedding event. My selfie is evaluated in memory and discarded immediately without being saved.
                </span>
              </label>
            )}

            {searchError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{searchError}</span>
              </div>
            )}
          </section>
        )}

        {/* Results / Event Gallery */}
        {(viewMode === 'GALLERY' || matchedPhotos !== null) && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#F5F1E8]">
                  {viewMode === 'GALLERY' ? 'Event Gallery' : 'Your Matched Moments'}
                </h2>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  {activePhotos.length > 0
                    ? `Showing ${visiblePhotos.length} of ${activePhotos.length} photo(s)`
                    : searchMessage || 'No matching photographs found yet.'}
                </p>
              </div>

              {allowDownloads && activePhotos.length > 0 && (
                <button
                  type="button"
                  onClick={downloadAllZip}
                  disabled={downloadingZip}
                  className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Package className="w-4 h-4" />
                  <span>{downloadingZip ? zipProgress : `Download ZIP (${Math.min(activePhotos.length, 60)})`}</span>
                </button>
              )}
            </div>

            {activePhotos.length === 0 ? (
              <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-10 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-[#9CA3AF] mx-auto" />
                <p className="text-sm text-[#F5F1E8] font-medium">No matches yet</p>
                <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
                  {searchMessage ||
                    'Try another selfie facing the camera in even lighting, or check back later as new wedding photos finish indexing.'}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {visiblePhotos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="group relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxIdx(idx)}
                        className="w-full h-full block focus-visible:outline-none"
                        aria-label={`View ${photo.filename}`}
                      >
                        <img
                          src={photo.thumbnailUrl || photo.previewUrl}
                          alt={photo.filename}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </button>

                      {allowDownloads && (
                        <button
                          type="button"
                          onClick={() => downloadSinglePhoto(photo)}
                          aria-label={`Download ${photo.filename}`}
                          className="absolute bottom-2.5 right-2.5 p-2.5 rounded-xl bg-[#10131C]/85 border border-[#2B3142] text-[#F5F1E8] hover:text-[#C9A96E] backdrop-blur-sm transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {visibleCount < activePhotos.length && (
                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                      className="px-6 py-3 rounded-xl bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs font-semibold text-[#F5F1E8]"
                    >
                      Load More Photos ({activePhotos.length - visibleCount} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>

      {/* Lightbox Modal */}
      {lightboxIdx !== null && activePhotos[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo lightbox preview"
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 p-3 rounded-full bg-[#181C26] border border-[#2B3142] text-[#F5F1E8] hover:border-[#C9A96E]"
          >
            <X className="w-5 h-5" />
          </button>

          {activePhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx - 1 + activePhotos.length) % activePhotos.length)}
                aria-label="Previous photo"
                className="absolute left-3 sm:left-6 p-3 rounded-full bg-[#181C26]/90 border border-[#2B3142] text-[#F5F1E8] hover:border-[#C9A96E]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxIdx((lightboxIdx + 1) % activePhotos.length)}
                aria-label="Next photo"
                className="absolute right-3 sm:right-6 p-3 rounded-full bg-[#181C26]/90 border border-[#2B3142] text-[#F5F1E8] hover:border-[#C9A96E]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div className="max-w-4xl w-full flex flex-col items-center space-y-4">
            <img
              src={activePhotos[lightboxIdx].previewUrl}
              alt={activePhotos[lightboxIdx].filename}
              className="max-h-[78vh] w-auto object-contain rounded-xl"
            />
            <div className="flex items-center justify-between gap-4 text-xs text-[#9CA3AF]">
              <span>
                {lightboxIdx + 1} / {activePhotos.length}
              </span>
              {allowDownloads && (
                <button
                  type="button"
                  onClick={() => downloadSinglePhoto(activePhotos[lightboxIdx])}
                  className="px-4 py-2 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>{allowOriginals ? 'Download Original' : 'Download Photo'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-[#2B3142] py-6 px-6 text-center text-xs text-[#9CA3AF]">
        <p>
          Gallery hosted by <span className="text-[#F5F1E8]">{event.studioName}</span> &bull; Powered by{' '}
          <span className="text-[#C9A96E]">VowLens</span> — Every moment. Every guest. Found.
        </p>
      </footer>
    </div>
  );
}
