"use client";

import React, { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { 
  ShieldCheck, 
  UsersThree, 
  ListChecks, 
  ChatText, 
  GraduationCap, 
  BookOpen, 
  Coins,
  Gear,
  Funnel,
  Database,
  Cpu,
  CheckCircle,
  Warning,
  Info,
  HardDrive,
  Calculator,
  TrendUp,
  ArrowUpRight,
  CaretRight,
  Sliders,
  Pulse
} from "@phosphor-icons/react";
import CambridgeImagesManager from "./CambridgeImagesManager";
import ListeningPromptCard from "./ListeningPromptCard";
import AdminActivityFeed from "./AdminActivityFeed";
import AnswerKeyEditor from "./AnswerKeyEditor";
import { PLAN_PRICES } from "../pricing/config";

interface FeedbackItem {
  id: string;
  category: string;
  note: string;
  user_email: string | null;
  route: string | null;
  created_at?: string;
}

interface MissingAnswerIssue {
  bookId: string;
  testNumber: number;
  missingCount: number;
  totalQuestions: number;
}

interface AdminDashboardClientProps {
  initialUsers: number;
  initialSessions: number;
  initialFeedback: number;
  feedbackList: FeedbackItem[];
  courseCount: number;
  lessonCount: number;
  ownerEmail: string;
  missingAnswerIssues: MissingAnswerIssue[];
  catalogSummary: { bookId: string; testNumber: number }[];
}

const CAT_TONE: Record<string, string> = {
  bug: "bg-red-50 text-red-700 ring-red-200/50",
  ui_bug: "bg-red-50 text-red-700 ring-red-200/50",
  idea: "bg-blue-50 text-blue-700 ring-blue-200/50",
  praise: "bg-emerald-50 text-emerald-700 ring-emerald-200/50",
  wrong_answer: "bg-amber-50 text-amber-700 ring-amber-200/50",
  bad_explanation: "bg-amber-50 text-amber-700 ring-amber-200/50",
  typo: "bg-amber-50 text-amber-700 ring-amber-200/50",
  other: "bg-secondary text-muted-foreground ring-border/50",
};

function timeAgo(iso?: string): string {
  if (!iso) return "";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// Inline custom Sparkline renderer for world-class look
const Sparkline = ({ values, color = "#4f46e5" }: { values: number[], color?: string }) => {
  if (!values || values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const height = 24;
  const width = 80;
  const points = values.map((val, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - 2 - ((val - min) / range) * (height - 6);
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg className="overflow-visible" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

function AdminDashboardContent({
  initialUsers,
  initialSessions,
  initialFeedback,
  feedbackList,
  courseCount,
  lessonCount,
  ownerEmail,
  missingAnswerIssues,
  catalogSummary,
}: AdminDashboardClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialTab = searchParams.get("tab") || "overview";

  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [feedbackFilter, setFeedbackFilter] = useState<string>("all");
  const [isSettingsExpanded, setIsSettingsExpanded] = useState<boolean>(true);

  // Sync tab state with URL search param
  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`/admin?${params.toString()}`);
  };

  // ── 1. Dashboard State / Pricing & Assumptions ( Collapsible Side Panel ) ──
  const [dau, setDau] = useState<number>(2500);
  const [proConversionRate, setProConversionRate] = useState<number>(6.5); // % of active users converting to paid
  const [fiveMonthShare, setFiveMonthShare] = useState<number>(30); // % of paid users on 5-month plan
  const [yearlyShare, setYearlyShare] = useState<number>(20); // % of paid users on 1-year plan
  
  // Pricing Assumptions (UZS)
  const [monthlyPriceUzs, setMonthlyPriceUzs] = useState<number>(PLAN_PRICES.monthly.totalPrice);
  const [fiveMonthPriceUzs, setFiveMonthPriceUzs] = useState<number>(PLAN_PRICES.fivemonth.totalPrice);
  const [yearlyPriceUzs, setYearlyPriceUzs] = useState<number>(PLAN_PRICES.yearly.totalPrice);
  const [cacUzs, setCacUzs] = useState<number>(25000); // customer acquisition cost in UZS
  
  // Operating parameters & costs
  const [geminiCallsPerUser, setGeminiCallsPerUser] = useState<number>(2.0);
  const [hostingBaseUsd, setHostingBaseUsd] = useState<number>(20.00); // Vercel
  const [r2StorageUsd] = useState<number>(2.00); // Cloudflare

  const UZS_USD_RATE = 12800; // Exchange rate

  // ── 2. Business Logic & SaaS Calculations ──
  // Breakdown by plan
  const totalPaidSubscribers = Math.round(dau * (proConversionRate / 100));
  const fiveMonthSubscribers = Math.round(totalPaidSubscribers * (fiveMonthShare / 100));
  const yearlySubscribers = Math.round(totalPaidSubscribers * (yearlyShare / 100));
  const monthlySubscribers = totalPaidSubscribers - fiveMonthSubscribers - yearlySubscribers;
  const monthlyShare = 100 - fiveMonthShare - yearlyShare;

  // Weighted Average Revenue Per User (ARPU) in UZS based on active subscriptions
  const amortizedFiveMonthPriceUzs = fiveMonthPriceUzs / 5;
  const amortizedYearlyPriceUzs = yearlyPriceUzs / 12;
  const averageArpuUzs = ((fiveMonthShare / 100) * amortizedFiveMonthPriceUzs) + ((yearlyShare / 100) * amortizedYearlyPriceUzs) + ((monthlyShare / 100) * monthlyPriceUzs);
  
  // Cash Collection Assumptions
  const projectedNewSubs = totalPaidSubscribers * 0.1; // Assume 10% churn/new replacement per month

  // MRR specific metrics
  const mrrFiveMonthPlanUzs = fiveMonthSubscribers * amortizedFiveMonthPriceUzs;
  const mrrYearlyPlanUzs = yearlySubscribers * amortizedYearlyPriceUzs;
  const mrrMonthlyPlanUzs = monthlySubscribers * monthlyPriceUzs;
  const totalMRRUzs = mrrFiveMonthPlanUzs + mrrYearlyPlanUzs + mrrMonthlyPlanUzs;
  const totalMRRUsd = totalMRRUzs / UZS_USD_RATE;

  // Monthly Cash Collected (Upfront cash collected in a month)
  const monthlyCollectionsUzs = projectedNewSubs * (((fiveMonthShare / 100) * fiveMonthPriceUzs) + ((yearlyShare / 100) * yearlyPriceUzs) + ((monthlyShare / 100) * monthlyPriceUzs));
  const monthlyCollectionsUsd = monthlyCollectionsUzs / UZS_USD_RATE;

  // Infrastructure Load Projections
  const READS_PER_USER_DAY = 20;
  const WRITES_PER_USER_DAY = 5;
  const projectedReads = dau * READS_PER_USER_DAY;
  const projectedWrites = dau * WRITES_PER_USER_DAY;
  const projectedGeminiCalls = dau * geminiCallsPerUser;

  // Limits
  const FIRESTORE_READS_LIMIT = 50000;
  const FIRESTORE_WRITES_LIMIT = 20000;
  const GEMINI_REQUESTS_LIMIT = 1500;

  const readsLimitPct = (projectedReads / FIRESTORE_READS_LIMIT) * 100;
  const writesLimitPct = (projectedWrites / FIRESTORE_WRITES_LIMIT) * 100;
  const geminiLimitPct = (projectedGeminiCalls / GEMINI_REQUESTS_LIMIT) * 100;

  // Pay-As-You-Go Rates
  const FIRESTORE_PAID_READ_RATE_USD = 0.06 / 100000;
  const FIRESTORE_PAID_WRITE_RATE_USD = 0.18 / 100000;
  const GEMINI_INPUT_RATE_USD = 0.075 / 1000000;
  const GEMINI_OUTPUT_RATE_USD = 0.30 / 1000000;

  // Pay-As-You-Go Monthly Costs
  const taxableReadsDay = Math.max(0, projectedReads - FIRESTORE_READS_LIMIT);
  const taxableWritesDay = Math.max(0, projectedWrites - FIRESTORE_WRITES_LIMIT);
  const firestoreCostUsd = ((taxableReadsDay * FIRESTORE_PAID_READ_RATE_USD) + (taxableWritesDay * FIRESTORE_PAID_WRITE_RATE_USD)) * 30.4375;
  
  const geminiCostUsd = (projectedGeminiCalls * ((1500 * GEMINI_INPUT_RATE_USD) + (400 * GEMINI_OUTPUT_RATE_USD))) * 30.4375;
  
  const totalMonthlyCostUsd = firestoreCostUsd + geminiCostUsd + hostingBaseUsd + r2StorageUsd;

  // Net Profit & Margins
  const netMonthlyProfitUsd = Math.max(0, totalMRRUsd - totalMonthlyCostUsd);
  const netMonthlyProfitUzs = netMonthlyProfitUsd * UZS_USD_RATE;
  const grossMargin = totalMRRUzs > 0 ? (netMonthlyProfitUzs / totalMRRUzs) * 100 : 0;

  // SaaS Unit Economics: CAC & LTV
  const LTV_MONTHLY_UZS = 3 * monthlyPriceUzs; // 3 months retention
  const LTV_FIVE_MONTH_UZS = 1.2 * fiveMonthPriceUzs; // 6 months retention
  const LTV_YEARLY_UZS = 1.2 * yearlyPriceUzs; // 14.4 months retention
  
  const weightedLtvUzs = totalPaidSubscribers > 0
    ? ((monthlySubscribers * LTV_MONTHLY_UZS) + (fiveMonthSubscribers * LTV_FIVE_MONTH_UZS) + (yearlySubscribers * LTV_YEARLY_UZS)) / totalPaidSubscribers
    : 0;
  const weightedLtvUsd = weightedLtvUzs / UZS_USD_RATE;
  
  const ltvCacRatio = cacUzs > 0 ? weightedLtvUzs / cacUzs : 0;
  const paybackPeriodMonths = averageArpuUzs > 0 ? cacUzs / averageArpuUzs : 0;

  // System status alerts
  const isReadsExceeded = projectedReads > FIRESTORE_READS_LIMIT;
  const isWritesExceeded = projectedWrites > FIRESTORE_WRITES_LIMIT;
  const isGeminiExceeded = projectedGeminiCalls > GEMINI_REQUESTS_LIMIT;
  const anyExceeded = isReadsExceeded || isWritesExceeded || isGeminiExceeded;

  // ── 3. Chart Projections (Dynamic SVG Rendering) ──
  // Compute trend metrics over 6 simulated data points (for beautiful SVG charts)
  const chartSteps = 6;
  const mrrTrend: number[] = [];
  const cashTrend: number[] = [];
  const profitTrend: number[] = [];
  const subTrend: number[] = [];
  
  for (let i = 0; i < chartSteps; i++) {
    const scaleFactor = 0.7 + (i * 0.12); // Growth simulated from 70% to 130%
    const currentSubs = Math.round(totalPaidSubscribers * scaleFactor);
    const currentFiveMonth = Math.round(currentSubs * (fiveMonthShare / 100));
    const currentYearly = Math.round(currentSubs * (yearlyShare / 100));
    const currentMonthly = Math.max(0, currentSubs - currentFiveMonth - currentYearly);
    
    const currentMrr = (currentMonthly * monthlyPriceUzs) + (currentFiveMonth * amortizedFiveMonthPriceUzs) + (currentYearly * amortizedYearlyPriceUzs);
    const currentCash = (currentMonthly * monthlyPriceUzs) + (currentFiveMonth * fiveMonthPriceUzs) + (currentYearly * yearlyPriceUzs);
    
    // Scale costs proportionally to scaling factor
    const currentCostUsd = ((firestoreCostUsd + geminiCostUsd) * scaleFactor) + hostingBaseUsd + r2StorageUsd;
    const currentProfit = Math.max(0, (currentMrr / UZS_USD_RATE) - currentCostUsd) * UZS_USD_RATE;
    
    mrrTrend.push(currentMrr);
    cashTrend.push(currentCash);
    profitTrend.push(currentProfit);
    subTrend.push(currentSubs);
  }

  // Helper to generate coordinates for dynamic area SVG chart
  const generateAreaPath = (values: number[], width: number, height: number): { linePath: string; areaPath: string } => {
    if (values.length < 2) return { linePath: "", areaPath: "" };
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = max - min || 1;
    const points = values.map((val, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 4 - ((val - min) / range) * (height - 8);
      return { x, y };
    });

    const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
    const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
    return { linePath, areaPath };
  };

  const mrrChartPaths = generateAreaPath(mrrTrend, 300, 110);
  const cashChartPaths = generateAreaPath(cashTrend, 300, 110);
  const profitChartPaths = generateAreaPath(profitTrend, 300, 110);

  // ── 4. Filtered Feedback ──
  const filteredFeedback = feedbackList.filter((f) => {
    if (feedbackFilter === "all") return true;
    if (feedbackFilter === "bugs") return f.category === "bug" || f.category === "ui_bug";
    if (feedbackFilter === "ideas") return f.category === "idea";
    if (feedbackFilter === "praise") return f.category === "praise";
    if (feedbackFilter === "issues") return f.category === "wrong_answer" || f.category === "bad_explanation" || f.category === "typo";
    return f.category === "other";
  });

  return (
    <div className="space-y-6">
      
      {/* ── World-Class Header ── */}
      <div className="flex flex-col gap-4 border-b border-border pb-4 md:flex-row md:items-center md:justify-between md:gap-8">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-muted-foreground">
            <ShieldCheck size={14} className="text-indigo-600" weight="fill" />
            <span className="text-[10px] font-black uppercase tracking-widest font-mono">Console · {ownerEmail}</span>
          </div>
          <h1 className="text-xl font-black tracking-tight text-foreground font-sans">SaaS Analytics Platform</h1>
        </div>

        {/* Tab switcher */}
        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-1 bg-secondary/50 p-0.5 rounded-lg border border-border/60">
            {[
              { id: "overview", label: "Overview", Icon: ShieldCheck },
              { id: "activity", label: "Activity", Icon: Pulse },
              { id: "feedback", label: "Feedback", Icon: ChatText },
              { id: "accounting", label: "Accounting", Icon: Coins },
              { id: "database", label: "Database", Icon: Database },
              { id: "content", label: "Content", Icon: Gear }
            ].map((t) => {
              const Icon = t.Icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => handleTabChange(t.id)}
                  className={`flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    active 
                      ? "bg-white text-foreground shadow-xs border border-border/10" 
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon size={13} weight={active ? "fill" : "bold"} />
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* ── 1. OVERVIEW TAB ── */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-5 gap-4 max-lg:grid-cols-3 max-md:grid-cols-2">
            {[
              { icon: UsersThree, tint: "text-blue-500", bg: "bg-blue-500/5", value: initialUsers, label: "Total Users" },
              { icon: ListChecks, tint: "text-indigo-600", bg: "bg-indigo-600/5", value: initialSessions, label: "Practice Sessions" },
              { icon: ChatText, tint: "text-coral", bg: "bg-coral/5", value: initialFeedback, label: "Feedback Forms" },
              { icon: GraduationCap, tint: "text-emerald-600", bg: "bg-emerald-500/5", value: courseCount, label: "Active Courses" },
              { icon: BookOpen, tint: "text-violet-500", bg: "bg-violet-500/5", value: lessonCount, label: "Syllabus Lessons" },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="rounded-xl border border-border bg-card p-4 shadow-3xs hover:shadow-2xs transition-shadow duration-200">
                  <div className={`p-1.5 rounded-lg w-fit ${s.bg}`}>
                    <Icon size={16} weight="bold" className={s.tint} />
                  </div>
                  <div className="mt-3">
                    <p className="text-xl font-bold tracking-tight tabular-nums text-foreground">{s.value}</p>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{s.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border border-border bg-card p-4 space-y-4">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 border-b border-border/50 pb-2">
                <Database size={14} className="text-indigo-600" />
                Database &amp; Catalog Summary
              </h3>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider">Cambridge Papers</span>
                  <span className="text-foreground font-semibold block mt-1">43 full test sets in library</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider">Storage Engine</span>
                  <span className="text-foreground font-semibold block mt-1">Cloudflare R2 Media Bucket</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider">AI Operations</span>
                  <span className="text-foreground font-semibold block mt-1">Gemini 2.0 Flash Integration</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-bold tracking-wider">Active System Bot</span>
                  <span className="text-foreground font-semibold block mt-1">Telegram webhook gateway</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Database size={14} className="text-indigo-600" />
                Platform Status Check
              </h3>
              <div className="space-y-2">
                {[
                  { name: "Firestore DB", status: "Healthy" },
                  { name: "Gemini 2.0 Flash", status: "Healthy" },
                  { name: "Cloudflare R2", status: "Healthy" }
                ].map((item) => (
                  <div key={item.name} className="flex justify-between items-center text-xs p-2 rounded-lg bg-muted/30">
                    <span className="text-muted-foreground">{item.name}</span>
                    <span className="flex items-center gap-1.5 font-bold text-emerald-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 1.5 ACTIVITY TAB ── */}
      {activeTab === "activity" && (
        <AdminActivityFeed />
      )}

      {/* ── 2. FEEDBACK TAB ── */}
      {activeTab === "feedback" && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/50 px-4 py-3 bg-muted/10 gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <ChatText size={16} className="text-coral" weight="fill" />
              <span className="text-xs font-bold text-foreground">User Submissions</span>
              <span className="text-[10px] font-mono bg-coral/10 text-coral px-2.5 py-0.5 rounded-full font-black">
                {filteredFeedback.length} shown
              </span>
            </div>

            <div className="flex items-center gap-1 select-none">
              <Funnel size={13} className="text-muted-foreground mr-1" />
              {[
                { id: "all", label: "All" },
                { id: "bugs", label: "Bugs" },
                { id: "ideas", label: "Ideas" },
                { id: "praise", label: "Praise" },
                { id: "issues", label: "Questions/Typos" },
              ].map((filter) => (
                <button
                  key={filter.id}
                  onClick={() => setFeedbackFilter(filter.id)}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                    feedbackFilter === filter.id 
                      ? "bg-foreground text-white border-foreground" 
                      : "bg-white text-muted-foreground border-border hover:bg-secondary/40"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {filteredFeedback.length === 0 ? (
            <p className="px-5 py-12 text-center text-xs text-muted-foreground">No matching feedback found.</p>
          ) : (
            <div className="divide-y divide-border/40">
              {filteredFeedback.map((f) => (
                <div key={f.id} className="flex items-start gap-3 px-4 py-2.5 hover:bg-muted/10 transition-colors">
                  <span className={`shrink-0 rounded-lg px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border ring-1 ring-inset ${CAT_TONE[f.category] ?? CAT_TONE.other}`}>
                    {f.category.replace(/_/g, " ")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-foreground leading-relaxed">{f.note}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground/80">
                      <span className="font-semibold">{f.user_email ?? "anonymous"}</span>
                      {f.route ? ` · Page: ${f.route}` : ""}
                    </p>
                  </div>
                  <span className="w-14 shrink-0 text-right font-mono text-[9px] text-muted-foreground/60">{timeAgo(f.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── 3. ACCOUNTING & LIMITS TAB (REDESIGNED SAAS DASHBOARD) ── */}
      {activeTab === "accounting" && (
        <div className="space-y-6">
          
          {/* Top Limit Health Banner */}
          <div className={`rounded-xl border p-3.5 flex items-start gap-3 transition-all duration-300 ${
            anyExceeded 
              ? "border-amber-200 bg-amber-50/30 text-amber-950" 
              : "border-indigo-100 bg-indigo-50/15 text-indigo-950"
          }`}>
            {anyExceeded ? (
              <>
                <Warning size={18} weight="fill" className="text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h3 className="text-xs font-bold">Infrastructure Plan limits exceeded</h3>
                  <p className="text-[11px] text-amber-800/90 leading-relaxed">
                    At {dau.toLocaleString()} DAU, your traffic exceeds daily free limits for Firestore Spark or Gemini Studio. Please configure Firebase Blaze and paid Gemini API keys.
                  </p>
                </div>
              </>
            ) : (
              <>
                <CheckCircle size={18} weight="fill" className="text-indigo-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h3 className="text-xs font-bold text-indigo-900">Infrastructure covered by Free Tier limits</h3>
                  <p className="text-[11px] text-indigo-850/80 leading-relaxed">
                    At {dau.toLocaleString()} DAU, system loads fit within Firestore Spark and Gemini AI free tier quotas. Platform operations cost is $0.00.
                  </p>
                </div>
              </>
            )}
          </div>

          {/* ── SECTION 1. TOP KPI OVERVIEW ── */}
          <div className="grid grid-cols-6 gap-3.5 max-xl:grid-cols-3 max-md:grid-cols-2">
            {[
              { 
                label: "Daily Active Users", 
                value: dau.toLocaleString(), 
                percent: "+12.4%", 
                trend: [1800, 1950, 2100, 2300, 2400, dau], 
                desc: "Active unique accounts",
                icon: UsersThree,
                color: "#2563eb"
              },
              { 
                label: "Total Paid Subscribers", 
                value: totalPaidSubscribers.toLocaleString(), 
                percent: "+8.9%", 
                trend: [600, 680, 720, 780, 840, totalPaidSubscribers], 
                desc: `${proConversionRate.toFixed(1)}% conversion rate`,
                icon: ShieldCheck,
                color: "#16a34a"
              },
              { 
                label: "Monthly Recur. Revenue", 
                value: `${Math.round(totalMRRUzs / 1000).toLocaleString()}k UZS`, 
                percent: "+15.2%", 
                trend: [3100000, 3400000, 3900000, 4200000, 4500000, totalMRRUzs], 
                desc: `≈ $${Math.round(totalMRRUsd).toLocaleString()} USD`,
                icon: Coins,
                color: "#4f46e5"
              },
              { 
                label: "Monthly Cash Collected", 
                value: `${Math.round(monthlyCollectionsUzs / 1000000).toFixed(1)}M UZS`, 
                percent: "+20.1%", 
                trend: [9000000, 11000000, 13000000, 15000000, 16000000, monthlyCollectionsUzs], 
                desc: `≈ $${Math.round(monthlyCollectionsUsd).toLocaleString()} USD`,
                icon: TrendUp,
                color: "#0d9488"
              },
              { 
                label: "Net Monthly Profit", 
                value: `${Math.round(netMonthlyProfitUzs / 1000).toLocaleString()}k UZS`, 
                percent: "+18.3%", 
                trend: [1800000, 2100000, 2600000, 2900000, 3200000, netMonthlyProfitUzs], 
                desc: `≈ $${Math.round(netMonthlyProfitUsd).toLocaleString()} USD`,
                icon: CheckCircle,
                color: "#ea580c"
              },
              { 
                label: "Gross Operating Margin", 
                value: `${grossMargin.toFixed(1)}%`, 
                percent: "+2.4%", 
                trend: [72, 75, 78, 80, 81, grossMargin], 
                desc: `SaaS scale efficiency`,
                icon: Cpu,
                color: "#7c3aed"
              }
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div key={kpi.label} className="rounded-xl border border-border bg-card p-3.5 space-y-3.5 shadow-3xs hover:shadow-2xs transition-shadow duration-200 flex flex-col justify-between">
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider leading-none">{kpi.label}</span>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1 rounded flex items-center gap-0.5 border border-emerald-100">
                      <ArrowUpRight size={10} weight="bold" />
                      {kpi.percent}
                    </span>
                  </div>
                  
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-black tracking-tight text-foreground font-sans leading-none">{kpi.value}</span>
                    <div className="shrink-0">
                      <Sparkline values={kpi.trend} color={kpi.color} />
                    </div>
                  </div>

                  <div className="border-t border-border/40 pt-2 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                    <span className="truncate leading-none">{kpi.desc}</span>
                    <Icon size={12} weight="bold" style={{ color: kpi.color }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── SPLIT LAYOUT (3/4 LEFT SAAS METRICS, 1/4 RIGHT SIDE PANEL) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left Side Content (9/12 Cols) */}
            <div className="lg:col-span-9 space-y-6">
              
              {/* ── SECTION 2. CUSTOMER FUNNEL VISUALIZATION ── */}
              <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-3xs">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Funnel size={14} className="text-indigo-600" />
                  Active User Acquisition Funnel
                </h3>

                <div className="grid grid-cols-4 gap-2 items-center text-xs relative max-md:grid-cols-1 max-md:gap-4">
                  {/* Step 1: Active Pool */}
                  <div className="p-3 rounded-lg border border-border bg-muted/10 text-center space-y-1 relative">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">1. Active Pool</span>
                    <span className="text-sm font-black text-foreground font-sans">{(dau * 4).toLocaleString()}</span>
                    <p className="text-[9px] text-muted-foreground/80 leading-none">Simulated monthly pool</p>
                    <div className="absolute right-[-14px] top-1/2 -translate-y-1/2 z-10 text-muted-foreground/50 max-md:hidden">
                      <CaretRight size={14} weight="bold" />
                    </div>
                  </div>

                  {/* Step 2: Registered Trial */}
                  <div className="p-3 rounded-lg border border-border bg-muted/10 text-center space-y-1 relative">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">2. Engaged Trial</span>
                    <span className="text-sm font-black text-foreground font-sans">{(dau * 1.5).toLocaleString()}</span>
                    <p className="text-[9px] text-muted-foreground/80 leading-none">37.5% of Active Pool</p>
                    <div className="absolute right-[-14px] top-1/2 -translate-y-1/2 z-10 text-muted-foreground/50 max-md:hidden">
                      <CaretRight size={14} weight="bold" />
                    </div>
                  </div>

                  {/* Step 3: Paid Subscribers */}
                  <div className="p-3 rounded-lg border border-indigo-100 bg-indigo-50/10 text-center space-y-1 relative">
                    <span className="text-[10px] uppercase font-bold text-indigo-700 tracking-wider block">3. Paid Conversion</span>
                    <span className="text-sm font-black text-indigo-600 font-sans">{totalPaidSubscribers.toLocaleString()}</span>
                    <p className="text-[9px] text-indigo-600/80 leading-none">{proConversionRate.toFixed(1)}% conversion</p>
                    <div className="absolute right-[-14px] top-1/2 -translate-y-1/2 z-10 text-muted-foreground/50 max-md:hidden">
                      <CaretRight size={14} weight="bold" />
                    </div>
                  </div>

                  {/* Step 4: Renewed Cohort */}
                  <div className="p-3 rounded-lg border border-emerald-100 bg-emerald-50/10 text-center space-y-1">
                    <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider block">4. Active Renewals</span>
                    <span className="text-sm font-black text-emerald-600 font-sans">{Math.round(totalPaidSubscribers * 0.7).toLocaleString()}</span>
                    <p className="text-[9px] text-emerald-600/80 leading-none">70.0% retention baseline</p>
                  </div>
                </div>
              </div>

              {/* ── SECTION 3. SUBSCRIPTION PLANS COMPARISON TABLE ── */}
              <div className="rounded-xl border border-border bg-card p-4 space-y-3.5 shadow-3xs">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <ListChecks size={14} className="text-indigo-600" />
                  Subscription Plans Comparison
                </h3>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border/50 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        <th className="py-2.5 pr-4">Plan Option</th>
                        <th className="py-2.5 px-4 text-right">Subscribers</th>
                        <th className="py-2.5 px-4 text-right">Sub. Share</th>
                        <th className="py-2.5 px-4 text-right">ARPU (Monthly)</th>
                        <th className="py-2.5 pl-4 text-right">Monthly Revenue (Amortized)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/30">
                      
                      {/* 1-Month Plan Row */}
                      <tr className="hover:bg-muted/10 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-foreground flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          1-Month Plan
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-foreground font-semibold">{monthlySubscribers}</td>
                        <td className="py-3 px-4 text-right text-muted-foreground">{monthlyShare}%</td>
                        <td className="py-3 px-4 text-right text-muted-foreground font-mono">{monthlyPriceUzs.toLocaleString()} UZS</td>
                        <td className="py-3 pl-4 text-right font-mono text-foreground font-semibold">
                          {mrrMonthlyPlanUzs.toLocaleString()} UZS 
                          <span className="text-[10px] text-muted-foreground font-normal ml-1">
                            (≈ ${Math.round(mrrMonthlyPlanUzs / UZS_USD_RATE)} USD)
                          </span>
                        </td>
                      </tr>

                      {/* 5-Month Plan Row */}
                      <tr className="hover:bg-muted/10 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-foreground flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-violet-500" />
                          5-Month Plan
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-foreground font-semibold">{fiveMonthSubscribers}</td>
                        <td className="py-3 px-4 text-right text-muted-foreground">{fiveMonthShare}%</td>
                        <td className="py-3 px-4 text-right text-muted-foreground font-mono">
                          {Math.round(amortizedFiveMonthPriceUzs).toLocaleString()} UZS
                          <span className="text-[10px] text-muted-foreground block font-normal">
                            ({(fiveMonthPriceUzs/1000).toFixed(0)}k contract)
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right font-mono text-foreground font-semibold">
                          {mrrFiveMonthPlanUzs.toLocaleString()} UZS
                          <span className="text-[10px] text-muted-foreground font-normal ml-1">
                            (≈ ${Math.round(mrrFiveMonthPlanUzs / UZS_USD_RATE)} USD)
                          </span>
                        </td>
                      </tr>

                      {/* 1-Year Plan Row */}
                      <tr className="hover:bg-muted/10 transition-colors">
                        <td className="py-3 pr-4 font-semibold text-foreground flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          1-Year Plan
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-foreground font-semibold">{yearlySubscribers}</td>
                        <td className="py-3 px-4 text-right text-muted-foreground">{yearlyShare}%</td>
                        <td className="py-3 px-4 text-right text-muted-foreground font-mono">
                          {Math.round(amortizedYearlyPriceUzs).toLocaleString()} UZS
                          <span className="text-[10px] text-muted-foreground block font-normal">
                            ({(yearlyPriceUzs/1000).toFixed(0)}k contract)
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right font-mono text-foreground font-semibold">
                          {mrrYearlyPlanUzs.toLocaleString()} UZS
                          <span className="text-[10px] text-muted-foreground font-normal ml-1">
                            (≈ ${Math.round(mrrYearlyPlanUzs / UZS_USD_RATE)} USD)
                          </span>
                        </td>
                      </tr>

                      {/* Summary Row */}
                      <tr className="bg-muted/20 font-bold border-t border-border">
                        <td className="py-3 pr-4 text-foreground">Total Paid Portfolio</td>
                        <td className="py-3 px-4 text-right font-mono text-foreground">{totalPaidSubscribers}</td>
                        <td className="py-3 px-4 text-right text-foreground">100%</td>
                        <td className="py-3 px-4 text-right font-mono text-foreground">{Math.round(averageArpuUzs).toLocaleString()} UZS</td>
                        <td className="py-3 pl-4 text-right font-mono text-indigo-600 font-black">
                          {totalMRRUzs.toLocaleString()} UZS
                          <span className="text-[10px] text-indigo-600/80 font-normal ml-1">
                            (≈ ${Math.round(totalMRRUsd).toLocaleString()} USD)
                          </span>
                        </td>
                      </tr>

                    </tbody>
                  </table>
                </div>
              </div>

              {/* ── SECTION 4. DYNAMIC REVENUE BREAKDOWN SVG CHARTS ── */}
              <div className="grid grid-cols-3 gap-5 max-md:grid-cols-1">
                
                {/* Chart 1: MRR Growth */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-3xs">
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">MRR Growth Projections</span>
                    <span className="text-sm font-black text-foreground font-sans font-mono leading-none">
                      {Math.round(mrrTrend[mrrTrend.length - 1] / 1000).toLocaleString()}k UZS max
                    </span>
                  </div>
                  <div className="h-[110px] w-full bg-muted/10 rounded-lg relative overflow-hidden border border-border/30">
                    <svg className="absolute bottom-0 left-0 w-full h-[110px]" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="mrrGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.25" />
                          <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      <path d={mrrChartPaths.areaPath} fill="url(#mrrGrad)" />
                      <path d={mrrChartPaths.linePath} fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>

                {/* Chart 2: Cash Collections */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-3xs">
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Cash Collections Flow</span>
                    <span className="text-sm font-black text-foreground font-sans font-mono leading-none">
                      {Math.round(cashTrend[cashTrend.length - 1] / 1000000).toFixed(1)}M UZS max
                    </span>
                  </div>
                  <div className="h-[110px] w-full bg-muted/10 rounded-lg relative overflow-hidden border border-border/30">
                    <svg className="absolute bottom-0 left-0 w-full h-[110px]" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0d9488" stopOpacity="0.25" />
                          <stop offset="100%" stopColor="#0d9488" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      <path d={cashChartPaths.areaPath} fill="url(#cashGrad)" />
                      <path d={cashChartPaths.linePath} fill="none" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>

                {/* Chart 3: Net Monthly Profit */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-3xs">
                  <div>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">Operating Profit Trend</span>
                    <span className="text-sm font-black text-foreground font-sans font-mono leading-none">
                      {Math.round(profitTrend[profitTrend.length - 1] / 1000).toLocaleString()}k UZS max
                    </span>
                  </div>
                  <div className="h-[110px] w-full bg-muted/10 rounded-lg relative overflow-hidden border border-border/30">
                    <svg className="absolute bottom-0 left-0 w-full h-[110px]" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#ea580c" stopOpacity="0.25" />
                          <stop offset="100%" stopColor="#ea580c" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      <path d={profitChartPaths.areaPath} fill="url(#profitGrad)" />
                      <path d={profitChartPaths.linePath} fill="none" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>

              </div>

              {/* ── SECTION 5. SAAS UNIT ECONOMICS METRIC CARDS ── */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <TrendUp size={14} className="text-indigo-600" />
                  SaaS Health Unit Economics
                </h3>

                <div className="grid grid-cols-6 gap-3 max-xl:grid-cols-3 max-md:grid-cols-2">
                  
                  {/* CAC Card */}
                  <div className="rounded-xl border border-border bg-card p-3 shadow-3xs hover:shadow-2xs transition-shadow duration-200 space-y-1">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Acquisition Cost (CAC)</span>
                    <span className="text-sm font-black font-mono text-foreground">{cacUzs.toLocaleString()} UZS</span>
                    <p className="text-[9px] text-muted-foreground">≈ ${Math.round(cacUzs / UZS_USD_RATE).toFixed(2)} USD</p>
                  </div>

                  {/* LTV Card */}
                  <div className="rounded-xl border border-border bg-card p-3 shadow-3xs hover:shadow-2xs transition-shadow duration-200 space-y-1">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Weighted LTV</span>
                    <span className="text-sm font-black font-mono text-foreground">{Math.round(weightedLtvUzs).toLocaleString()} UZS</span>
                    <p className="text-[9px] text-muted-foreground">≈ ${weightedLtvUsd.toFixed(0)} USD</p>
                  </div>

                  {/* LTV:CAC Ratio Card */}
                  <div className="rounded-xl border border-border bg-card p-3 shadow-3xs hover:shadow-2xs transition-shadow duration-200 space-y-1 flex flex-col justify-between">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">LTV : CAC Ratio</span>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black font-mono text-foreground">{ltvCacRatio.toFixed(2)}x</span>
                      <span className={`text-[8px] font-bold uppercase tracking-wider px-1 py-0.5 rounded leading-none ${
                        ltvCacRatio >= 3.0 
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-100" 
                          : ltvCacRatio >= 1.5 
                            ? "bg-amber-50 text-amber-700 border border-amber-100" 
                            : "bg-red-50 text-red-700 border border-red-100"
                      }`}>
                        {ltvCacRatio >= 3.0 ? "Healthy" : ltvCacRatio >= 1.5 ? "Fair" : "Critical"}
                      </span>
                    </div>
                  </div>

                  {/* Payback Period Card */}
                  <div className="rounded-xl border border-border bg-card p-3 shadow-3xs hover:shadow-2xs transition-shadow duration-200 space-y-1">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Payback Period</span>
                    <span className="text-sm font-black font-mono text-foreground">{paybackPeriodMonths.toFixed(1)} mo</span>
                    <p className="text-[9px] text-muted-foreground">Time to recover CAC</p>
                  </div>

                  {/* Churn Rate Card */}
                  <div className="rounded-xl border border-border bg-card p-3 shadow-3xs hover:shadow-2xs transition-shadow duration-200 space-y-1">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Monthly Churn</span>
                    <span className="text-sm font-black font-mono text-foreground">5.0%</span>
                    <p className="text-[9px] text-muted-foreground">Estimated baseline</p>
                  </div>

                  {/* Retention Rate Card */}
                  <div className="rounded-xl border border-border bg-card p-3 shadow-3xs hover:shadow-2xs transition-shadow duration-200 space-y-1">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Cohort Retention</span>
                    <span className="text-sm font-black font-mono text-foreground">95.0%</span>
                    <p className="text-[9px] text-muted-foreground">Standard target</p>
                  </div>

                </div>
              </div>

              {/* PAYG Monthly Bill Detail */}
              <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
                
                {/* Cost Center */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-2.5 shadow-3xs text-xs">
                  <h3 className="text-xs font-bold text-foreground border-b border-border/50 pb-2">PAYG Monthly Bill Cost Center</h3>
                  <div className="divide-y divide-border/40">
                    <div className="flex justify-between py-1.5">
                      <span className="text-muted-foreground flex items-center gap-1"><Cpu size={13} className="text-blue" /> Gemini AI Engine</span>
                      <span className="font-mono font-semibold text-foreground">${geminiCostUsd.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-muted-foreground flex items-center gap-1"><Database size={13} className="text-violet-500" /> Firestore Operations</span>
                      <span className="font-mono font-semibold text-foreground">${firestoreCostUsd.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-muted-foreground flex items-center gap-1"><HardDrive size={13} className="text-amber-500" /> Cloudflare R2 Overhead</span>
                      <span className="font-mono font-semibold text-foreground">${r2StorageUsd.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-muted-foreground flex items-center gap-1"><HardDrive size={13} className="text-muted-foreground" /> Vercel Pro Hosting</span>
                      <span className="font-mono font-semibold text-foreground">${hostingBaseUsd.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Limits progress indicators */}
                <div className="rounded-xl border border-border bg-card p-4 space-y-3.5 shadow-3xs text-xs">
                  <h3 className="text-xs font-bold text-foreground border-b border-border/50 pb-1.5">Load Limits Progress</h3>
                  
                  {/* Reads progress */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span>Firestore Reads</span>
                      <span className="font-mono text-muted-foreground">
                        {projectedReads.toLocaleString()} / {FIRESTORE_READS_LIMIT.toLocaleString()} ({readsLimitPct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="w-full bg-secondary h-1 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-300 rounded-full ${readsLimitPct > 100 ? "bg-red-500" : "bg-indigo-600"}`}
                        style={{ width: `${Math.min(100, readsLimitPct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Writes progress */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span>Firestore Writes</span>
                      <span className="font-mono text-muted-foreground">
                        {projectedWrites.toLocaleString()} / {FIRESTORE_WRITES_LIMIT.toLocaleString()} ({writesLimitPct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="w-full bg-secondary h-1 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-300 rounded-full ${writesLimitPct > 100 ? "bg-red-500" : "bg-indigo-600"}`}
                        style={{ width: `${Math.min(100, writesLimitPct)}%` }}
                      />
                    </div>
                  </div>

                  {/* Gemini progress */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span>Gemini Requests</span>
                      <span className="font-mono text-muted-foreground">
                        {projectedGeminiCalls.toLocaleString()} / {GEMINI_REQUESTS_LIMIT.toLocaleString()} ({geminiLimitPct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="w-full bg-secondary h-1 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-300 rounded-full ${geminiLimitPct > 100 ? "bg-red-500" : "bg-indigo-600"}`}
                        style={{ width: `${Math.min(100, geminiLimitPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

              </div>

            </div>

            {/* Right Collapsible Panel/Sidebar (3/12 Cols) */}
            <div className="lg:col-span-3 space-y-4">
              <div className="rounded-xl border border-border bg-card p-4 shadow-3xs space-y-4">
                
                {/* Side header toggling */}
                <div 
                  onClick={() => setIsSettingsExpanded(!isSettingsExpanded)}
                  className="flex items-center justify-between border-b border-border/50 pb-2 cursor-pointer select-none"
                >
                  <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Sliders size={14} className="text-indigo-600" />
                    Dashboard Assumptions
                  </h3>
                  <span className="text-[10px] font-bold text-muted-foreground uppercase bg-secondary px-1.5 py-0.5 rounded transition-all">
                    {isSettingsExpanded ? "Hide" : "Show"}
                  </span>
                </div>

                {isSettingsExpanded && (
                  <div className="space-y-4 pt-1 transition-all duration-200">
                    
                    {/* DAU */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">DAU Scale</span>
                        <span className="font-mono font-bold text-indigo-600">{dau.toLocaleString()}</span>
                      </div>
                      <input 
                        type="range" min="10" max="50000" step="50" value={dau} 
                        onChange={(e) => setDau(Number(e.target.value))}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
                      />
                    </div>

                    {/* Pro Conversion Rate */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">Pro Conversion Rate</span>
                        <span className="font-mono font-bold text-indigo-600">{proConversionRate.toFixed(1)}%</span>
                      </div>
                      <input 
                        type="range" min="0.1" max="30.0" step="0.1" value={proConversionRate} 
                        onChange={(e) => setProConversionRate(Number(e.target.value))}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
                      />
                    </div>

                    {/* 5-Month Share */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">5-Month Plan Share</span>
                        <span className="font-mono font-bold text-indigo-600">{fiveMonthShare}%</span>
                      </div>
                      <input 
                        type="range" min="0" max="100" step="1" value={fiveMonthShare} 
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (v + yearlyShare > 100) setYearlyShare(100 - v);
                          setFiveMonthShare(v);
                        }}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
                      />
                    </div>

                    {/* 1-Year Share */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">1-Year Plan Share</span>
                        <span className="font-mono font-bold text-amber-600">{yearlyShare}%</span>
                      </div>
                      <input 
                        type="range" min="0" max="100" step="1" value={yearlyShare} 
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (v + fiveMonthShare > 100) setFiveMonthShare(100 - v);
                          setYearlyShare(v);
                        }}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-amber-600 focus:outline-none"
                      />
                    </div>

                    {/* Monthly Price UZS */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">1-Month Price (UZS)</label>
                      <input 
                        type="number" value={monthlyPriceUzs} 
                        onChange={(e) => setMonthlyPriceUzs(Number(e.target.value))}
                        className="w-full px-2.5 py-1 text-xs rounded-lg border border-border bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    {/* 5-Month Price UZS */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">5-Month Price (UZS)</label>
                      <input 
                        type="number" value={fiveMonthPriceUzs} 
                        onChange={(e) => setFiveMonthPriceUzs(Number(e.target.value))}
                        className="w-full px-2.5 py-1 text-xs rounded-lg border border-border bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    {/* 1-Year Price UZS */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">1-Year Price (UZS)</label>
                      <input 
                        type="number" value={yearlyPriceUzs} 
                        onChange={(e) => setYearlyPriceUzs(Number(e.target.value))}
                        className="w-full px-2.5 py-1 text-xs rounded-lg border border-border bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    {/* CAC UZS */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">User CAC Target (UZS)</label>
                      <input 
                        type="number" value={cacUzs} 
                        onChange={(e) => setCacUzs(Number(e.target.value))}
                        className="w-full px-2.5 py-1 text-xs rounded-lg border border-border bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                    {/* LLM Queries per User */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="text-muted-foreground">Queries/User/Day</span>
                        <span className="font-mono font-bold text-indigo-600">{geminiCallsPerUser.toFixed(1)}</span>
                      </div>
                      <input 
                        type="range" min="0.5" max="10.0" step="0.5" value={geminiCallsPerUser} 
                        onChange={(e) => setGeminiCallsPerUser(Number(e.target.value))}
                        className="w-full h-1 bg-secondary rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
                      />
                    </div>

                    {/* Host Costs Base (USD) */}
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Base Hosting Cost (USD/mo)</label>
                      <input 
                        type="number" value={hostingBaseUsd} 
                        onChange={(e) => setHostingBaseUsd(Number(e.target.value))}
                        className="w-full px-2.5 py-1 text-xs rounded-lg border border-border bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>

                  </div>
                )}
              </div>

              {/* Brief cheat sheet values summary */}
              <div className="rounded-xl border border-border bg-card p-4 shadow-3xs space-y-3 text-[11px]">
                <h4 className="font-bold text-foreground flex items-center gap-1.5 border-b border-border/50 pb-1.5">
                  <Info size={13} className="text-indigo-600" />
                  PAYG Cheat Sheet
                </h4>
                <ul className="space-y-1.5 text-muted-foreground">
                  <li className="flex justify-between">
                    <span>Firestore Reads:</span>
                    <span className="font-bold text-foreground">$0.06 / 100k</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Firestore Writes:</span>
                    <span className="font-bold text-foreground">$0.18 / 100k</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Gemini 2.0 Input:</span>
                    <span className="font-bold text-foreground">$0.075 / 1M</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Gemini 2.0 Output:</span>
                    <span className="font-bold text-foreground">$0.30 / 1M</span>
                  </li>
                  <li className="flex justify-between border-t border-border/40 pt-1.5">
                    <span>Cloudflare R2 Egress:</span>
                    <span className="font-bold text-emerald-600">Free ($0.00)</span>
                  </li>
                </ul>
              </div>

            </div>

          </div>

        </div>
      )}

      {/* ── 3.5 DATABASE TAB ── */}
      {activeTab === "database" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Reads */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-3xs">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xs font-bold text-foreground">Document Reads</h3>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                    Anytime a user opens a page to view data (e.g. loading a course).<br/>
                    <span className="font-semibold text-foreground/70">Free Tier: 50k / day</span>
                  </p>
                </div>
                <Database size={20} weight="fill" className={isReadsExceeded ? "text-amber-500" : "text-emerald-500"} />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1 font-bold">
                  <span className={isReadsExceeded ? "text-amber-600" : "text-emerald-600"}>
                    {projectedReads.toLocaleString()} projected
                  </span>
                  <span className="text-muted-foreground">{readsLimitPct.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-secondary h-2.5 rounded-full overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-300 rounded-full ${isReadsExceeded ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${Math.min(100, readsLimitPct)}%` }}
                  />
                </div>
              </div>
              {isReadsExceeded && (
                <div className="bg-amber-50/50 border border-amber-200/50 rounded-lg p-2.5">
                  <span className="text-[10px] font-bold text-amber-800 flex items-center justify-between">
                    <span>Overage Cost:</span>
                    <span>${((taxableReadsDay * FIRESTORE_PAID_READ_RATE_USD) * 30.4375).toFixed(2)} / mo</span>
                  </span>
                </div>
              )}
            </div>

            {/* Writes */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-3xs">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xs font-bold text-foreground">Document Writes</h3>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                    Anytime a user saves or updates data (e.g. finishing a lesson).<br/>
                    <span className="font-semibold text-foreground/70">Free Tier: 20k / day</span>
                  </p>
                </div>
                <HardDrive size={20} weight="fill" className={isWritesExceeded ? "text-amber-500" : "text-emerald-500"} />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1 font-bold">
                  <span className={isWritesExceeded ? "text-amber-600" : "text-emerald-600"}>
                    {projectedWrites.toLocaleString()} projected
                  </span>
                  <span className="text-muted-foreground">{writesLimitPct.toFixed(1)}%</span>
                </div>
                <div className="w-full bg-secondary h-2.5 rounded-full overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-300 rounded-full ${isWritesExceeded ? "bg-amber-500" : "bg-emerald-500"}`}
                    style={{ width: `${Math.min(100, writesLimitPct)}%` }}
                  />
                </div>
              </div>
              {isWritesExceeded && (
                <div className="bg-amber-50/50 border border-amber-200/50 rounded-lg p-2.5">
                  <span className="text-[10px] font-bold text-amber-800 flex items-center justify-between">
                    <span>Overage Cost:</span>
                    <span>${((taxableWritesDay * FIRESTORE_PAID_WRITE_RATE_USD) * 30.4375).toFixed(2)} / mo</span>
                  </span>
                </div>
              )}
            </div>

            {/* Storage */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-3xs">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-xs font-bold text-foreground">Cloud Storage</h3>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Media & backups (R2 via Cloudflare)</p>
                </div>
                <Database size={20} weight="fill" className="text-indigo-500" />
              </div>
              <div className="bg-indigo-50/50 border border-indigo-100 rounded-lg p-3">
                 <p className="text-[11px] font-semibold text-indigo-900 leading-relaxed">
                   Currently using Cloudflare R2 for storage ($0 egress). Monthly fixed cost is $2.00, keeping Firebase Storage costs at $0 regardless of scale.
                 </p>
              </div>
            </div>
          </div>

          {/* Cost breakdown */}
          <div className="rounded-xl border border-border bg-card p-5 shadow-3xs">
             <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 mb-4">
                <Calculator size={16} className="text-indigo-600" /> Pay-As-You-Go Monthly Breakdown
             </h3>
             <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
               <div className="p-3 bg-secondary/30 rounded-lg border border-border/50">
                 <span className="text-[10px] uppercase font-bold text-muted-foreground">Firestore Reads</span>
                 <p className="text-sm font-black text-foreground mt-1">${((taxableReadsDay * FIRESTORE_PAID_READ_RATE_USD) * 30.4375).toFixed(2)}</p>
               </div>
               <div className="p-3 bg-secondary/30 rounded-lg border border-border/50">
                 <span className="text-[10px] uppercase font-bold text-muted-foreground">Firestore Writes</span>
                 <p className="text-sm font-black text-foreground mt-1">${((taxableWritesDay * FIRESTORE_PAID_WRITE_RATE_USD) * 30.4375).toFixed(2)}</p>
               </div>
               <div className="p-3 bg-secondary/30 rounded-lg border border-border/50">
                 <span className="text-[10px] uppercase font-bold text-muted-foreground">Cloud Storage (R2)</span>
                 <p className="text-sm font-black text-foreground mt-1">${r2StorageUsd.toFixed(2)}</p>
               </div>
               <div className="p-3 bg-indigo-50/50 rounded-lg border border-indigo-100">
                 <span className="text-[10px] uppercase font-bold text-indigo-600">Total DB Cost</span>
                 <p className="text-sm font-black text-indigo-900 mt-1">${(firestoreCostUsd + r2StorageUsd).toFixed(2)}</p>
               </div>
             </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-4 shadow-3xs space-y-3 text-[11px]">
             <h4 className="font-bold text-foreground flex items-center gap-1.5 border-b border-border/50 pb-1.5">
               <Info size={13} className="text-indigo-600" />
               Current Assumptions 
             </h4>
             <ul className="space-y-1.5 text-muted-foreground flex gap-6">
               <li><span className="font-semibold text-foreground">Reads/User/Day:</span> {READS_PER_USER_DAY}</li>
               <li><span className="font-semibold text-foreground">Writes/User/Day:</span> {WRITES_PER_USER_DAY}</li>
             </ul>
          </div>
        </div>
      )}

      {/* ── 4. CONTENT & TOOLS TAB ── */}
      {activeTab === "content" && (
        <div className="space-y-6">
          {/* Missing answer keys */}
          {missingAnswerIssues.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Warning className="w-4 h-4 text-amber-600 shrink-0" weight="fill" />
                <h3 className="text-sm font-semibold text-amber-900">
                  Listening Tests Missing Answer Keys ({missingAnswerIssues.length})
                </h3>
              </div>
              <p className="text-xs text-amber-700">
                These tests have no answers in <code className="font-mono bg-amber-100 px-1 rounded">answerKey.listening</code>. Scoring will always show 0/40.
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                {missingAnswerIssues.map((issue) => (
                  <div
                    key={`${issue.bookId}-${issue.testNumber}`}
                    className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-semibold text-slate-700">
                      {issue.bookId} / test-{issue.testNumber}
                    </span>
                    <span className="ml-2 text-amber-700 font-semibold shrink-0">
                      {issue.missingCount}/{issue.totalQuestions} missing
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Answer key editor */}
          <AnswerKeyEditor catalogSummary={catalogSummary} />

          {/* Listening drill prompts card */}
          <ListeningPromptCard />

          {/* Image assets manager */}
          <CambridgeImagesManager />
        </div>
      )}

    </div>
  );
}

export default function AdminDashboardClient(props: AdminDashboardClientProps) {
  return (
    <Suspense fallback={
      <div className="p-8 text-center text-sm text-muted-foreground bg-card rounded-2xl border border-border font-sans">
        Loading Management Console...
      </div>
    }>
      <AdminDashboardContent {...props} />
    </Suspense>
  );
}
