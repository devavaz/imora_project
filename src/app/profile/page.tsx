"use client";

import { useState, useRef, useCallback, useEffect, useMemo, Fragment } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Navbar from "@/components/Navbar";
import AnimatedNumber from "@/components/AnimatedNumber";

import { useAuth } from "@/context/AuthContext";
import Link from "next/link";
import {
  Star,
  Lightning,
  Trophy,
  ChartLineUp,
  ArrowRight,
  Crown,
  Medal,
  CheckCircle,
  Fire,
  Flame,
  Certificate,
  Shield,
  Seal,
  ShareNetwork,
  Copy,
  Lock,
  BookOpen,
  MathOperations,
  PencilLine,
  Cube,
  Target,
  Sparkle,
  CalendarBlank,
  Timer,
  Crosshair,
  ClockCounterClockwise,
  Exam,
  FlagCheckered,
  DownloadSimple,
  X,
  SignOut,
  ListChecks,
  Plus,
  Trash,
  NotePencil,
  BookmarkSimple,
  Clock,
  GraduationCap,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";

/* ─── Data ─── */

// Initial data structure for the profile
interface UserProfile {
  xp: number;
  level: number;
  streak: number;
  longest_streak: number;
  joined_date?: string;
  last_active_date?: string;
}


const leagues = {
  bronze:  { label: "Bronze",  color: "text-amber-700", bg: "bg-border", border: "border-amber-300/50", icon: Shield,  next: "Silver",  minXP: 0,    xpNeeded: 500   },
  silver:  { label: "Silver",  color: "text-gray-500",  bg: "bg-gray-100", border: "border-gray-300/50",  icon: Medal,   next: "Gold",    minXP: 500,  xpNeeded: 1000  },
  gold:    { label: "Gold",    color: "text-amber-500", bg: "bg-amber-50", border: "border-amber-200/50", icon: Crown,   next: "Diamond", minXP: 1000, xpNeeded: 3000  },
  diamond: { label: "Diamond", color: "text-cyan-500",  bg: "bg-cyan-50",  border: "border-cyan-200/50",  icon: Trophy,  next: "Master",  minXP: 3000, xpNeeded: 5000  },
  master:  { label: "Master",  color: "text-violet-500",bg: "bg-violet-50",border: "border-violet-200/50",icon: Star,    next: null,      minXP: 5000, xpNeeded: 10000 },
};

const studyPlanDays: { day: string; topic: string; mode: string; href: string; icon: Icon; color: string; bg: string }[] = [
  { day: "Mon", topic: "Algebra",    mode: "Question Bank",  href: "/tests", icon: Lightning,  color: "text-violet-500", bg: "bg-violet-500/10" },
  { day: "Tue", topic: "Writing",    mode: "Question Bank",  href: "/tests", icon: PencilLine, color: "text-coral",      bg: "bg-coral/10" },
  { day: "Wed", topic: "Geometry",   mode: "Question Bank",  href: "/tests", icon: Cube,       color: "text-amber-500",  bg: "bg-amber-500/10" },
  { day: "Thu", topic: "Full Test",  mode: "Practice Test",  href: "/tests",     icon: Exam,       color: "text-blue",       bg: "bg-blue/10" },
  { day: "Fri", topic: "Writing",    mode: "Question Bank",  href: "/tests", icon: PencilLine, color: "text-coral",      bg: "bg-coral/10" },
  { day: "Sat", topic: "Reading",    mode: "Question Bank",  href: "/tests", icon: Target,     color: "text-violet-500", bg: "bg-violet-500/10" },
  { day: "Sun", topic: "Review",     mode: "Question Bank",  href: "/tests", icon: Fire,       color: "text-primary",    bg: "bg-primary/10" },
];

/* ─── Helpers ─── */

const HEATMAP_WEEKS = 20;
/** Default IELTS overall band goal (0–9). */
const BAND_TARGET = 7.5;
const heatmapColors = ["bg-gray-100", "bg-primary/20", "bg-primary/45", "bg-primary"];
type CertData = { title: string; date?: string };

function drawCertificate(canvas: HTMLCanvasElement, cert: CertData, userName: string) {
  const W = 1400;
  const H = 980;
  const s = 2;
  canvas.width = W * s;
  canvas.height = H * s;
  canvas.style.width = "";
  canvas.style.height = "";
  const ctx = canvas.getContext("2d")!;
  ctx.scale(s, s);
  ctx.textAlign = "center";

  const certId = "DLN-" + Math.random().toString(36).slice(2, 8).toUpperCase();

  /* ── helpers ── */
  function fadeHLine(y: number, x1: number, x2: number, color: string, w = 1) {
    const base = color.length > 7 ? color.slice(0, 7) : color;
    const g = ctx.createLinearGradient(x1, 0, x2, 0);
    g.addColorStop(0, base + "00");
    g.addColorStop(0.2, color);
    g.addColorStop(0.8, color);
    g.addColorStop(1, base + "00");
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
  }

  function drawStar5(cx: number, cy: number, outerR: number, innerR: number) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.closePath();
  }

  function drawLaurelBranch(cx: number, cy: number, flip: boolean) {
    ctx.save();
    ctx.translate(cx, cy);
    if (flip) ctx.scale(-1, 1);
    ctx.strokeStyle = "#C8A84E";
    ctx.fillStyle = "#C8A84E20";
    ctx.lineWidth = 1.2;

    const leaves = 7;
    for (let i = 0; i < leaves; i++) {
      const t = i / (leaves - 1);
      const stemX = t * 42;
      const stemY = -t * 55;
      const leafAngle = -0.6 + t * 0.3;
      const leafLen = 10 - t * 2;
      ctx.save();
      ctx.translate(stemX, stemY);
      ctx.rotate(leafAngle);
      ctx.beginPath();
      ctx.ellipse(0, 0, leafLen, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(20, -25, 42, -55);
    ctx.stroke();
    ctx.restore();
  }

  /* ── 1. cream background ── */
  const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7);
  bgGrad.addColorStop(0, "#FFFDF7");
  bgGrad.addColorStop(1, "#FBF8F0");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  /* ── 2. subtle paper texture ── */
  ctx.save();
  ctx.globalAlpha = 0.018;
  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    ctx.fillStyle = Math.random() > 0.5 ? "#000" : "#C8A84E";
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.restore();

  /* ── 3. gold border system ── */
  const brd = 28;
  ctx.strokeStyle = "#C8A84E";
  ctx.lineWidth = 3;
  ctx.strokeRect(brd, brd, W - brd * 2, H - brd * 2);

  ctx.strokeStyle = "#C8A84E50";
  ctx.lineWidth = 0.8;
  ctx.strokeRect(brd + 8, brd + 8, W - (brd + 8) * 2, H - (brd + 8) * 2);

  ctx.strokeStyle = "#C8A84E30";
  ctx.lineWidth = 0.5;
  ctx.strokeRect(brd + 13, brd + 13, W - (brd + 13) * 2, H - (brd + 13) * 2);

  /* ── 4. corner filigrees ── */
  const filigreeCorners: [number, number, number][] = [
    [brd + 6, brd + 6, 0],
    [W - brd - 6, brd + 6, Math.PI / 2],
    [W - brd - 6, H - brd - 6, Math.PI],
    [brd + 6, H - brd - 6, (3 * Math.PI) / 2],
  ];
  for (const [fx, fy, rot] of filigreeCorners) {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(rot);
    ctx.strokeStyle = "#C8A84E";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(50, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 50);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = "#C8A84E";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* ── 5. top gold band ── */
  const bandY = 62;
  const bandH = 56;
  const bandGrad = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
  bandGrad.addColorStop(0, "#C8A84E08");
  bandGrad.addColorStop(0.5, "#C8A84E12");
  bandGrad.addColorStop(1, "#C8A84E05");
  ctx.fillStyle = bandGrad;
  ctx.fillRect(brd + 14, bandY, W - (brd + 14) * 2, bandH);

  fadeHLine(bandY, 120, W - 120, "#C8A84E", 0.6);
  fadeHLine(bandY + bandH, 120, W - 120, "#C8A84E", 0.6);

  /* ── 6. "IMORA" logotype ── */
  ctx.fillStyle = "#1A1A2E";
  ctx.font = "800 18px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "8px";
  ctx.fillText("IMORA", W / 2, bandY + 35);
  ctx.letterSpacing = "0px";

  /* ── 7. main title ── */
  ctx.fillStyle = "#C8A84E";
  ctx.font = "300 13px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "10px";
  ctx.fillText("CERTIFICATE OF COMPLETION", W / 2, 170);
  ctx.letterSpacing = "0px";

  fadeHLine(185, 320, W - 320, "#C8A84E70", 0.5);

  /* ── 8. decorative diamond divider ── */
  const diaY = 195;
  ctx.fillStyle = "#C8A84E";
  ctx.save();
  ctx.translate(W / 2, diaY);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();
  fadeHLine(diaY, W / 2 - 100, W / 2 - 10, "#C8A84E60", 0.5);
  fadeHLine(diaY, W / 2 + 10, W / 2 + 100, "#C8A84E60", 0.5);

  /* ── 9. "This certifies that" ── */
  ctx.fillStyle = "#8A8A8A";
  ctx.font = "italic 300 16px Georgia, 'Times New Roman', serif";
  ctx.fillText("This is to certify that", W / 2, 250);

  /* ── 10. recipient name ── */
  ctx.fillStyle = "#1A1A2E";
  ctx.font = "700 52px Inter, system-ui, sans-serif";
  ctx.fillText(userName, W / 2, 325);

  const nameW = ctx.measureText(userName).width;
  const ulY = 340;
  const goldLine = ctx.createLinearGradient(W / 2 - nameW / 2 - 40, 0, W / 2 + nameW / 2 + 40, 0);
  goldLine.addColorStop(0, "#C8A84E00");
  goldLine.addColorStop(0.15, "#C8A84E");
  goldLine.addColorStop(0.85, "#C8A84E");
  goldLine.addColorStop(1, "#C8A84E00");
  ctx.strokeStyle = goldLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - nameW / 2 - 40, ulY);
  ctx.lineTo(W / 2 + nameW / 2 + 40, ulY);
  ctx.stroke();

  /* ── 11. body text ── */
  ctx.fillStyle = "#6B6B6B";
  ctx.font = "400 16px Inter, system-ui, sans-serif";
  ctx.fillText("has successfully completed all lessons in", W / 2, 395);

  /* ── 12. course title ── */
  ctx.fillStyle = "#1A1A2E";
  ctx.font = "600 36px Inter, system-ui, sans-serif";
  ctx.fillText(cert.title, W / 2, 455);

  /* ── 13. platform line ── */
  ctx.fillStyle = "#9A9A9A";
  ctx.font = "400 14px Inter, system-ui, sans-serif";
  ctx.fillText("on the Imora IELTS Preparation Platform", W / 2, 500);

  /* ── 14. date ── */
  if (cert.date) {
    ctx.fillStyle = "#AAAAAA";
    ctx.font = "400 13px Inter, system-ui, sans-serif";
    ctx.fillText("Issued " + cert.date, W / 2, 545);
  }

  /* ── 15. divider before seal area ── */
  fadeHLine(580, 280, W - 280, "#C8A84E40", 0.5);

  /* ── 16. gold wax seal ── */
  const sealCx = W / 2;
  const sealCy = 670;
  const sealR = 54;

  // Seal shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.08)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealR, 0, Math.PI * 2);
  ctx.fillStyle = "#C8A84E";
  ctx.fill();
  ctx.restore();

  // Seal gradient
  const sealGrad = ctx.createRadialGradient(sealCx - 10, sealCy - 10, 0, sealCx, sealCy, sealR);
  sealGrad.addColorStop(0, "#E8D48B");
  sealGrad.addColorStop(0.5, "#C8A84E");
  sealGrad.addColorStop(1, "#A8863A");
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealR, 0, Math.PI * 2);
  ctx.fillStyle = sealGrad;
  ctx.fill();

  // Seal inner rings
  ctx.strokeStyle = "#FFFFFF30";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealR - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealR - 10, 0, Math.PI * 2);
  ctx.stroke();

  // Notch ring
  ctx.strokeStyle = "#FFFFFF25";
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI * 2) / 36;
    const r1 = sealR - 12;
    const r2 = sealR - 15;
    ctx.beginPath();
    ctx.moveTo(sealCx + r1 * Math.cos(a), sealCy + r1 * Math.sin(a));
    ctx.lineTo(sealCx + r2 * Math.cos(a), sealCy + r2 * Math.sin(a));
    ctx.stroke();
  }

  // Star in seal
  ctx.fillStyle = "#FFFFFFD0";
  drawStar5(sealCx, sealCy, 22, 10);
  ctx.fill();

  // "VERIFIED" text around seal
  ctx.save();
  ctx.fillStyle = "#FFFFFF80";
  ctx.font = "600 7px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "3px";
  const verText = "· VERIFIED · AUTHENTIC ·";
  const textR = sealR - 18;
  for (let i = 0; i < verText.length; i++) {
    const a = -Math.PI / 2 + (i / verText.length) * Math.PI * 2;
    ctx.save();
    ctx.translate(sealCx + textR * Math.cos(a), sealCy + textR * Math.sin(a));
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(verText[i], 0, 0);
    ctx.restore();
  }
  ctx.letterSpacing = "0px";
  ctx.restore();

  /* ── 17. laurel branches ── */
  drawLaurelBranch(sealCx - 65, sealCy + 40, false);
  drawLaurelBranch(sealCx + 65, sealCy + 40, true);

  /* ── 18. signature area ── */
  const sigY = 790;
  ctx.strokeStyle = "#C8A84E80";
  ctx.lineWidth = 0.8;

  ctx.beginPath();
  ctx.moveTo(180, sigY);
  ctx.lineTo(420, sigY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(W - 420, sigY);
  ctx.lineTo(W - 180, sigY);
  ctx.stroke();

  ctx.fillStyle = "#1A1A2E";
  ctx.font = "600 12px Inter, system-ui, sans-serif";
  ctx.fillText("Platform Director", 300, sigY + 22);
  ctx.fillText("Date of Issue", W - 300, sigY + 22);

  ctx.fillStyle = "#999";
  ctx.font = "400 11px Inter, system-ui, sans-serif";
  ctx.fillText("Imora Education", 300, sigY + 40);
  ctx.fillText(cert.date || "", W - 300, sigY + 40);

  /* ── 19. bottom bar with cert ID ── */
  const barY = H - 62;
  const barH = 24;
  const barGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
  barGrad.addColorStop(0, "#C8A84E06");
  barGrad.addColorStop(1, "#C8A84E10");
  ctx.fillStyle = barGrad;
  ctx.fillRect(brd + 14, barY, W - (brd + 14) * 2, barH);

  fadeHLine(barY, 120, W - 120, "#C8A84E30", 0.4);

  ctx.fillStyle = "#C8A84E90";
  ctx.font = "500 9px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "3px";
  ctx.fillText("CERTIFICATE ID: " + certId, W / 2, barY + 16);
  ctx.letterSpacing = "0px";

  /* ── 20. faint watermark ── */
  ctx.save();
  ctx.globalAlpha = 0.015;
  ctx.fillStyle = "#C8A84E";
  ctx.font = "800 140px Inter, system-ui, sans-serif";
  ctx.translate(W / 2, H / 2 + 20);
  ctx.rotate(-0.18);
  ctx.fillText("IMORA", 0, 0);
  ctx.restore();
}

