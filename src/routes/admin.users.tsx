import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search, Ban, CheckCircle2, Shield, Mail, Phone, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatRelativeTime } from "@/lib/format";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsersPage,
});

type ProfileRow = Tables<"profiles"> & { is_blocked: boolean };
type UserStats = { adsCount: number; isAdmin: boolean };

function AdminUsersPage() {
  const [users, setUsers] = useState<ProfileRow[]>([]);
  const [stats, setStats] = useState<Record<string, UserStats>>({});
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<ProfileRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, []);

  const load = async () => {
    setLoading(true);
    const { data: profiles } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    const list = (profiles ?? []) as ProfileRow[];
    setUsers(list);

    // Load roles + ad counts
    const ids = list.map((u) => u.id);
    if (ids.length > 0) {
      const [rolesRes, adsRes] = await Promise.all([
        supabase.from("user_roles").select("user_id, role").in("user_id", ids),
        supabase.from("ads").select("user_id").in("user_id", ids),
      ]);
      const adminSet = new Set(
        (rolesRes.data ?? []).filter((r) => r.role === "admin").map((r) => r.user_id),
      );
      const counts: Record<string, number> = {};
      (adsRes.data ?? []).forEach((a) => {
        counts[a.user_id] = (counts[a.user_id] ?? 0) + 1;
      });
      const map: Record<string, UserStats> = {};
      list.forEach((u) => {
        map[u.id] = { adsCount: counts[u.id] ?? 0, isAdmin: adminSet.has(u.id) };
      });
      setStats(map);
    }
    setLoading(false);
  };

  const toggleBlock = async (user: ProfileRow) => {
    setBusyId(user.id);
    const newVal = !user.is_blocked;
    const { error } = await supabase
      .from("profiles")
      .update({ is_blocked: newVal })
      .eq("id", user.id);
    setBusyId(null);
    setConfirmTarget(null);
    if (error) {
      toast.error("فشل تحديث حالة المستخدم: " + error.message);
      return;
    }
    toast.success(newVal ? "تم حظر المستخدم" : "تم إلغاء الحظر");
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, is_blocked: newVal } : u)));
  };

  const filtered = users.filter((u) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      (u.display_name ?? "").toLowerCase().includes(q) ||
      (u.email ?? "").toLowerCase().includes(q) ||
      (u.whatsapp_number ?? "").includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">المستخدمون</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          إدارة المستخدمين وحظر المخالفين
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="ابحث بالاسم، الإيميل، أو رقم الواتساب..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pr-10"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center text-muted-foreground">
          لا يوجد مستخدمون
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((user) => {
            const s = stats[user.id] ?? { adsCount: 0, isAdmin: false };
            return (
              <div
                key={user.id}
                className={`flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between ${
                  user.is_blocked ? "border-destructive/40 bg-destructive/5" : "border-border"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={user.avatar_url ?? undefined} />
                    <AvatarFallback>
                      {(user.display_name ?? "?").slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{user.display_name ?? "بدون اسم"}</h3>
                      {s.isAdmin && (
                        <Badge className="gap-1 bg-primary/15 text-primary">
                          <Shield className="h-3 w-3" /> أدمن
                        </Badge>
                      )}
                      {user.is_blocked && (
                        <Badge variant="destructive" className="gap-1">
                          <Ban className="h-3 w-3" /> محظور
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {user.email && (
                        <span className="flex items-center gap-1">
                          <Mail className="h-3 w-3" /> {user.email}
                        </span>
                      )}
                      {user.whatsapp_number && (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3" /> {user.whatsapp_number}
                        </span>
                      )}
                      <span>📢 {s.adsCount} إعلان</span>
                      <span>انضم {formatRelativeTime(user.created_at)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  {s.isAdmin ? (
                    <Badge variant="outline" className="text-xs">
                      لا يمكن حظر الأدمن
                    </Badge>
                  ) : user.is_blocked ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void toggleBlock(user)}
                      disabled={busyId === user.id}
                    >
                      <CheckCircle2 className="ml-1 h-4 w-4" />
                      إلغاء الحظر
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setConfirmTarget(user)}
                      disabled={busyId === user.id}
                    >
                      <Ban className="ml-1 h-4 w-4" />
                      حظر
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!confirmTarget} onOpenChange={(o) => !o && setConfirmTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تأكيد الحظر</AlertDialogTitle>
            <AlertDialogDescription>
              سيتم منع <strong>{confirmTarget?.display_name ?? "هذا المستخدم"}</strong> من نشر إعلانات
              جديدة وإرسال رسائل. الإعلانات الحالية تبقى كما هي.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmTarget && void toggleBlock(confirmTarget)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              تأكيد الحظر
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
