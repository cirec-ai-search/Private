"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminApi, articlesApi } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import { Users, BookOpen, Upload, BarChart3 } from "lucide-react";
import toast from "react-hot-toast";

export default function AdminPage() {
  const router = useRouter();
  const { user, loading } = useAuthStore();
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [tab, setTab] = useState<"stats" | "users" | "upload">("stats");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!loading && (!user || !user.is_admin)) router.push("/");
  }, [user, loading]);

  useEffect(() => {
    if (user?.is_admin) {
      adminApi.stats().then((r) => setStats(r.data)).catch(() => {});
      adminApi.users().then((r) => setUsers(r.data)).catch(() => {});
    }
  }, [user]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title) { toast.error("File and title required"); return; }
    setUploading(true);
    try {
      await articlesApi.uploadTxt(file, title, category || undefined);
      toast.success("Article uploaded and indexed!");
      setFile(null); setTitle(""); setCategory("");
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
    }
  };

  if (!user?.is_admin) return null;

  const tabs = [
    { id: "stats",  label: "Stats",   icon: BarChart3 },
    { id: "users",  label: "Users",   icon: Users },
    { id: "upload", label: "Upload",  icon: Upload },
  ] as const;

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Admin Panel</h1>

      <div className="flex gap-2 mb-6">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg border transition-colors ${
              tab === id ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
            }`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "stats" && stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total users",    value: stats.total_users,       icon: Users },
            { label: "Subscribers",    value: stats.subscribed_users,  icon: Users },
            { label: "Total articles", value: stats.total_articles,    icon: BookOpen },
            { label: "Published",      value: stats.published_articles, icon: BookOpen },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="card p-4">
              <Icon size={18} className="text-gray-400 mb-2" />
              <p className="text-2xl font-bold text-gray-900">{value}</p>
              <p className="text-sm text-gray-500">{label}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["ID", "Email", "Name", "Access", "Admin", "Actions"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-gray-500 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-400">{u.id}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3 text-gray-500">{u.full_name || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${u.is_subscribed ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                      {u.is_subscribed ? "Full" : "Guest"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${u.is_admin ? "bg-purple-100 text-purple-700" : "bg-gray-100 text-gray-500"}`}>
                      {u.is_admin ? "Admin" : "User"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {u.is_subscribed ? (
                        <button
                          onClick={async () => {
                            try { await adminApi.revokeAccess(u.id); setUsers(prev => prev.map(x => x.id === u.id ? {...x, is_subscribed: false} : x)); toast.success("Access revoked"); }
                            catch { toast.error("Failed"); }
                          }}
                          className="text-xs text-red-600 hover:underline">Revoke</button>
                      ) : (
                        <button
                          onClick={async () => {
                            try { await adminApi.grantAccess(u.id); setUsers(prev => prev.map(x => x.id === u.id ? {...x, is_subscribed: true} : x)); toast.success("Access granted"); }
                            catch { toast.error("Failed"); }
                          }}
                          className="text-xs text-brand-600 hover:underline">Grant</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "upload" && (
        <div className="card p-6 max-w-lg">
          <h2 className="font-semibold text-gray-900 mb-4">Upload .txt article</h2>
          <form onSubmit={handleUpload} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Article title *</label>
              <input value={title} onChange={(e) => setTitle(e.target.value)}
                className="input" placeholder="Benzene: Properties and Hazards" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <input value={category} onChange={(e) => setCategory(e.target.value)}
                className="input" placeholder="Organic Chemistry" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Text file *</label>
              <input type="file" accept=".txt"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="input py-1.5 cursor-pointer" required />
            </div>
            <button type="submit" disabled={uploading} className="btn-primary w-full">
              {uploading ? "Uploading & indexing..." : "Upload article"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
