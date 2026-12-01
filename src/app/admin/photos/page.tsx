'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
  Upload,
  Trash2,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  FolderOpen,
} from 'lucide-react';

export default function AdminPhotosPage() {
  const [photos, setPhotos] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [folderPath, setFolderPath] = useState('');
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    currentFile: string;
    percent: number;
  } | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchEvents = async () => {
    const res = await fetch('/api/events');
    if (res.ok) {
      const data = await res.json();
      setEvents(data);
      if (data.length > 0 && !selectedEventId) {
        setSelectedEventId(data[0].id);
      }
    }
  };

  const fetchPhotos = async () => {
    try {
      setLoading(true);
      const url = selectedEventId
        ? `/api/photos?eventId=${encodeURIComponent(selectedEventId)}&limit=100`
        : '/api/photos?limit=100';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setPhotos(data.photos || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      fetchPhotos();
    } else {
      setLoading(false);
    }
  }, [selectedEventId]);

  const computeFileSha256 = async (file: File): Promise<string> => {
    const buf = await file.arrayBuffer();
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const createWebOptimizedImage = async (
    file: File,
    maxEdge = 2048,
    quality = 0.88
  ): Promise<{ blob: Blob; width: number; height: number }> => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const origW = bitmap.width;
    const origH = bitmap.height;
    const scale = Math.min(1, maxEdge / Math.max(origW, origH));
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image compression failed'))),
        'image/jpeg',
        quality
      );
    });
    return { blob, width: origW, height: origH };
  };

  const processUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(f.name)
    );

    if (files.length === 0) {
      setUploadStatus({ type: 'error', message: 'Select valid JPG, PNG, or WebP images.' });
      return;
    }

    const targetEventId = selectedEventId || (events[0] && events[0].id);
    if (!targetEventId) {
      setUploadStatus({ type: 'error', message: 'Create or select an event before importing.' });
      return;
    }

    setUploading(true);
    setUploadStatus({ type: 'info', message: `Importing ${files.length} photo(s)...` });

    let successCount = 0;
    let duplicateCount = 0;
    let errorCount = 0;
    let lastErrorMsg = '';
    const DIRECT_THRESHOLD_BYTES = 3.2 * 1024 * 1024;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress({
        current: i + 1,
        total: files.length,
        currentFile: file.name,
        percent: Math.round(((i + 1) / files.length) * 100),
      });

      const formData = new FormData();
      formData.append('eventId', targetEventId);
      formData.append('source', 'MANUAL_BATCH');
      formData.append('sourceDevice', 'Studio Import');

      try {
        if (file.size > DIRECT_THRESHOLD_BYTES) {
          const sha256 = await computeFileSha256(file);
          const sessionRes = await fetch('/api/upload/gdrive-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              eventId: targetEventId,
              filename: file.name,
              mimeType: file.type || 'image/jpeg',
              fileSize: file.size,
              sha256,
            }),
          });

          const sessionData = await sessionRes.json().catch(() => ({}));
          if (sessionRes.ok && sessionData.duplicate) {
            duplicateCount++;
            continue;
          }

          let originalDriveFileId = '';
          let originalSafeFilename = '';

          if (sessionRes.ok && sessionData.gdriveConfigured && sessionData.uploadUrl) {
            const putRes = await fetch(sessionData.uploadUrl, {
              method: 'PUT',
              headers: { 'Content-Type': file.type || 'image/jpeg' },
              body: file,
            });
            if (putRes.ok) {
              const driveFile = await putRes.json().catch(() => ({}));
              if (driveFile.id) {
                originalDriveFileId = driveFile.id;
                originalSafeFilename = sessionData.safeFilename || file.name;
              }
            }
          }

          const webImg = await createWebOptimizedImage(file);
          formData.append('file', webImg.blob, file.name);
          formData.append('originalSha256', sha256);
          formData.append('originalFilename', file.name);
          formData.append('originalFileSize', String(file.size));
          formData.append('originalWidth', String(webImg.width));
          formData.append('originalHeight', String(webImg.height));
          if (originalDriveFileId) {
            formData.append('originalDriveFileId', originalDriveFileId);
            formData.append('originalSafeFilename', originalSafeFilename);
          }
        } else {
          formData.append('file', file);
        }

        const res = await fetch('/api/upload/ingest', {
          method: 'POST',
          body: formData,
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          if (data.duplicate) duplicateCount++;
          else successCount++;
        } else {
          errorCount++;
          lastErrorMsg = data.error || `HTTP ${res.status}`;
        }
      } catch (err: any) {
        errorCount++;
        lastErrorMsg = err.message || 'Upload error';
      }
    }

    setUploading(false);
    setUploadProgress(null);
    setUploadStatus({
      type: errorCount === 0 ? 'success' : errorCount < files.length ? 'info' : 'error',
      message: `Imported ${successCount}, skipped ${duplicateCount} duplicate(s), ${errorCount} error(s)${lastErrorMsg ? `: ${lastErrorMsg}` : '.'}`,
    });

    fetchPhotos();
  };

  const handleFolderImport = async () => {
    if (!folderPath.trim() || !selectedEventId) return;
    setUploadStatus({ type: 'info', message: 'Queueing local folder photos for background processing...' });
    const res = await fetch('/api/processing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'IMPORT_FOLDER', eventId: selectedEventId, folder: folderPath, folderPath }),
    });
    const data = await res.json();
    if (res.ok) {
      setUploadStatus({
        type: 'success',
        message: `Queued ${data.queued} photos from folder (${data.skippedUnsupported} unsupported skipped). Monitor progress on the Processing screen.`,
      });
    } else {
      setUploadStatus({ type: 'error', message: data.error || 'Folder import failed.' });
    }
  };

  const handleBrowseFolder = async () => {
    if (window.vowlensDesktop?.selectFolder) {
      const chosen = await window.vowlensDesktop.selectFolder('Choose Folder of Photos to Import');
      if (chosen) setFolderPath(chosen);
    }
  };

  const handleDeletePhoto = async (id: string) => {
    if (!confirm('Remove this photo from the event and connected storage?')) return;
    const res = await fetch('/api/photos', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setPhotos((prev) => prev.filter((p) => p.id !== id));
    }
  };

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto w-full space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-6">
        <div>
          <p className="text-xs text-[#C9A96E] font-medium">Photo Import & Archive</p>
          <h1 className="font-serif text-3xl font-bold text-[#F5F1E8] mt-1">Photo Import</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Target event"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8]"
          >
            {events.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.title} ({evt.photoCount || 0})
              </option>
            ))}
          </select>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || !selectedEventId}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs hover:bg-[#D8BC87] disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            <span>Select Files</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            onChange={(e) => {
              if (e.target.files?.length) processUploadFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>

      {/* Folder Import Bar */}
      <div className="p-4 rounded-2xl bg-[#181C26] border border-[#2B3142] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <span className="text-xs font-medium text-[#9CA3AF] shrink-0">Import Folder:</span>
        <input
          type="text"
          value={folderPath}
          onChange={(e) => setFolderPath(e.target.value)}
          placeholder="C:\Photos\Wedding_Export"
          className="flex-1 px-3.5 py-2 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs font-mono text-[#F5F1E8]"
        />
        {typeof window !== 'undefined' && window.vowlensDesktop?.isElectron && (
          <button
            type="button"
            onClick={handleBrowseFolder}
            className="px-4 py-2 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs text-[#F5F1E8] flex items-center gap-1.5"
          >
            <FolderOpen className="w-4 h-4 text-[#C9A96E]" />
            <span>Browse</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleFolderImport}
          disabled={!folderPath.trim() || !selectedEventId}
          className="px-4 py-2 rounded-xl bg-[#C9A96E] text-[#10131C] text-xs font-semibold disabled:opacity-50"
        >
          Queue Folder
        </button>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) processUploadFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
          isDragging ? 'border-[#C9A96E] bg-[#C9A96E]/10' : 'border-[#2B3142] bg-[#181C26]/50 hover:border-[#C9A96E]/60'
        }`}
      >
        <Upload className="w-6 h-6 text-[#C9A96E] mx-auto mb-2" />
        <p className="text-sm font-medium text-[#F5F1E8]">
          Drag & drop event photos here, or click to select files
        </p>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Supports JPG, PNG, and WebP. Duplicates are skipped via SHA-256; faces are indexed locally and uploaded to your Google Drive.
        </p>
      </div>

      {uploadProgress && (
        <div className="p-4 rounded-xl bg-[#181C26] border border-[#2B3142] space-y-2 text-xs">
          <div className="flex justify-between text-[#F5F1E8]">
            <span>
              Importing {uploadProgress.current} of {uploadProgress.total}: {uploadProgress.currentFile}
            </span>
            <span className="font-mono text-[#C9A96E]">{uploadProgress.percent}%</span>
          </div>
          <div className="w-full bg-[#10131C] rounded-full h-2">
            <div className="bg-[#C9A96E] h-2 rounded-full transition-all" style={{ width: `${uploadProgress.percent}%` }} />
          </div>
        </div>
      )}

      {uploadStatus && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2 ${
            uploadStatus.type === 'success'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-300'
              : uploadStatus.type === 'error'
                ? 'bg-red-500/10 border border-red-500/30 text-red-300'
                : 'bg-[#181C26] border border-[#C9A96E]/40 text-[#C9A96E]'
          }`}
        >
          {uploadStatus.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : uploadStatus.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          )}
          <span>{uploadStatus.message}</span>
        </div>
      )}

      {/* Photo Grid */}
      {loading ? (
        <div className="py-16 text-center text-xs text-[#9CA3AF]">Loading photos...</div>
      ) : photos.length === 0 ? (
        <div className="py-16 text-center rounded-2xl bg-[#181C26] border border-[#2B3142] space-y-2">
          <ImageIcon className="w-8 h-8 text-[#9CA3AF] mx-auto" />
          <p className="text-sm font-semibold text-[#F5F1E8]">No Photos in This Event Yet</p>
          <p className="text-xs text-[#9CA3AF]">Upload files above or enable camera monitoring.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="group relative rounded-xl overflow-hidden bg-[#181C26] border border-[#2B3142] aspect-square"
            >
              <Image
                src={photo.thumbnailUrl || photo.previewUrl}
                alt={photo.filename}
                fill
                sizes="(max-width: 768px) 50vw, 20vw"
                className="object-cover"
              />
              <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#10131C]/80 text-[10px] text-[#F5F1E8] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#C9A96E]" />
                <span>{photo.faceCount}</span>
              </div>
              <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-[#10131C]/90 to-transparent flex items-center justify-between">
                <span className="text-[10px] text-[#F5F1E8] truncate max-w-[120px]">{photo.filename}</span>
                <button
                  onClick={() => handleDeletePhoto(photo.id)}
                  aria-label={`Delete ${photo.filename}`}
                  className="p-1.5 rounded bg-red-500/20 text-red-300 hover:bg-red-500 hover:text-white"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
