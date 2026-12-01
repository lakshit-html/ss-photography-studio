'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Minus, Square, X, ShieldCheck } from 'lucide-react';
import AdminSidebar from './AdminSidebar';

declare global {
  interface Window {
    vowlensDesktop?: {
      isElectron: boolean;
      platform: string;
      version: string;
      minimize: () => Promise<void>;
      maximizeToggle: () => Promise<void>;
      close: () => Promise<void>;
      selectFolder: (title?: string) => Promise<string | null>;
      openExternalSafe: (url: string) => Promise<boolean>;
      exportDiagnostics: (jsonContent: string) => Promise<string | null>;
    };
  }
}

export default function AdminShell({
  children,
  initialAuth,
}: {
  children: React.ReactNode;
  initialAuth: {
    authenticated: boolean;
    studioName?: string;
    licenseStatus?: string;
    licenseType?: string | null;
    driveStatus?: string;
    onboardingCompleted?: boolean;
  };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isDesktop, setIsDesktop] = useState(false);
  const [meta, setMeta] = useState(initialAuth);

  const isAuthPage = pathname === '/admin/login' || pathname === '/admin/register';

  useEffect(() => {
    setIsDesktop(!!window.vowlensDesktop?.isElectron);
  }, []);

  useEffect(() => {
    if (isAuthPage) return;

    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !data.authenticated) {
          router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        setMeta({
          authenticated: true,
          studioName: data.studio?.name || data.user?.name || 'VowLens Studio',
          licenseStatus: data.license?.status || 'UNACTIVATED',
          licenseType: data.license?.licenseType || null,
          driveStatus: data.drive?.status || 'DISCONNECTED',
          onboardingCompleted: data.studio?.onboardingCompleted ?? true,
        });
      })
      .catch(() => {
        if (!initialAuth.authenticated) {
          router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
        }
      });
  }, [isAuthPage, initialAuth.authenticated, pathname, router]);

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      {isDesktop && (
        <div
          className="h-9 bg-[#0B0E15] border-b border-[#2B3142] px-4 flex items-center justify-between select-none shrink-0"
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        >
          <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C9A96E]" />
            <span className="font-medium text-[#F5F1E8]">VowLens Studio</span>
            <span className="text-[#9CA3AF]/70">• Windows Desktop</span>
          </div>
          <div
            className="flex items-center gap-1"
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          >
            <button
              onClick={() => window.vowlensDesktop?.minimize()}
              aria-label="Minimize window"
              className="p-1.5 rounded hover:bg-[#181C26] text-[#9CA3AF] hover:text-[#F5F1E8]"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => window.vowlensDesktop?.maximizeToggle()}
              aria-label="Maximize or restore window"
              className="p-1.5 rounded hover:bg-[#181C26] text-[#9CA3AF] hover:text-[#F5F1E8]"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              onClick={() => window.vowlensDesktop?.close()}
              aria-label="Close window"
              className="p-1.5 rounded hover:bg-red-500/20 text-[#9CA3AF] hover:text-red-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-w-0">
        <AdminSidebar
          studioName={meta.studioName}
          licenseStatus={meta.licenseStatus}
          licenseType={meta.licenseType}
          driveStatus={meta.driveStatus}
          onboardingCompleted={meta.onboardingCompleted}
        />
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-[#10131C]">
          {children}
        </main>
      </div>
    </div>
  );
}
