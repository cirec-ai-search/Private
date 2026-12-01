"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Beaker, User, LogOut, LayoutDashboard, Shield } from "lucide-react";
import { useAuthStore } from "@/lib/store";

export default function Navbar() {
  const { user, logout, fetchMe } = useAuthStore();

  useEffect(() => { fetchMe(); }, []);

  return (
    <nav className="bg-white border-b border-gray-100 sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold text-gray-900">
          <Beaker size={20} className="text-brand-600" />
          ChemKnowledge
        </Link>

        <div className="flex items-center gap-2">
          <Link href="/search" className="text-sm text-gray-600 hover:text-gray-900 px-3 py-1.5 rounded-md hover:bg-gray-50 transition-colors">
            Search
          </Link>
          {!user ? (
            <>
              <Link href="/auth/login" className="btn-secondary text-sm py-1.5">Log in</Link>
              <Link href="/auth/register" className="btn-primary text-sm py-1.5">Sign up</Link>
            </>
          ) : (
            <>
              {user.is_admin && (
                <Link href="/admin" className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-gray-50">
                  <Shield size={15} /> Admin
                </Link>
              )}
              <Link href="/dashboard" className="text-sm text-gray-600 hover:text-gray-900 flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-gray-50">
                <LayoutDashboard size={15} /> Dashboard
              </Link>
              <button onClick={logout} className="text-sm text-gray-500 hover:text-gray-800 flex items-center gap-1 px-2 py-1.5 rounded-md hover:bg-gray-50">
                <LogOut size={15} /> Log out
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
