"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store";
import { CheckCircle, Lock, User, BookOpen } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading } = useAuthStore();

  useEffect(() => {
    if (!loading && !user) router.push("/auth/login");
  }, [user, loading]);

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Dashboard</h1>

      {/* Profile */}
      <div className="card p-6 mb-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-brand-100 flex items-center justify-center">
            <User size={22} className="text-brand-600" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">{user.full_name || "—"}</p>
            <p className="text-sm text-gray-500">{user.email}</p>
          </div>
          {user.is_subscribed && (
            <span className="ml-auto flex items-center gap-1 text-sm font-medium text-green-700 bg-green-50 px-3 py-1 rounded-full">
              <CheckCircle size={14} /> Full access
            </span>
          )}
        </div>
      </div>

      {/* Access status */}
      <div className="card p-6 mb-4">
        <div className="flex items-center gap-3">
          <Lock size={20} className={user.is_subscribed ? "text-brand-600" : "text-gray-300"} />
          <div>
            <p className="font-medium text-gray-900">Content access</p>
            <p className="text-sm text-gray-500">
              {user.is_subscribed
                ? "You have full access to all articles and AI-powered search."
                : "You currently have guest access — contact an admin to unlock full access."}
            </p>
          </div>
        </div>
      </div>

      {/* Quick links */}
      <div className="card p-6">
        <p className="font-medium text-gray-900 mb-3">Quick links</p>
        <div className="flex gap-3">
          <Link href="/search" className="btn-secondary flex items-center gap-2 text-sm">
            <BookOpen size={15} /> Browse articles
          </Link>
          {user.is_admin && (
            <Link href="/admin" className="btn-primary flex items-center gap-2 text-sm">
              Admin panel
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
