'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Mail, AlertCircle, ArrowRight } from 'lucide-react';
import VowLensLogo from '@/components/VowLensLogo';

function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid credentials');
      }

      const meRes = await fetch('/api/auth/me');
      const meData = await meRes.json().catch(() => null);
      if (meData?.studio && !meData.studio.onboardingCompleted) {
        window.location.assign('/admin/onboarding');
      } else {
        window.location.assign(nextPath.startsWith('/admin') ? nextPath : '/admin');
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md rounded-2xl bg-[#181C26] border border-[#2B3142] p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <VowLensLogo theme="dark" size="md" subtitle="Every moment. Every guest. Found." />
          <div className="pt-2">
            <h1 className="font-serif text-2xl font-bold text-[#F5F1E8]">Studio Sign In</h1>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Access your isolated VowLens Studio workspace, Google Drive archive, and event galleries.
            </p>
          </div>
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
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-medium text-[#F5F1E8]">
              Studio Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-3" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="studio@yourdomain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] placeholder:text-[#9CA3AF]/50 focus:border-[#C9A96E] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="text-xs font-medium text-[#F5F1E8]">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-3" />
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8] placeholder:text-[#9CA3AF]/50 focus:border-[#C9A96E] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#C9A96E] !text-[#10131C] font-semibold text-sm hover:bg-[#D8BC87] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <span>{loading ? 'Signing In...' : 'Sign In to VowLens'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-4 border-t border-[#2B3142] flex items-center justify-between text-xs text-[#9CA3AF]">
          <span>New photography studio?</span>
          <Link href="/admin/register" className="text-[#C9A96E] font-semibold hover:underline">
            Create Studio Account →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#10131C]" />}>
      <LoginForm />
    </Suspense>
  );
}
