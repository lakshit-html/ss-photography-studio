'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Calendar,
  Upload,
  Cpu,
  HardDrive,
  QrCode,
  UserCheck,
  Settings,
  Activity,
  HelpCircle,
  LogOut,
  ExternalLink,
  Sparkles,
  Camera,
} from 'lucide-react';
import VowLensLogo from './VowLensLogo';

interface AdminSidebarProps {
  studioName?: string;
  licenseStatus?: string;
  licenseType?: string | null;
  driveStatus?: string;
  onboardingCompleted?: boolean;
}

export default function AdminSidebar({
  studioName = 'VowLens Studio',
  licenseStatus = 'UNACTIVATED',
  licenseType,
  driveStatus = 'DISCONNECTED',
  onboardingCompleted = true,
}: AdminSidebarProps) {
  const pathname = usePathname();

  const navItems = [
    { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
    { label: 'Events', href: '/admin/events', icon: Calendar },
    { label: 'Photo Import', href: '/admin/photos', icon: Upload },
    { label: 'Processing', href: '/admin/processing', icon: Cpu },
    { label: 'Camera Watch', href: '/admin/tether', icon: Camera },
    { label: 'Storage & Drive', href: '/admin/storage', icon: HardDrive },
    { label: 'QR & Guest Access', href: '/admin/posters', icon: QrCode },
    { label: 'Studio Profile', href: '/admin/branding', icon: UserCheck },
    { label: 'Settings', href: '/admin/settings', icon: Settings },
    { label: 'Diagnostics', href: '/admin/diagnostics', icon: Activity },
    { label: 'Help & About', href: '/admin/help', icon: HelpCircle },
  ];

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.assign('/admin/login');
  };

  return (
    <aside className="w-64 bg-[#181C26] border-r border-[#2B3142] flex flex-col justify-between shrink-0 h-screen sticky top-0 text-[#9CA3AF]">
      <div className="p-5 space-y-5 overflow-y-auto">
        {/* VowLens Product Header */}
        <div className="space-y-3 pb-3 border-b border-[#2B3142]">
          <Link href="/admin" className="block">
            <VowLensLogo theme="dark" size="sm" subtitle="Studio Desktop" />
          </Link>
          <div className="rounded-xl bg-[#10131C] border border-[#2B3142] p-3 space-y-1.5">
            <p className="text-xs font-semibold text-[#F5F1E8] truncate" title={studioName}>
              {studioName}
            </p>
            <div className="flex items-center justify-between text-[11px]">
              <span
                className={`px-2 py-0.5 rounded-md font-medium ${
                  licenseStatus === 'ACTIVE' || licenseStatus === 'GRACE'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-[#B98591]/15 text-[#B98591] border border-[#B98591]/30'
                }`}
              >
                {licenseType || licenseStatus}
              </span>
              <span
                className={`text-[11px] font-medium ${
                  driveStatus === 'CONNECTED' ? 'text-[#C9A96E]' : 'text-[#9CA3AF]'
                }`}
              >
                Drive: {driveStatus === 'CONNECTED' ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>

          {!onboardingCompleted && (
            <Link
              href="/admin/onboarding"
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#C9A96E]/15 border border-[#C9A96E]/40 text-xs text-[#C9A96E] font-medium hover:bg-[#C9A96E]/20 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Finish Guided Setup</span>
              </span>
              <span>→</span>
            </Link>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Studio navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/admin'
                ? pathname === '/admin'
                : pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#C9A96E] text-[#10131C] font-semibold shadow-sm'
                    : 'text-[#9CA3AF] hover:text-[#F5F1E8] hover:bg-[#10131C]/70'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#10131C]' : 'text-[#9CA3AF]'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-[#2B3142] space-y-2 bg-[#181C26]">
        <Link
          href="/admin/onboarding"
          className="flex items-center justify-between text-xs text-[#9CA3AF] hover:text-[#F5F1E8] transition-colors px-2.5 py-1.5 rounded-lg hover:bg-[#10131C]"
        >
          <span>Setup Wizard</span>
          <Sparkles className="w-3.5 h-3.5 text-[#C9A96E]" />
        </Link>
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between text-xs text-[#9CA3AF] hover:text-[#F5F1E8] transition-colors px-2.5 py-1.5 rounded-lg hover:bg-[#10131C]"
        >
          <span>Open Public Site</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-between text-xs text-[#B98591] hover:text-[#F5F1E8] transition-colors px-2.5 py-1.5 rounded-lg hover:bg-[#10131C]"
        >
          <span>Sign Out</span>
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}