const profileTabs = [
  { id: "overview" as const, label: "Overview", icon: ChartLineUp },
  { id: "achievements" as const, label: "Achievements", icon: Trophy },
  { id: "bookmarks" as const, label: "Saved", icon: BookmarkSimple },
] as const;

type TabId = (typeof profileTabs)[number]["id"];

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [selectedCert, setSelectedCert] = useState<CertData | null>(null);
  const [weeklyXpGoal, setWeeklyXpGoal] = useState(500);
  const [dailyMinGoal, setDailyMinGoal] = useState(30);
  const [editingGoals, setEditingGoals] = useState(false);
  const [tempXpGoal, setTempXpGoal] = useState(500);
  const [tempMinGoal, setTempMinGoal] = useState(30);
  const { user: authUser, loading: authLoading, sessionSyncing, signOut } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Personal tab state
  const [todos, setTodos] = useState<{ id: number; text: string; done: boolean }[]>([]);
  const [newTodo, setNewTodo] = useState("");
  const [satTestDate, setSatTestDate] = useState("");
  const [editingTestDate, setEditingTestDate] = useState(false);
  const [targetBand, setTargetBand] = useState<number | "">("");
  const [notes, setNotes] = useState("");
  const [editingNotes, setEditingNotes] = useState(false);

  const bookmarkedQuestions = [
    { id: 1, subject: "Algebra", question: "Quadratic formula word problem", difficulty: "Medium", href: "/tests" },
    { id: 2, subject: "Reading", question: "Main idea inference — passage 3", difficulty: "Hard", href: "/tests" },
    { id: 3, subject: "Writing", question: "Comma splice vs. semicolon", difficulty: "Easy", href: "/tests" },
    { id: 4, subject: "Geometry", question: "Circle theorem — inscribed angles", difficulty: "Hard", href: "/tests" },
  ];

  const daysUntilSAT = satTestDate
    ? Math.max(0, Math.ceil((new Date(satTestDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null;


  const queryClient = useQueryClient();

  // Single request — profile + courses + bookmarks + rank
  const { data: pageData, isLoading: loadingPage } = useQuery({
    queryKey: ["profilePage"],
    queryFn: async () => {
      if (!authUser) return null;
      const res = await fetch("/api/profile-page");
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!authUser && !sessionSyncing,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const profile = pageData?.profile ?? null;
  const rawCourses: any[] | null = pageData?.courses ?? null;
  const bookmarksFromServer: any[] = pageData?.bookmarks ?? [];
  const rankFromServer: number | null = pageData?.rank ?? null;

  useEffect(() => {
    if (!profile) return;
    if (profile.todos) setTodos(profile.todos);
    if (profile.satTestDate) setSatTestDate(profile.satTestDate);
    if (typeof profile.targetBand === "number") setTargetBand(profile.targetBand);
    if (profile.notes) setNotes(profile.notes);
    if (profile.weeklyXpGoal) { setWeeklyXpGoal(profile.weeklyXpGoal); setTempXpGoal(profile.weeklyXpGoal); }
    if (profile.dailyMinGoal) { setDailyMinGoal(profile.dailyMinGoal); setTempMinGoal(profile.dailyMinGoal); }
  }, [profile]);

  const mutation = useMutation({
    mutationFn: async (updates: Record<string, any>) => {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error("Failed to update profile");
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.setQueryData(["profilePage"], (old: any) =>
        old ? { ...old, profile: { ...old.profile, ...variables } } : old
      );
    },
  });

  const addTodo = () => {
    if (!newTodo.trim()) return;
    const updated = [...todos, { id: Date.now(), text: newTodo.trim(), done: false }];
    setTodos(updated);
    setNewTodo("");
    mutation.mutate({ todos: updated });
  };

  const toggleTodo = (id: number) => {
    const updated = todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTodos(updated);
    mutation.mutate({ todos: updated });
  };

  const removeTodo = (id: number) => {
    const updated = todos.filter((t) => t.id !== id);
    setTodos(updated);
    mutation.mutate({ todos: updated });
  };

  const saveNotes = () => {
    setEditingNotes(false);
    mutation.mutate({ notes });
  };

  const saveTestDate = () => {
    setEditingTestDate(false);
    mutation.mutate({ satTestDate });
  };

  const saveGoals = () => {
    setWeeklyXpGoal(tempXpGoal);
    setDailyMinGoal(tempMinGoal);
    setEditingGoals(false);
    mutation.mutate({ weeklyXpGoal: tempXpGoal, dailyMinGoal: tempMinGoal });
  };

  const displayName = authUser?.displayName || authUser?.email?.split("@")[0] || "Student";
  const username = authUser?.email ? `@${authUser.email.split("@")[0]}` : "@student";
  const xp = profile?.xp || 0;


  // Dynamic League Calculation
  // xpNeeded = XP to EXIT the current tier (enter the next).
  // Detection uses the PREVIOUS tier's xpNeeded as the entry threshold.
  let leagueKey: "bronze" | "silver" | "gold" | "diamond" | "master" = "bronze";
  if      (xp >= leagues.diamond.xpNeeded) leagueKey = "master";
  else if (xp >= leagues.gold.xpNeeded)    leagueKey = "diamond";
  else if (xp >= leagues.silver.xpNeeded)  leagueKey = "gold";
  else if (xp >= leagues.bronze.xpNeeded)  leagueKey = "silver";
  else                                      leagueKey = "bronze";

  const league = leagues[leagueKey];
  const LeagueIcon = league.icon;
  const nextLeague = league.next ? leagues[league.next.toLowerCase() as keyof typeof leagues] : null;

  const level = profile?.level || 1;
  // nextLevelXP = the XP threshold to exit the current league tier
  const nextLevelXP = league.xpNeeded;
  const streak = profile?.streak || 0;
  const rank = rankFromServer ?? "--";
  const lessons = profile?.completedLessons || 0;
  const joinedDate = profile?.joined_date ? new Date(profile.joined_date).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "January 2026";

  const removeBookmarkMutation = useMutation({
    mutationFn: async (id: string | number) => {
      await fetch(`/api/profile/bookmarks?id=${id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profilePage"] });
    },
  });

  const avgScore = profile?.currentScore || 0;
  const weeklyXpEarned = 0;
  const dailyMinToday = 0;
  const todayPlanIdx = (new Date().getDay() + 6) % 7; 



  const courses = useMemo(() => {
    if (rawCourses === null) return null; // still loading
    if (rawCourses.length === 0) {
      return [
        { name: "Algebra", progress: 0, icon: MathOperations, color: "text-primary", bg: "bg-primary/10" },
        { name: "Geometry", progress: 0, icon: Cube, color: "text-amber-500", bg: "bg-amber-500/10" },
        { name: "Reading", progress: 0, icon: BookOpen, color: "text-blue", bg: "bg-blue/10" },
        { name: "Writing", progress: 0, icon: PencilLine, color: "text-coral", bg: "bg-coral/10" },
      ];
    }
    return rawCourses.map((c: any) => {
      let icon = BookOpen; let color = "text-blue"; let bg = "bg-blue/10";
      if (c.courseSlug === "algebra") { icon = MathOperations; color = "text-primary"; bg = "bg-primary/10"; }
      if (c.courseSlug === "geometry") { icon = Cube; color = "text-amber-500"; bg = "bg-amber-500/10"; }
      if (c.courseSlug === "writing") { icon = PencilLine; color = "text-coral"; bg = "bg-coral/10"; }
      if (c.courseSlug === "strategy") { icon = Target; color = "text-violet-500"; bg = "bg-violet-500/10"; }

      return {
        name: c.name,
        progress: c.progress,
        icon,
        color,
        bg
      };
    });
  }, [rawCourses]);

  const heatmapData = useMemo(() => {
    return Array(HEATMAP_WEEKS).fill(Array(7).fill(0));
  }, []);

  const activeDays = profile?.claimedRewards?.length || 0;

  const badges: { title: string; desc: string; icon: any; color: string; bg: string; ring: string; earned: boolean; date?: string }[] = useMemo(() => {
    const xp = profile?.xp || 0;
    const streak = profile?.streak || 0;
    const lessons = profile?.completedLessons || 0;
    const completedCourses = profile?.completedCourses || 0;

    return [
      { title: "First Lesson", desc: "Complete your first lesson", icon: Star, color: "text-amber-500", bg: "bg-amber-500/10", ring: "ring-amber-400/30", earned: lessons >= 1 },
      { title: "3-Day Streak", desc: "Maintain a 3-day streak", icon: Flame, color: "text-coral", bg: "bg-coral/10", ring: "ring-coral/30", earned: streak >= 3 },
      { title: "100 XP", desc: "Earn your first 100 XP", icon: Lightning, color: "text-primary", bg: "bg-primary/10", ring: "ring-primary/30", earned: xp >= 100 },
      { title: "Course Graduate", desc: "Complete your first course", icon: Certificate, color: "text-primary", bg: "bg-primary/10", ring: "ring-primary/30", earned: completedCourses >= 1 },
      { title: "7-Day Streak", desc: "Maintain a 7-day streak", icon: Fire, color: "text-coral", bg: "bg-coral/10", ring: "ring-coral/30", earned: streak >= 7 },
      { title: "500 XP", desc: "Earn 500 XP total", icon: Crown, color: "text-violet-500", bg: "bg-violet-500/10", ring: "ring-violet-500/30", earned: xp >= 500 },
      { title: "Triple Crown", desc: "Complete 3 courses", icon: Trophy, color: "text-amber-500", bg: "bg-amber-500/10", ring: "ring-amber-400/30", earned: completedCourses >= 3 },
      { title: "30-Day Streak", desc: "Maintain a 30-day streak", icon: Seal, color: "text-amber-500", bg: "bg-amber-500/10", ring: "ring-amber-400/30", earned: streak >= 30 },
      { title: "1000 XP", desc: "Earn 1,000 XP total", icon: Star, color: "text-coral", bg: "bg-coral/10", ring: "ring-coral/30", earned: xp >= 1000 },
      { title: "IELTS Master", desc: "Complete 100 lessons", icon: Crown, color: "text-amber-500", bg: "bg-amber-500/10", ring: "ring-amber-400/30", earned: lessons >= 100 },
    ];
  }, [profile]);

  const earnedBadges = badges.filter((b) => b.earned).length;

  const milestones = useMemo(() => {
    const list = [];
    if (profile?.joined_date) {
      list.push({ title: "Joined Imora", date: new Date(profile.joined_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }), icon: FlagCheckered, color: "text-primary", bg: "bg-primary/10" });
    }
    if (profile?.completedLessons >= 1) {
      list.push({ title: "First Lesson", date: "Recent", icon: BookOpen, color: "text-blue", bg: "bg-blue/10" });
    }
    if (profile?.xp >= 100) {
      list.push({ title: "Hit 100 XP", date: "Recent", icon: Lightning, color: "text-amber-500", bg: "bg-amber-500/10" });
    }
    if (profile?.streak >= 3) {
      list.push({ title: "3-Day Streak", date: "Recent", icon: Flame, color: "text-coral", bg: "bg-coral/10" });
    }
    if (profile?.xp >= 500) {
      list.push({ title: "Gold League", date: "Recent", icon: Crown, color: "text-amber-500", bg: "bg-amber-500/10" });
    }
    return list.reverse(); // Newest first
  }, [profile]);

  const certificates = useMemo(() => {
    return (courses ?? []).map((c: any) => ({
      title: c.name,
      desc: c.progress === 100 ? "All lessons completed" : "Complete all lessons to earn",
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      earned: c.progress === 100,
      progress: c.progress
    }));
  }, [courses]);

  const titles = useMemo(() => {
    return [
      { label: "Algebra Ace", earned: (courses ?? []).find((c: any) => c.name === "Algebra")?.progress === 100, active: false },
      { label: "Streak King", earned: streak >= 30, active: streak >= 30 },
      { label: "Speed Demon", earned: lessons >= 50, active: false },
      { label: "Band 9", earned: avgScore >= 9, active: false },
      { label: "IELTS Scholar", earned: xp >= 5000, active: xp >= 5000 },
    ].sort((a, b) => (a.earned === b.earned ? 0 : a.earned ? -1 : 1));
  }, [courses, streak, xp, lessons, avgScore]);

  const weeklyHours = [
    { day: "Mon", hours: 0 },
    { day: "Tue", hours: 0 },
    { day: "Wed", hours: 0 },
    { day: "Thu", hours: 0 },
    { day: "Fri", hours: 0 },
    { day: "Sat", hours: 0 },
    { day: "Sun", hours: 0 },
  ];

  const maxWeeklyHours = Math.max(...weeklyHours.map((h: { hours: number }) => h.hours)) || 1;

  const renderCertificate = useCallback((cert: CertData) => {
    if (!canvasRef.current) return;
    drawCertificate(canvasRef.current, cert, displayName);
  }, [displayName]);

  useEffect(() => {
    if (selectedCert) {
      requestAnimationFrame(() => renderCertificate(selectedCert));
    }
  }, [selectedCert, renderCertificate]);

  const handleDownload = () => {
    if (!canvasRef.current || !selectedCert) return;
    const link = document.createElement("a");
    link.download = `Imora-Certificate-${selectedCert.title.replace(/\s+/g, "-")}.png`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
  };

  useEffect(() => {
    if (!selectedCert) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedCert(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectedCert]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }



  if (!authUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-8 text-center">
        <h1 className="text-2xl font-black text-foreground">Not Signed In</h1>
        <p className="mt-2 text-muted">Please sign in to view your profile.</p>
        <Link href="/" className="mt-6 rounded-xl bg-primary px-6 py-3 font-bold text-white transition-all hover:bg-primary-hover">
          Go Back Home
        </Link>
      </div>
    );
  }

  return (

    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main className="mx-auto max-w-[1200px] px-8 pt-6 pb-24 max-md:px-4 max-md:pt-4 max-md:pb-28">

        {/* ══════════ PROFILE HEADER ══════════ */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
          <div className="p-8 max-md:p-6">
            <div className="flex items-start gap-6 max-md:flex-col">
              <div className="relative">
                <div className="relative flex h-[88px] w-[88px] items-center justify-center rounded-2xl bg-primary/10 text-4xl font-black text-primary ring-[3px] ring-primary/20 ring-offset-2 ring-offset-white uppercase">
                  {displayName.charAt(0)}
                </div>
                <div className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[10px] font-black text-white shadow-[0_0_12px_rgba(46,204,113,0.4)]">
                  {level}
                </div>

              </div>

              <div className="flex-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-2xl font-black text-foreground">{displayName}</h1>
                  <span className="text-sm text-muted">{username}</span>
                  <div className={`flex items-center gap-1.5 rounded-full border ${league.border} ${league.bg} px-3 py-1`}>
                    <LeagueIcon size={13} weight="fill" className={league.color} />
                    <span className={`text-[10px] font-black ${league.color}`}>{league.label} League</span>
                  </div>
                </div>

                <p className="mt-1 text-xs text-muted">
                  <span className="font-semibold text-violet-500">Algebra Ace</span> · Joined {joinedDate}
                </p>


                <div className="mt-3 max-w-xs">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className="text-primary">Level {level}</span>
                    <span className="text-muted">{xp.toLocaleString()} / {nextLevelXP.toLocaleString()} XP</span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-border">
                    <div className="relative h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, ((xp - league.minXP) / (league.xpNeeded - league.minXP)) * 100)}%` }}>
                      <div className="absolute inset-0 overflow-hidden rounded-full">
                        <div className="h-full w-[200%] animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                      </div>
                    </div>
                  </div>
                  <p className="mt-1 text-[10px] text-muted">
                    <span className="font-bold text-foreground">{(nextLevelXP - xp).toLocaleString()} XP</span> to Level {level + 1}
                  </p>

                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 max-md:w-full max-md:flex-nowrap max-md:justify-between max-md:gap-0 max-md:rounded-xl max-md:border max-md:border-border/60 max-md:bg-white/60 max-md:backdrop-blur-sm max-md:px-1 max-md:py-1">
                  {[
                    { icon: Star, value: `${xp.toLocaleString()} XP`, iconClass: "text-amber-500", bgClass: "border-amber-200/60 bg-amber-50/80", textClass: "text-amber-700" },
                    { icon: CheckCircle, value: `${lessons} lessons`, iconClass: "text-primary", bgClass: "border-emerald-200/60 bg-emerald-50/80", textClass: "text-emerald-700" },
                    { icon: ChartLineUp, value: `Band ${avgScore ? avgScore.toFixed(1) : "—"}`, iconClass: "text-blue-500", bgClass: "border-blue-200/60 bg-blue-50/80", textClass: "text-blue-700" },
                    { icon: Flame, value: `${streak} days`, iconClass: "text-orange-500", bgClass: "border-orange-200/60 bg-orange-50/80", textClass: "text-orange-700" },
                    { icon: Trophy, value: `#${rank}`, iconClass: "text-amber-500", bgClass: "border-amber-200/60 bg-amber-50/80", textClass: "text-amber-700" },
                  ].map((s, i) => (
                    <Fragment key={s.value}>
                      {i > 0 && <div className="hidden max-md:block max-md:h-5 max-md:w-px max-md:bg-border/60" />}
                      <div className={`flex items-center gap-1.5 rounded-full border ${s.bgClass} px-3 py-1.5 max-md:flex-1 max-md:justify-center max-md:gap-1 max-md:border-0 max-md:bg-transparent max-md:px-2 max-md:py-1.5`}>
                        <s.icon size={14} weight="fill" className={`${s.iconClass} max-md:size-[16px]`} />
                        <span className={`text-xs font-black ${s.textClass} max-md:text-[11px]`}>{s.value}</span>
                      </div>
                    </Fragment>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 max-md:w-full">
                <button className="flex items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-xs font-bold text-foreground transition-all hover:border-foreground/20 hover:shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
                  <ShareNetwork size={14} weight="duotone" />
                  Share Profile
                </button>
                <button
                  onClick={async () => {
                    await signOut();
                    window.location.href = "/";
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/50 px-4 py-2.5 text-xs font-bold text-red-600 transition-all hover:border-red-300 hover:bg-red-50 hover:shadow-[0_2px_10px_rgba(239,68,68,0.08)]"
                >
                  <SignOut size={14} weight="bold" />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ══════════ TAB BAR ══════════ */}
        <div className="mt-6 flex items-center gap-1 border-b border-border max-md:mt-4 max-md:gap-0 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[-ms-overflow-style:none] max-md:[&::-webkit-scrollbar]:hidden">
          {profileTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-colors whitespace-nowrap max-md:gap-1.5 max-md:px-3.5 max-md:py-2.5 max-md:text-xs ${
                  isActive ? "text-primary" : "text-muted hover:text-foreground"
                }`}
              >
                <tab.icon size={16} weight={isActive ? "fill" : "duotone"} className="max-md:size-[14px]" />
                {tab.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-primary" />
                )}
              </button>
            );
          })}
        </div>

        {/* ══════════ TAB: OVERVIEW ══════════ */}
        {activeTab === "overview" && (
          <div className="mt-6 grid grid-cols-12 gap-5 max-md:grid-cols-1 max-md:gap-3">
            <div className="col-span-8 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">

              {/* SAT Goal + League Row */}
              <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
                <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                  <div className="border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                    <div className="flex items-center gap-2.5 max-md:gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 max-md:h-5 max-md:w-5">
                        <Crosshair size={12} weight="duotone" className="text-primary" />
                      </div>
                      <span className="text-sm font-bold text-foreground max-md:text-xs">Band Goal</span>
                    </div>
                  </div>
                  <div className="p-6 max-md:p-3.5">
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Current</p>
                        <p className="text-3xl font-black text-foreground max-md:text-2xl">{avgScore ? avgScore.toFixed(1) : "—"}</p>

                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Target</p>
                        <p className="text-3xl font-black text-primary">{BAND_TARGET.toFixed(1)}</p>
                      </div>
                    </div>
                    <div className="mt-4 h-3 overflow-hidden rounded-full bg-border">
                      <div
                        className="relative h-full rounded-full bg-gradient-to-r from-primary/80 to-primary transition-all"
                        style={{ width: `${Math.min(100, (avgScore / BAND_TARGET) * 100)}%` }}
                      >

                        <div className="absolute inset-0 overflow-hidden rounded-full">
                          <div className="h-full w-[200%] animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                        </div>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] text-muted">
                      <span className="font-bold text-foreground">{Math.max(0, BAND_TARGET - avgScore).toFixed(1)} bands</span> to reach your goal
                    </p>

                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                  <div className="border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                    <div className="flex items-center gap-2.5 max-md:gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                        <Crown size={12} weight="duotone" className="text-amber-500" />
                      </div>
                      <span className="text-sm font-bold text-foreground max-md:text-xs">League</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-center p-6 max-md:p-3.5">
                    <div className={`flex h-20 w-20 items-center justify-center rounded-2xl ${league.bg} ring-2 ring-amber-200/40`}>
                      <LeagueIcon size={40} weight="fill" className={league.color} />
                    </div>
                    <p className={`mt-3 text-lg font-black ${league.color}`}>{league.label}</p>
                    {league.next && (
                      <>
                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-border">
                          <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, ((xp - league.minXP) / (league.xpNeeded - league.minXP)) * 100)}%` }} />
                        </div>
                        <p className="mt-1.5 text-[10px] text-muted">
                          <span className="font-bold text-foreground">{(league.xpNeeded - xp).toLocaleString()} XP</span> to {league.next}
                        </p>

                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Activity Heatmap */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 max-md:h-5 max-md:w-5">
                      <CalendarBlank size={12} weight="duotone" className="text-primary" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Activity</span>
                  </div>
                  <span className="text-[10px] font-bold text-muted">{activeDays} days in last {HEATMAP_WEEKS} weeks</span>
                </div>
                <div className="px-6 pt-4 pb-3.5 max-md:px-3.5">
                  <div className="flex gap-[2px]">
                    {heatmapData.map((week: number[], w: number) => (
                      <div key={w} className="flex flex-col gap-[2px]" style={{ flex: 1 }}>
                        {week.map((level: number, d: number) => (
                          <div
                            key={d}
                            className={`h-[11px] w-full rounded-[2px] ${heatmapColors[level]} transition-colors hover:ring-1 hover:ring-primary/40`}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 flex items-center justify-end gap-1.5">
                    <span className="text-[9px] text-muted">Less</span>
                    {heatmapColors.map((c, i) => (
                      <div key={i} className={`h-[10px] w-[10px] rounded-[2px] ${c}`} />
                    ))}
                    <span className="text-[9px] text-muted">More</span>
                  </div>
                </div>
              </div>



              {/* ── Personal Goals ── */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500/10 max-md:h-5 max-md:w-5">
                      <Target size={12} weight="duotone" className="text-violet-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Personal Goals</span>
                  </div>
                  <button
                    onClick={() => {
                      if (editingGoals) {
                        saveGoals();
                      } else {
                        setTempXpGoal(weeklyXpGoal);
                        setTempMinGoal(dailyMinGoal);
                        setEditingGoals(true);
                      }
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-surface/50 px-2.5 py-1 text-[10px] font-bold text-primary transition-all hover:bg-surface"
                  >
                    {editingGoals ? (
                      <><CheckCircle size={12} weight="fill" /> Save</>
                    ) : (
                      <><PencilLine size={12} weight="duotone" /> Edit</>
                    )}
                  </button>
                </div>
                <div className="p-6 space-y-5 max-md:p-3.5">
                  {/* Weekly XP goal */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-foreground">Weekly XP</span>
                      {editingGoals ? (
                        <input
                          type="number"
                          value={tempXpGoal}
                          onChange={(e) => setTempXpGoal(Number(e.target.value))}
                          className="w-20 rounded-lg border border-border bg-white px-2 py-1 text-right text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                        />
                      ) : (
                        <span className="text-xs font-bold text-violet-500">{weeklyXpEarned} / {weeklyXpGoal} XP</span>
                      )}
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full rounded-full bg-violet-400 transition-all duration-500"
                        style={{ width: `${Math.min((weeklyXpEarned / weeklyXpGoal) * 100, 100)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted">
                      {weeklyXpEarned >= weeklyXpGoal
                        ? <span className="font-bold text-violet-500">Goal reached this week!</span>
                        : <><span className="font-bold text-foreground">{weeklyXpGoal - weeklyXpEarned} XP</span> left this week</>}
                    </p>
                  </div>
                  {/* Daily practice goal */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-foreground">Daily Practice</span>
                      {editingGoals ? (
                        <input
                          type="number"
                          value={tempMinGoal}
                          onChange={(e) => setTempMinGoal(Number(e.target.value))}
                          className="w-20 rounded-lg border border-border bg-white px-2 py-1 text-right text-xs font-bold text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                        />
                      ) : (
                        <span className="text-xs font-bold text-primary">{dailyMinToday} / {dailyMinGoal} min</span>
                      )}
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-primary/10">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${Math.min((dailyMinToday / dailyMinGoal) * 100, 100)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted">
                      {dailyMinToday >= dailyMinGoal
                        ? <span className="font-bold text-primary">Daily goal complete!</span>
                        : <><span className="font-bold text-foreground">{dailyMinGoal - dailyMinToday} min</span> left today</>}
                    </p>
                  </div>
                  {/* Streak goal */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-foreground">Streak Goal</span>
                      <span className="text-xs font-bold text-amber-500">{streak} / 30 days</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all duration-500"
                        style={{ width: `${Math.min((streak / 30) * 100, 100)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted">
                      {streak >= 30
                        ? <span className="font-bold text-amber-500">30-Day Streak unlocked!</span>
                        : <><span className="font-bold text-foreground">{30 - streak} more days</span> to earn the 30-Day Streak badge</>}
                    </p>
                  </div>
                </div>
              </div>

              {/* ── Todos ── */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-blue/10 max-md:h-5 max-md:w-5">
                      <ListChecks size={12} weight="duotone" className="text-blue" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Todos</span>
                  </div>
                  <span className="text-[10px] font-bold text-muted">
                    {todos.filter((t) => t.done).length}/{todos.length} done
                  </span>
                </div>
                <div className="p-4 space-y-1 max-md:p-3.5">
                  {todos.map((todo) => (
                    <div
                      key={todo.id}
                      className={`group flex items-center gap-3 rounded-xl px-4 py-2.5 transition-all ${
                        todo.done ? "opacity-50" : "hover:bg-surface/50"
                      }`}
                    >
                      <button
                        onClick={() => toggleTodo(todo.id)}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all ${
                          todo.done ? "border-primary bg-primary" : "border-border hover:border-primary/50"
                        }`}
                      >
                        {todo.done && <CheckCircle size={12} weight="fill" className="text-white" />}
                      </button>
                      <span className={`flex-1 text-xs font-medium ${todo.done ? "text-muted line-through" : "text-foreground"}`}>
                        {todo.text}
                      </span>
                      <button
                        onClick={() => removeTodo(todo.id)}
                        className="shrink-0 opacity-0 group-hover:opacity-100 text-muted hover:text-coral transition-all"
                      >
                        <Trash size={14} weight="bold" />
                      </button>
                    </div>
                  ))}
                  {todos.length === 0 && (
                    <p className="py-3 text-center text-xs text-muted">No tasks yet — add one below</p>
                  )}
                  <div className="flex items-center gap-2 mt-2 px-2">
                    <input
                      type="text"
                      value={newTodo}
                      onChange={(e) => setNewTodo(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && addTodo()}
                      placeholder="Add a new task..."
                      className="flex-1 rounded-xl border border-border bg-white/70 px-4 py-2.5 text-xs text-foreground placeholder:text-muted/60 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all"
                    />
                    <button
                      onClick={addTodo}
                      disabled={!newTodo.trim()}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition-all hover:bg-primary-hover disabled:opacity-30"
                    >
                      <Plus size={16} weight="bold" />
                    </button>
                  </div>
                </div>
              </div>

              {/* ── Bookmarked Questions ── */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                      <BookmarkSimple size={12} weight="duotone" className="text-amber-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Bookmarked Questions</span>
                  </div>
                  <span className="text-[10px] font-bold text-muted">{bookmarksFromServer.length} saved</span>
                </div>
                <div className="p-4 space-y-1 max-md:p-3.5">
                  {bookmarksFromServer.length === 0 && (
                    <p className="py-4 text-center text-xs text-muted">No bookmarks yet — save questions while practicing</p>
                  )}
                  {bookmarksFromServer.map((q: any) => (
                    <div
                      key={q.id}
                      className="flex items-center gap-3 rounded-xl px-4 py-3 transition-all hover:bg-surface/50 border border-transparent hover:border-border/50"
                    >
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        q.subject === "Algebra" ? "bg-primary/10" :
                        q.subject === "Reading" ? "bg-blue/10" :
                        q.subject === "Writing" ? "bg-coral/10" : "bg-amber-500/10"
                      }`}>
                        <BookmarkSimple size={14} weight="fill" className={
                          q.subject === "Algebra" ? "text-primary" :
                          q.subject === "Reading" ? "text-blue" :
                          q.subject === "Writing" ? "text-coral" : "text-amber-500"
                        } />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-foreground">{q.question}</p>
                        <p className="text-[10px] text-muted">{q.subject}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        q.difficulty === "Easy" ? "bg-primary/10 text-primary" :
                        q.difficulty === "Medium" ? "bg-amber-500/10 text-amber-500" : "bg-coral/10 text-coral"
                      }`}>
                        {q.difficulty}
                      </span>
                      <button
                        onClick={() => removeBookmarkMutation.mutate(q.id)}
                        className="shrink-0 text-muted/40 hover:text-coral transition-colors"
                      >
                        <X size={14} weight="bold" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* RIGHT */}
            <div className="col-span-4 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">
              {/* Streak */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                      <Flame size={12} weight="fill" className="text-amber-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Streak</span>
                  </div>
                </div>
                <div className="p-6 space-y-4 max-md:p-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Current</p>
                      <p className="mt-0.5 text-3xl font-black text-foreground max-md:text-2xl">{streak} <span className="text-sm font-bold text-muted">days</span></p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Best</p>
                      <p className="mt-0.5 text-3xl font-black text-foreground">{profile?.longest_streak || 0} <span className="text-sm font-bold text-muted">days</span></p>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-border">
                    <div className="h-full rounded-full bg-amber-400" style={{ width: `${((profile?.longest_streak || 1) > 0 ? streak / (profile?.longest_streak || 1) : 0) * 100}%` }} />
                  </div>
                  <p className="text-[11px] text-muted">
                    <span className="font-bold text-foreground">{(profile?.longest_streak || 0) <= streak ? "Record broken!" : `${(profile?.longest_streak || 0) - streak} more days to beat your record!`}</span>
                  </p>

                </div>
              </div>

              {/* Study Time */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-blue/10 max-md:h-5 max-md:w-5">
                      <Timer size={12} weight="duotone" className="text-blue" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">This Week</span>
                  </div>
                  <span className="text-[10px] font-bold text-muted">{weeklyHours.reduce((a: number, b: any) => a + b.hours, 0).toFixed(1)}h total</span>
                </div>
                <div className="p-6 max-md:p-3.5">
                  <div className="flex items-end gap-2 h-24">
                    {weeklyHours.map((d: any) => {
                      const height = maxWeeklyHours > 0 ? (d.hours / maxWeeklyHours) * 100 : 0;
                      const isToday = d.day === "Thu";
                      return (
                        <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
                          <span className={`text-[9px] font-bold ${isToday ? "text-blue" : "text-muted"}`}>
                            {d.hours > 0 ? `${d.hours}h` : "–"}
                          </span>
                          <div className="w-full flex justify-center">
                            <div
                              className={`w-full max-w-[28px] rounded-md ${isToday ? "bg-blue shadow-[0_0_10px_rgba(59,130,246,0.2)]" : d.hours > 0 ? "bg-blue/20" : "bg-gray-100"}`}
                              style={{ height: `${Math.max(height, 8)}%` }}
                            />
                          </div>
                          <span className={`text-[9px] font-bold ${isToday ? "text-foreground" : "text-muted"}`}>{d.day}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ── Target Band ── */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 max-md:h-5 max-md:w-5">
                      <Target size={12} weight="duotone" className="text-primary" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Target Band</span>
                  </div>
                </div>
                <div className="p-6 max-md:p-3.5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-5xl font-black text-foreground max-md:text-4xl">
                        {targetBand === "" ? "—" : Number(targetBand).toFixed(1)}
                      </p>
                      <p className="mt-1 text-sm font-bold text-muted">overall band goal</p>
                    </div>
                    <select
                      value={targetBand === "" ? "" : String(targetBand)}
                      onChange={(e) => {
                        const v = e.target.value === "" ? "" : Number(e.target.value);
                        setTargetBand(v);
                        if (v !== "") mutation.mutate({ targetBand: v });
                      }}
                      className="rounded-xl border border-border bg-white/70 px-4 py-2.5 text-sm font-semibold text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
                    >
                      <option value="">Set goal…</option>
                      {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => (
                        <option key={b} value={b}>Band {b.toFixed(1)}</option>
                      ))}
                    </select>
                  </div>
                  <p className="mt-4 text-[11px] leading-relaxed text-muted">
                    Shown on your dashboard to track the gap to your goal across all four skills.
                  </p>
                </div>
              </div>

              {/* ── IELTS Test Date ── */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500/10 max-md:h-5 max-md:w-5">
                      <GraduationCap size={12} weight="duotone" className="text-violet-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">IELTS Test Date</span>
                  </div>
                  <button
                    onClick={() => { if (editingTestDate) saveTestDate(); else setEditingTestDate(true); }}
                    className="text-[10px] font-semibold text-primary transition-colors hover:text-primary-hover"
                  >
                    {editingTestDate ? "Save" : "Edit"}
                  </button>
                </div>
                <div className="p-6 text-center max-md:p-3.5">
                  {editingTestDate ? (
                    <input
                      type="date"
                      value={satTestDate}
                      onChange={(e) => setSatTestDate(e.target.value)}
                      className="w-full rounded-xl border border-border bg-white/70 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10"
                    />
                  ) : daysUntilSAT === null ? (
                    <p className="text-sm text-muted">Set your IELTS test date to start tracking</p>
                  ) : (
                    <>
                      <p className="text-5xl font-black text-foreground">{daysUntilSAT}</p>
                      <p className="mt-1 text-sm font-bold text-muted">days remaining</p>
                      <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-muted">
                        <Clock size={13} weight="duotone" className="text-violet-400" />
                        <span>{new Date(satTestDate).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
                      </div>
                      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-violet-400 transition-all duration-500"
                          style={{ width: `${Math.max(5, Math.min(100, 100 - (daysUntilSAT / 180) * 100))}%` }}
                        />
                      </div>
                      <p className="mt-2 text-[10px] text-muted">
                        {daysUntilSAT <= 7
                          ? <span className="font-bold text-coral">Final stretch! You got this!</span>
                          : daysUntilSAT <= 30
                          ? <span className="font-bold text-amber-500">Less than a month — focus on weak areas</span>
                          : <span className="font-bold text-foreground">Stay consistent and stick to your plan</span>}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Share Card */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl p-6 max-md:p-3.5">
                <div>
                  <ShareNetwork size={20} weight="duotone" className="text-primary" />
                  <h3 className="mt-3 text-sm font-bold text-foreground">Share your progress</h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    Show friends your {streak}-day streak and {league.label} League rank!
                  </p>
                  <div className="mt-4 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2">
                    <span className="flex-1 truncate text-xs text-muted">imora.com/{username.slice(1)}</span>

                    <button className="flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary transition-all hover:bg-primary/15">
                      <Copy size={11} weight="bold" />
                      Copy
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════ TAB: ACHIEVEMENTS ══════════ */}
        {activeTab === "achievements" && (
          <div className="mt-6 grid grid-cols-12 gap-5 max-md:grid-cols-1 max-md:gap-3">
            <div className="col-span-8 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">

              {/* Trophy Wall */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                      <Medal size={12} weight="duotone" className="text-amber-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Trophy Wall</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-20 overflow-hidden rounded-full bg-border">
                      <div className="h-full rounded-full bg-violet-400" style={{ width: `${(earnedBadges / badges.length) * 100}%` }} />
                    </div>
                    <span className="text-[10px] font-bold text-muted">{earnedBadges}/{badges.length}</span>
                  </div>
                </div>
                <div className="p-6 max-md:p-3.5">
                  <div className="grid grid-cols-4 gap-3 max-md:grid-cols-2">
                    {badges.map((badge) => (
                      <div
                        key={badge.title}
                        className={`group relative flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all ${
                          badge.earned
                            ? "border-violet-200/30 bg-white/60 hover:border-violet-300/40 hover:shadow-[0_4px_16px_rgba(0,0,0,0.04)]"
                            : "border-border/30 bg-white/30 opacity-40 grayscale"
                        }`}
                      >
                        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${badge.bg} transition-transform duration-300 ${badge.earned ? "group-hover:scale-110" : ""} ${badge.earned ? `ring-2 ${badge.ring}` : ""}`}>
                          <badge.icon size={26} weight="duotone" className={badge.color} />
                        </div>
                        <p className="text-[11px] font-bold leading-tight text-foreground">{badge.title}</p>
                        <p className="text-[9px] text-muted leading-tight">{badge.desc}</p>
                        {badge.earned && badge.date && <span className="text-[8px] font-bold text-violet-400">{badge.date}</span>}
                        {!badge.earned && <Lock size={10} weight="bold" className="text-muted/40" />}
                      </div>
                    ))}
                  </div>
                  {(() => {
                    const next = badges.find((b) => !b.earned);
                    if (!next) return null;
                    return (
                      <div className="mt-5 flex items-center gap-3 rounded-xl border border-violet-200/30 bg-white/60 px-4 py-3">
                        <Sparkle size={16} weight="fill" className="shrink-0 text-violet-400" />
                        <p className="text-[11px] text-muted">
                          Next up: <span className="font-bold text-foreground">{next.title}</span> — {next.desc}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Certificates */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="flex items-center justify-between border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-blue/10 max-md:h-5 max-md:w-5">
                      <Certificate size={12} weight="duotone" className="text-blue" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Certificates</span>
                  </div>
                  <span className="text-[10px] font-bold text-muted">{certificates.filter((c: any) => c.earned).length} / {certificates.length}</span>
                </div>
                <div className="p-6 max-md:p-3.5">
                  <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
                    {certificates.map((cert: any) => (
                      <div
                        key={cert.title}
                        onClick={() => cert.earned ? setSelectedCert({ title: cert.title, date: cert.date }) : undefined}
                        className={`group relative flex items-start gap-3.5 rounded-xl border p-4 transition-all ${
                          cert.earned
                            ? "cursor-pointer border-blue/25 bg-white/70 hover:shadow-[0_4px_16px_rgba(0,0,0,0.04)] hover:border-blue/40"
                            : "border-foreground/8 bg-white/40 opacity-60"
                        }`}
                      >
                        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 ${cert.earned ? "bg-blue/10 group-hover:scale-110" : "bg-surface"}`}>
                          {cert.earned ? <Certificate size={22} weight="duotone" className="text-blue" /> : <Lock size={18} weight="duotone" className="text-muted" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-bold ${cert.earned ? "text-foreground" : "text-muted"}`}>{cert.title}</p>
                          <p className="mt-0.5 text-xs text-muted">{cert.desc}</p>
                          {cert.earned && cert.date && <p className="mt-1.5 text-[10px] font-semibold text-blue">{cert.date}</p>}
                          {!cert.earned && cert.progress !== undefined && (
                            <div className="mt-2 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                                <div className="h-full rounded-full bg-blue" style={{ width: `${cert.progress}%` }} />
                              </div>
                              <span className="text-[10px] font-bold text-muted">{cert.progress}%</span>
                            </div>
                          )}
                        </div>
                        {cert.earned && (
                          <div className="absolute top-3 right-3"><CheckCircle size={18} weight="fill" className="text-blue" /></div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT */}
            <div className="col-span-4 flex flex-col gap-5 max-md:col-span-1 max-md:gap-3">
              {/* Titles / Flair */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500/10 max-md:h-5 max-md:w-5">
                      <Sparkle size={12} weight="duotone" className="text-violet-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Titles</span>
                  </div>
                </div>
                <div className="p-4 space-y-2 max-md:p-3.5">
                  {titles.map((t: any) => (
                    <div
                      key={t.label}
                      className={`flex items-center justify-between rounded-xl border px-4 py-2.5 transition-all ${
                        t.earned
                          ? t.active
                            ? "border-violet-300/40 bg-violet-500/5"
                            : "border-violet-200/30 bg-white/60 hover:border-violet-300/40"
                          : "border-border/30 bg-white/30 opacity-40"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        {t.earned ? (
                          <Sparkle size={14} weight="fill" className={t.active ? "text-violet-500" : "text-violet-300"} />
                        ) : (
                          <Lock size={14} weight="duotone" className="text-muted/50" />
                        )}
                        <span className={`text-xs font-bold ${t.active ? "text-violet-600" : t.earned ? "text-foreground" : "text-muted"}`}>
                          {t.label}
                        </span>
                      </div>
                      {t.earned && t.active && (
                        <span className="text-[9px] font-bold text-violet-500 bg-violet-500/10 px-2 py-0.5 rounded-full">Active</span>
                      )}
                      {t.earned && !t.active && (
                        <button className="text-[9px] font-bold text-muted hover:text-violet-500 transition-colors">Equip</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Milestones */}
              <div className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] max-md:rounded-xl">
                <div className="border-b border-border/30 px-6 py-4 max-md:px-3.5 max-md:py-2.5">
                  <div className="flex items-center gap-2.5 max-md:gap-2">
                    <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 max-md:h-5 max-md:w-5">
                      <FlagCheckered size={12} weight="duotone" className="text-amber-500" />
                    </div>
                    <span className="text-sm font-bold text-foreground max-md:text-xs">Milestones</span>
                  </div>
                </div>
                <div className="p-5 max-md:p-3.5">
                  <div className="relative ml-4 border-l-2 border-border/60">
                    {milestones.map((m, i) => (
                      <div key={m.title} className={`relative pl-6 ${i < milestones.length - 1 ? "pb-5" : ""}`}>
                        <div className={`absolute -left-[11px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full ${m.bg} ring-2 ring-white`}>
                          <m.icon size={11} weight="fill" className={m.color} />
                        </div>
                        <p className="text-xs font-bold text-foreground leading-tight">{m.title}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{m.date}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════ TAB: SAVED (BOOKMARKS) ══════════ */}
        {activeTab === "bookmarks" && (
          <div className="mt-8">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-foreground">Saved Questions</h2>
                <p className="text-sm text-muted">Review questions you've bookmarked for later</p>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-3">
                <BookmarkSimple size={20} weight="fill" className="text-primary" />
                <span className="text-lg font-black text-primary">{bookmarksFromServer?.length || 0}</span>
                <span className="text-xs font-bold text-primary/70 uppercase tracking-wider ml-1">Total</span>
              </div>
            </div>

            {!bookmarksFromServer || bookmarksFromServer.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-border bg-white/50 p-16 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gray-50 text-gray-300">
                  <BookmarkSimple size={40} weight="duotone" />
                </div>
                <h3 className="mt-6 text-xl font-black text-foreground">No bookmarks yet</h3>
                <p className="mx-auto mt-2 max-w-[280px] text-muted">
                  Questions you bookmark during practice will appear here for review.
                </p>
                <Link href="/tests" className="mt-8 rounded-2xl bg-primary px-8 py-4 font-black text-white shadow-[0_8px_20px_rgba(46,204,113,0.3)] transition-all hover:translate-y-[-2px] hover:shadow-[0_12px_24px_rgba(46,204,113,0.4)] active:translate-y-0">
                  Start Practice
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {bookmarksFromServer.map((b: any) => (
                  <div key={b.id} className="group relative overflow-hidden rounded-2xl border border-white/60 bg-white/80 p-6 shadow-sm transition-all hover:border-primary/30 hover:shadow-md">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3">
                          <span className="rounded-lg bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-primary">
                            {b.subject}
                          </span>
                          <span className={`rounded-lg px-3 py-1 text-[10px] font-black uppercase tracking-wider ${
                            b.difficulty === "Hard" ? "bg-coral/10 text-coral" : 
                            b.difficulty === "Medium" ? "bg-border text-amber-600" : 
                            "bg-emerald-100 text-emerald-600"
                          }`}>
                            {b.difficulty}
                          </span>
                          <span className="text-[10px] font-bold text-muted">
                            Saved on {new Date(b.bookmarked_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="mt-4 text-sm font-medium text-foreground line-clamp-2">
                          {b.question}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => removeBookmarkMutation.mutate(b.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-50 text-muted transition-all hover:bg-rose-50 hover:text-rose-500"
                          title="Remove from saved"
                        >
                          <Trash size={18} weight="duotone" />
                        </button>
                        <Link 
                          href="/tests"
                          className="flex h-10 px-5 items-center justify-center rounded-xl bg-primary font-bold text-white shadow-sm transition-all hover:shadow-md active:scale-95"
                        >
                          Review
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ══════════ CERTIFICATE MODAL ══════════ */}
      {selectedCert && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedCert(null); }}
        >
          <div className="relative mx-4 w-full max-w-[720px] animate-[slideUp_0.3s_ease-out] rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Certificate size={20} weight="duotone" className="text-blue" />
                <span className="text-sm font-bold text-foreground">{selectedCert.title}</span>
              </div>
              <button
                onClick={() => setSelectedCert(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <div className="overflow-hidden p-6 max-md:p-4">
              <div className="overflow-hidden rounded-xl border border-border shadow-[0_2px_20px_rgba(0,0,0,0.06)]">
                <canvas
                  ref={canvasRef}
                  className="w-full"
                  style={{ aspectRatio: "1400 / 980" }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-border px-6 py-4">
              <p className="text-[11px] text-muted">
                Issued on <span className="font-semibold text-foreground">{selectedCert.date}</span>
              </p>
              <button
                onClick={handleDownload}
                className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_16px_rgba(46,204,113,0.3)] active:scale-[0.97]"
              >
                <DownloadSimple size={16} weight="bold" />
                Download PNG
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
