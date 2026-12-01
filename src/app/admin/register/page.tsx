'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Building2, Mail, Lock, User, MapPin, Phone } from 'lucide-react';
import VowLensLogo from '@/components/VowLensLogo';

export default function AdminRegisterPage() {
  const [form, setForm] = useState({
    studioName: '',
    ownerName: '',
    email: '',
    phone: '',
    location: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not register studio');
      }
      window.location.assign('/admin/onboarding');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-lg rounded-2xl bg-[#181C26] border border-[#2B3142] p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <VowLensLogo theme="dark" size="md" subtitle="Every moment. Every guest. Found." />
          <h1 className="font-serif text-2xl font-bold text-[#F5F1E8] pt-2">
            Register Your Photography Studio
          </h1>
          <p className="text-xs text-[#9CA3AF]">
            Creates an isolated studio workspace with guided Google Drive, camera, and AI onboarding.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="studioName" className="text-xs font-medium text-[#F5F1E8]">
                Studio Name *
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3" />
                <input
                  id="studioName"
                  type="text"
                  required
                  placeholder="e.g. Lumiere Weddings"
                  value={form.studioName}
                  onChange={(e) => setForm({ ...form, studioName: e.target.value })}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ownerName" className="text-xs font-medium text-[#F5F1E8]">
                Owner Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3" />
                <input
                  id="ownerName"
                  type="text"
                  placeholder="Lead Photographer"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="regEmail" className="text-xs font-medium text-[#F5F1E8]">
              Studio Email *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3" />
              <input
                id="regEmail"
                type="email"
                required
                placeholder="hello@yourstudio.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] focus:border-[#C9A96E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="phone" className="text-xs font-medium text-[#F5F1E8]">
                Phone (Optional)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3" />
                <input
                  id="phone"
                  type="tel"
                  placeholder="+1 555 0100"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="location" className="text-xs font-medium text-[#F5F1E8]">
                City / Region (Optional)
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3" />
                <input
                  id="location"
                  type="text"
                  placeholder="City, Country"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] focus:border-[#C9A96E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="regPassword" className="text-xs font-medium text-[#F5F1E8]">
              Password * (min 8 characters)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3" />
              <input
                id="regPassword"
                type="password"
                required
                minLength={8}
                placeholder="Create a strong password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] focus:border-[#C9A96E] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#C9A96E] !text-[#10131C] font-semibold text-sm hover:bg-[#D8BC87] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <span>{loading ? 'Creating Studio Workspace...' : 'Create Studio & Continue Setup'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-4 border-t border-[#2B3142] flex items-center justify-between text-xs text-[#9CA3AF]">
          <span>Already registered?</span>
          <Link href="/admin/login" className="text-[#C9A96E] font-semibold hover:underline">
            Sign In →
          </Link>
        </div>
      </div>
    </div>
  );
}
