'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Plus,
  QrCode,
  ExternalLink,
  Trash2,
  RefreshCw,
  X,
  Download,
  AlertCircle,
  CheckCircle2,
  Search,
  Archive,
  PauseCircle,
  PlayCircle,
  Edit3,
  FileJson,
} from 'lucide-react';

interface WeddingEvent {
  id: string;
  title: string;
  slug: string;
  eventType: string;
  brideName?: string;
  groomName?: string;
  eventDate: string;
  location?: string;
  description?: string;
  photoCount: number;
  faceCount: number;
  usedStorageBytes: number;
  status: string;
  isPublic: boolean;
  allowGuestDownloads: boolean;
  downloadWatermarkedOnly: boolean;
  guestAccessPaused: boolean;
  guestAccess?: {
    privacyMode: string;
    allowEventWideBrowse: boolean;
  };
}

const EVENT_TYPES = [
  'WEDDING',
  'RECEPTION',
  'ENGAGEMENT',
  'MEHENDI',
  'HALDI',
  'SANGEET',
  'BIRTHDAY',
  'CORPORATE',
  'OTHER',
];

export default function AdminEventsPage() {
  const [events, setEvents] = useState<WeddingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'DATE_DESC' | 'DATE_ASC' | 'PHOTOS'>('DATE_DESC');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    title: '',
    eventType: 'WEDDING',
    brideName: '',
    groomName: '',
    eventDate: new Date().toISOString().split('T')[0],
    location: '',
    coverPhoto: '',
    description: '',
    allowGuestDownloads: true,
    downloadWatermarkedOnly: false,
    allowEventWideBrowse: false,
    isPublic: true,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/events');
      if (res.ok) {
        setEvents(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const openCreateModal = () => {
    setEditingId(null);
    setFormError(null);
    setFormData({
      title: '',
      eventType: 'WEDDING',
      brideName: '',
      groomName: '',
      eventDate: new Date().toISOString().split('T')[0],
      location: '',
      coverPhoto: '',
      description: '',
      allowGuestDownloads: true,
      downloadWatermarkedOnly: false,
      allowEventWideBrowse: false,
      isPublic: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (evt: WeddingEvent) => {
    setEditingId(evt.id);
    setFormError(null);
    setFormData({
      title: evt.title,
      eventType: evt.eventType || 'WEDDING',
      brideName: evt.brideName || '',
      groomName: evt.groomName || '',
      eventDate: new Date(evt.eventDate).toISOString().split('T')[0],
      location: evt.location || '',
      coverPhoto: '',
      description: evt.description || '',
      allowGuestDownloads: evt.allowGuestDownloads,
      downloadWatermarkedOnly: evt.downloadWatermarkedOnly,
      allowEventWideBrowse: !!evt.guestAccess?.allowEventWideBrowse,
      isPublic: evt.isPublic,
    });
    setModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const url = editingId ? `/api/events/${editingId}` : '/api/events';
      const method = editingId ? 'PUT' : 'POST';
      const payload = {
        ...formData,
        coverPhoto: formData.coverPhoto.trim() || undefined,
      };
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save event');

      setModalOpen(false);
      showToast(editingId ? `Updated "${formData.title}"` : `Created "${formData.title}"`);
      fetchEvents();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePause = async (evt: WeddingEvent) => {
    const res = await fetch(`/api/events/${evt.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestAccessPaused: !evt.guestAccessPaused }),
    });
    if (res.ok) {
      showToast(evt.guestAccessPaused ? `Guest access resumed for "${evt.title}"` : `Guest access paused for "${evt.title}"`);
      fetchEvents();
    }
  };

  const handleArchiveToggle = async (evt: WeddingEvent) => {
    const nextStatus = evt.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    const res = await fetch(`/api/events/${evt.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      showToast(`${nextStatus === 'ARCHIVED' ? 'Archived' : 'Restored'} "${evt.title}"`);
      fetchEvents();
    }
  };

  const handleDeleteEvent = async (evt: WeddingEvent) => {
    if (!confirm(`Delete event "${evt.title}" metadata locally? Your Google Drive files will NOT be deleted.`)) return;
    const alsoDeleteDrive = confirm(
      'Do you ALSO want to permanently delete the photos for this event from Google Drive? Click Cancel to KEEP Google Drive files safe.'
    );
    const res = await fetch(`/api/events/${evt.id}?deleteDrive=${alsoDeleteDrive}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      showToast(`Deleted "${evt.title}"`);
      fetchEvents();
    }
  };

  const filtered = events
    .filter((evt) => {
      if (statusFilter !== 'ALL' && evt.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          evt.title.toLowerCase().includes(q) ||
          (evt.location || '').toLowerCase().includes(q) ||
          (evt.brideName || '').toLowerCase().includes(q) ||
          (evt.groomName || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'PHOTOS') return b.photoCount - a.photoCount;
      const ta = new Date(a.eventDate).getTime();
      const tb = new Date(b.eventDate).getTime();
      return sortBy === 'DATE_ASC' ? ta - tb : tb - ta;
    });

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto w-full space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-6">
        <div>
          <p className="text-xs text-[#C9A96E] font-medium">Event Management</p>
          <h1 className="font-serif text-3xl font-bold text-[#F5F1E8] mt-1">Events & Galleries</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchEvents}
            aria-label="Refresh events"
            className="p-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-[#9CA3AF] hover:text-[#F5F1E8]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={openCreateModal}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs hover:bg-[#D8BC87]"
          >
            <Plus className="w-4 h-4" />
            <span>Create Event</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Search, Filter, Sort */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search events by title, couple, or venue..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8]"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8]"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PROCESSING">Processing</option>
          <option value="COMPLETED">Completed</option>
          <option value="ARCHIVED">Archived</option>
        </select>

        <select
          aria-label="Sort events"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-3.5 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8]"
        >
          <option value="DATE_DESC">Newest Date First</option>
          <option value="DATE_ASC">Oldest Date First</option>
          <option value="PHOTOS">Most Photos</option>
        </select>
      </div>

      {/* Events List */}
      <div className="rounded-2xl bg-[#181C26] border border-[#2B3142] overflow-hidden">
        {filtered.length === 0 && !loading ? (
          <div className="p-14 text-center space-y-4">
            <Calendar className="w-8 h-8 text-[#C9A96E] mx-auto" />
            <h2 className="font-serif text-xl font-bold text-[#F5F1E8]">No Matching Events</h2>
            <p className="text-xs text-[#9CA3AF] max-w-sm mx-auto">
              Create an event to generate a guest QR code, enable selfie search, and archive photos to Google Drive.
            </p>
            <button
              onClick={openCreateModal}
              className="px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs"
            >
              Create Event
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2B3142] text-[#9CA3AF] bg-[#10131C]/50">
                  <th className="py-3.5 px-5 font-medium">Event</th>
                  <th className="py-3.5 px-4 font-medium">Type & Date</th>
                  <th className="py-3.5 px-4 font-medium">Indexed</th>
                  <th className="py-3.5 px-4 font-medium">Status & Privacy</th>
                  <th className="py-3.5 px-5 font-medium text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B3142]/70">
                {filtered.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#10131C]/40 transition-colors">
                    <td className="py-4 px-5">
                      <p className="font-semibold text-sm text-[#F5F1E8]">{evt.title}</p>
                      <p className="text-[11px] text-[#9CA3AF]">
                        {[evt.brideName, evt.groomName].filter(Boolean).join(' & ') || '—'}
                        {evt.location ? ` • ${evt.location}` : ''}
                      </p>
                    </td>
                    <td className="py-4 px-4">
                      <span className="text-[#C9A96E] font-medium">{evt.eventType}</span>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                        {new Date(evt.eventDate).toLocaleDateString()}
                      </p>
                    </td>
                    <td className="py-4 px-4 tabular-nums">
                      <p className="font-semibold text-[#F5F1E8]">{evt.photoCount} photos</p>
                      <p className="text-[11px] text-[#9CA3AF]">{evt.faceCount} faces</p>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-[#10131C] border border-[#2B3142] text-[#F5F1E8] text-[11px]">
                          {evt.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-[#10131C] border border-[#2B3142] text-[#9CA3AF] text-[11px]">
                          {evt.guestAccessPaused
                            ? 'Paused'
                            : evt.guestAccess?.allowEventWideBrowse
                              ? 'Full Browse'
                              : 'Selfie-Only'}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/event/${evt.slug}`}
                          target="_blank"
                          aria-label={`Open guest gallery for ${evt.title}`}
                          title="Open Guest Gallery"
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-[#F5F1E8]"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                        <a
                          href={`/api/events/${evt.id}/qr?format=png`}
                          download
                          aria-label={`Download QR for ${evt.title}`}
                          title="Download QR PNG"
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-[#C9A96E]"
                        >
                          <QrCode className="w-4 h-4" />
                        </a>
                        <a
                          href={`/api/events/${evt.id}?export=metadata`}
                          download
                          aria-label={`Export metadata for ${evt.title}`}
                          title="Export Metadata JSON"
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-[#F5F1E8]"
                        >
                          <FileJson className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => handleTogglePause(evt)}
                          aria-label={evt.guestAccessPaused ? 'Resume guest access' : 'Pause guest access'}
                          title={evt.guestAccessPaused ? 'Resume Guest Access' : 'Pause Guest Access'}
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-[#C9A96E]"
                        >
                          {evt.guestAccessPaused ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => openEditModal(evt)}
                          aria-label={`Edit ${evt.title}`}
                          title="Edit Event"
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-[#F5F1E8]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleArchiveToggle(evt)}
                          aria-label={evt.status === 'ARCHIVED' ? 'Restore event' : 'Archive event'}
                          title={evt.status === 'ARCHIVED' ? 'Restore Event' : 'Archive Event'}
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-[#F5F1E8]"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteEvent(evt)}
                          aria-label={`Delete ${evt.title}`}
                          title="Delete Event"
                          className="p-2 rounded-lg bg-[#10131C] text-[#9CA3AF] hover:text-red-300"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-[#181C26] border border-[#2B3142] p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2B3142] pb-3">
              <h2 className="font-serif text-xl font-bold text-[#F5F1E8]">
                {editingId ? 'Edit Event' : 'Create New Event'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#F5F1E8]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEvent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[#F5F1E8] font-medium">Event Title *</label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Mehendi & Sangeet"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#F5F1E8]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[#F5F1E8] font-medium">Event Type</label>
                  <select
                    value={formData.eventType}
                    onChange={(e) => setFormData({ ...formData, eventType: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#F5F1E8]"
                  >
                    {EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[#F5F1E8] font-medium">Person / Bride Name</label>
                  <input
                    type="text"
                    value={formData.brideName}
                    onChange={(e) => setFormData({ ...formData, brideName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#F5F1E8]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[#F5F1E8] font-medium">Partner / Groom Name</label>
                  <input
                    type="text"
                    value={formData.groomName}
                    onChange={(e) => setFormData({ ...formData, groomName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#F5F1E8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[#F5F1E8] font-medium">Event Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.eventDate}
                    onChange={(e) => setFormData({ ...formData, eventDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#F5F1E8]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[#F5F1E8] font-medium">Venue / Location</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#F5F1E8]"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142] space-y-2.5">
                <p className="font-semibold text-[#C9A96E]">Privacy & Guest Download Controls</p>
                <label className="flex items-center gap-2.5 cursor-pointer text-[#F5F1E8]">
                  <input
                    type="checkbox"
                    checked={formData.allowGuestDownloads}
                    onChange={(e) => setFormData({ ...formData, allowGuestDownloads: e.target.checked })}
                  />
                  <span>Allow guests to download matched photos</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer text-[#F5F1E8]">
                  <input
                    type="checkbox"
                    checked={formData.downloadWatermarkedOnly}
                    onChange={(e) => setFormData({ ...formData, downloadWatermarkedOnly: e.target.checked })}
                  />
                  <span>Restrict guest downloads to watermarked previews only</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer text-[#F5F1E8]">
                  <input
                    type="checkbox"
                    checked={formData.allowEventWideBrowse}
                    onChange={(e) => setFormData({ ...formData, allowEventWideBrowse: e.target.checked })}
                  />
                  <span>Allow full event-wide gallery browsing (default: Selfie Search Only)</span>
                </label>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#2B3142]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-[#9CA3AF]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold"
                >
                  {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Event & QR'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
