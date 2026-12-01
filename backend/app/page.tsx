"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { adminApi, articlesApi } from "@/lib/api";
import { useAuthStore } from "@/lib/store";
import { Users, BookOpen, Upload, BarChart3, TrendingUp, CheckCircle, XCircle, Pencil, Trash2, X, Files } from "lucide-react";
import toast from "react-hot-toast";

export default function AdminPage() {
  const router = useRouter();
  const { user, loading } = useAuthStore();
  const [stats, setStats]         = useState<any>(null);
  const [users, setUsers]         = useState<any[]>([]);
  const [articles, setArticles]   = useState<any[]>([]);
  const [tab, setTab]             = useState<"stats" | "users" | "articles" | "upload">("stats");
  const [uploadMode, setUploadMode] = useState<"single" | "bulk">("bulk");
  const [file, setFile]           = useState<File | null>(null);
  const [title, setTitle]         = useState("");
  const [category, setCategory]   = useState("");
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing]     = useState<any>(null);
  const [saving, setSaving]       = useState(false);

  // Bulk upload state
  const [bulkFile, setBulkFile]           = useState<File | null>(null);
  const [bulkCategory, setBulkCategory]   = useState("");
  const [bulkDate, setBulkDate]           = useState("");
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkResult, setBulkResult]       = useState<{ created: number; titles: string[] } | null>(null);

  useEffect(() => {
    if (!loading && (!user || !user.is_admin)) router.push("/");
  }, [user, loading]);

  const loadArticles = () => adminApi.articles().then((r: any) => setArticles(r.data)).catch(() => {});

  useEffect(() => {
    if (user?.is_admin) {
      adminApi.stats().then((r) => setStats(r.data)).catch(() => {});
      adminApi.users().then((r) => setUsers(r.data)).catch(() => {});
      loadArticles();
    }
  }, [user]);

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this article? This cannot be undone.")) return;
    try {
      await articlesApi.delete(id);
      setArticles((prev) => prev.filter((a) => a.id !== id));
      toast.success("Article deleted");
    } catch {
      toast.error("Delete failed");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await articlesApi.update(editing.id, {
        title: editing.title,
        category: editing.category,
        published_date: editing.published_date || null,
        content: editing.content,
        is_published: editing.is_published,
      });
      setArticles((prev) => prev.map((a) => (a.id === data.id ? data : a)));
      toast.success("Article updated");
      setEditing(null);
    } catch {
      toast.error("Update failed");
    } finally {
      setSaving(false);
    }
  };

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

  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkFile) { toast.error("File required"); return; }
    setBulkUploading(true);
    setBulkResult(null);
    try {
      const { data } = await articlesApi.uploadBulk(bulkFile, bulkCategory || undefined, bulkDate || undefined);
      toast.success(`${data.created} article(s) uploaded and indexed!`);
      setBulkResult(data);
      setBulkFile(null);
      loadArticles();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Bulk upload failed");
    } finally {
      setBulkUploading(false);
    }
  };

  if (!user?.is_admin) return null;

  const tabs = [
    { id: "stats",    label: "Overview", icon: BarChart3 },
    { id: "users",    label: "Users",    icon: Users     },
    { id: "articles", label: "Articles", icon: BookOpen  },
    { id: "upload",   label: "Upload",   icon: Upload    },
  ] as const;

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Admin Panel</h1>

      <div className="flex gap-2 mb-6">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 text-sm px-4 py-2 rounded-lg border transition-colors ${
              tab === id
                ? "bg-brand-600 text-white border-brand-600"
                : "bg-white text-gray-600 border-gray-200 hover:border-brand-200 hover:text-brand-600"
            }`}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {tab === "stats" && stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total Users",    value: stats.total_users,        icon: Users,       color: "text-blue-500",   bg: "bg-blue-50",   goTo: "users"    },
            { label: "Subscribers",    value: stats.subscribed_users,   icon: TrendingUp,  color: "text-brand-500",  bg: "bg-brand-50",  goTo: "users"    },
            { label: "Total Articles", value: stats.total_articles,     icon: BookOpen,    color: "text-purple-500", bg: "bg-purple-50", goTo: "articles" },
            { label: "Published",      value: stats.published_articles, icon: CheckCircle, color: "text-green-500",  bg: "bg-green-50",  goTo: "articles" },
          ].map(({ label, value, icon: Icon, color, bg, goTo }) => (
            <button key={label} onClick={() => setTab(goTo as typeof tab)}
              className="card p-4 text-left hover:border-brand-200 hover:shadow-md transition-all">
              <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg ${bg} mb-3`}>
                <Icon size={17} className={color} />
              </div>
              <p className="text-2xl font-bold text-gray-900">{value ?? "—"}</p>
              <p className="text-sm text-gray-500 mt-0.5">{label}</p>
            </button>
          ))}
        </div>
      )}

      {tab === "users" && (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["ID", "Email", "Name", "Access", "Role", "Actions"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-gray-500 font-medium text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-gray-400 text-xs">{u.id}</td>
                  <td className="px-4 py-3 text-gray-700">{u.email}</td>
                  <td className="px-4 py-3 text-gray-500">{u.full_name || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      u.is_subscribed ? "bg-brand-50 text-brand-600" : "bg-gray-100 text-gray-500"
                    }`}>
                      {u.is_subscribed ? "Full" : "Guest"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      u.is_admin ? "bg-purple-50 text-purple-600" : "bg-gray-100 text-gray-500"
                    }`}>
                      {u.is_admin ? "Admin" : "User"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {u.is_subscribed ? (
                      <button onClick={async () => {
                        try { await adminApi.revokeAccess(u.id); setUsers(p => p.map(x => x.id === u.id ? {...x, is_subscribed: false} : x)); toast.success("Access revoked"); }
                        catch { toast.error("Failed"); }
                      }} className="text-xs text-red-500 hover:underline flex items-center gap-1">
                        <XCircle size={11} /> Revoke
                      </button>
                    ) : (
                      <button onClick={async () => {
                        try { await adminApi.grantAccess(u.id); setUsers(p => p.map(x => x.id === u.id ? {...x, is_subscribed: true} : x)); toast.success("Access granted"); }
                        catch { toast.error("Failed"); }
                      }} className="text-xs text-brand-600 hover:underline flex items-center gap-1">
                        <CheckCircle size={11} /> Grant
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "articles" && (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Title", "Category", "Status", "Published date", "Actions"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-gray-500 font-medium text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-gray-700 max-w-xs truncate">{a.title}</td>
                  <td className="px-4 py-3 text-gray-500">{a.category || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      a.is_published ? "bg-green-50 text-green-600" : "bg-gray-100 text-gray-500"
                    }`}>
                      {a.is_published ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {a.published_date ? new Date(a.published_date).toLocaleDateString() : new Date(a.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <button onClick={() => setEditing(a)} className="text-xs text-brand-600 hover:underline flex items-center gap-1">
                        <Pencil size={11} /> Edit
                      </button>
                      <button onClick={() => handleDelete(a.id)} className="text-xs text-red-500 hover:underline flex items-center gap-1">
                        <Trash2 size={11} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {articles.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No articles yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">Edit article</h2>
              <button onClick={() => setEditing(null)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="input" required />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <input value={editing.category || ""} onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="input" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Published date</label>
                <input type="date" value={editing.published_date || ""} onChange={(e) => setEditing({ ...editing, published_date: e.target.value })}
                  className="input" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Content</label>
                <textarea value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                  rows={10} className="input resize-y" required />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={editing.is_published}
                  onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })} />
                Published
              </label>
              <div className="flex gap-2 pt-2">
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? "Saving…" : "Save changes"}
                </button>
                <button type="button" onClick={() => setEditing(null)} className="btn-secondary flex-1">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === "upload" && (
        <div className="max-w-lg">
          <div className="flex gap-2 mb-4">
            <button onClick={() => setUploadMode("bulk")}
              className={`flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border transition-colors ${
                uploadMode === "bulk"
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-gray-600 border-gray-200 hover:border-brand-200 hover:text-brand-600"
              }`}>
              <Files size={13} /> Bulk upload (H4 headings)
            </button>
            <button onClick={() => setUploadMode("single")}
              className={`flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border transition-colors ${
                uploadMode === "single"
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-gray-600 border-gray-200 hover:border-brand-200 hover:text-brand-600"
              }`}>
              <Upload size={13} /> Single article
            </button>
          </div>

          {uploadMode === "bulk" && (
            <div className="card p-6">
              <h2 className="font-semibold text-gray-900 mb-1">Bulk upload a batch of articles</h2>
              <p className="text-sm text-gray-500 mb-4">
                Upload one file with each article starting on an <code className="bg-gray-100 px-1 rounded">&lt;h4&gt;Title&lt;/h4&gt;</code> heading.
                No need to type a title per article — just pick the issue date once for the whole batch.
              </p>
              <form onSubmit={handleBulkUpload} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Issue / category</label>
                  <input value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)}
                    className="input" placeholder="Issue424" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Published date</label>
                  <input type="date" value={bulkDate} onChange={(e) => setBulkDate(e.target.value)}
                    className="input" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Batch file (.html or .txt with &lt;h4&gt; headings) *</label>
                  <input type="file" accept=".txt,.html,.htm"
                    onChange={(e) => setBulkFile(e.target.files?.[0] || null)}
                    className="input py-1.5 cursor-pointer" required />
                </div>
                <button type="submit" disabled={bulkUploading} className="btn-primary w-full flex items-center justify-center gap-2">
                  <Files size={14} />
                  {bulkUploading ? "Uploading & indexing…" : "Upload batch"}
                </button>
              </form>

              {bulkResult && (
                <div className="mt-5 pt-4 border-t border-gray-100">
                  <p className="text-sm font-medium text-green-600 mb-2">
                    ✓ Created {bulkResult.created} article(s)
                  </p>
                  <ul className="text-xs text-gray-500 space-y-1 max-h-40 overflow-y-auto">
                    {bulkResult.titles.map((t, i) => <li key={i}>• {t}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}

          {uploadMode === "single" && (
            <div className="card p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Upload a single .txt article</h2>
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
                <button type="submit" disabled={uploading} className="btn-primary w-full flex items-center justify-center gap-2">
                  <Upload size={14} />
                  {uploading ? "Uploading & indexing…" : "Upload article"}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
