"use client";

import { useState } from "react";
import Link from "next/link";
import { 
  Calculator, 
  Database, 
  Cpu, 
  Coins, 
  ArrowLeft, 
  Warning,
  CheckCircle,
  Info,
  TrendUp,
  HardDrive
} from "@phosphor-icons/react";

interface CalculatorProps {
  initialUsers: number;
  initialSessions: number;
  initialFeedback: number;
}

export default function CalculatorComponent({ 
  initialUsers, 
  initialSessions, 
  initialFeedback 
}: CalculatorProps) {
  // Configurable inputs
  const [dau, setDau] = useState<number>(1000);
  const [conversionRate, setConversionRate] = useState<number>(5.0); // % of free users that convert to Pro
  const [planMix, setPlanMix] = useState<number>(60); // % of Pro users on 6-month plan vs Monthly
  const [geminiCalls, setGeminiCalls] = useState<number>(2.0); // average LLM calls per DAU per day

  // Exchange rate
  const UZS_USD_RATE = 12800; // 1 USD = 12,800 UZS

  // Get9 Plan Prices (UZS)
  const MONTHLY_PRICE_UZS = 99000;
  const BIANNUAL_PRICE_MO_UZS = 83333; // 500k for 6 months -> approx 83,333/mo

  // Constant metrics from codebase analysis
  const READS_PER_USER_DAY = 20; // dashboard init, profile checks, progress page
  const WRITES_PER_USER_DAY = 5;  // completed lessons, recorded attempts, daily progress tracking

  // Free Tier Daily Limits
  const FIRESTORE_READS_LIMIT = 50000;
  const FIRESTORE_WRITES_LIMIT = 20000;
  const GEMINI_REQUESTS_LIMIT = 1500;

  // Pay-As-You-Go Rates
  const FIRESTORE_PAID_READ_RATE_USD = 0.06 / 100000; // $0.06 per 100k reads
  const FIRESTORE_PAID_WRITE_RATE_USD = 0.18 / 100000; // $0.18 per 100k writes
  const GEMINI_INPUT_RATE_USD = 0.075 / 1000000; // $0.075 per 1M tokens
  const GEMINI_OUTPUT_RATE_USD = 0.30 / 1000000; // $0.30 per 1M tokens

  // Token estimations per query
  const AVG_INPUT_TOKENS = 1500; // prompts, context, system instructions
  const AVG_OUTPUT_TOKENS = 400;  // band grading reports & chat answers

  // 1. Calculations: Infrastructure Load
  const projectedReads = dau * READS_PER_USER_DAY;
  const projectedWrites = dau * WRITES_PER_USER_DAY;
  const projectedGeminiCalls = dau * geminiCalls;

  const readsLimitPct = (projectedReads / FIRESTORE_READS_LIMIT) * 100;
  const writesLimitPct = (projectedWrites / FIRESTORE_WRITES_LIMIT) * 100;
  const geminiLimitPct = (projectedGeminiCalls / GEMINI_REQUESTS_LIMIT) * 100;

  // 2. Calculations: Pay-As-You-Go Monthly Costs (USD & UZS)
  // Firestore (Only volume exceeding the free limit is billed)
  const taxableReadsDay = Math.max(0, projectedReads - FIRESTORE_READS_LIMIT);
  const taxableWritesDay = Math.max(0, projectedWrites - FIRESTORE_WRITES_LIMIT);
  const firestoreDailyCostUsd = (taxableReadsDay * FIRESTORE_PAID_READ_RATE_USD) + (taxableWritesDay * FIRESTORE_PAID_WRITE_RATE_USD);
  const firestoreMonthlyCostUsd = firestoreDailyCostUsd * 30.4375;

  // Gemini (Billed on total volume for API execution)
  const geminiDailyInputCostUsd = projectedGeminiCalls * AVG_INPUT_TOKENS * GEMINI_INPUT_RATE_USD;
  const geminiDailyOutputCostUsd = projectedGeminiCalls * AVG_OUTPUT_TOKENS * GEMINI_OUTPUT_RATE_USD;
  const geminiDailyCostUsd = geminiDailyInputCostUsd + geminiDailyOutputCostUsd;
  const geminiMonthlyCostUsd = geminiDailyCostUsd * 30.4375;

  // Baseline Hosting & Operations Estimates (USD)
  const vercelHostingCostUsd = 20.00; // Vercel Pro Plan
  const cloudflareR2CostUsd = 2.00; // Storage + Class A/B request limits overhead

  // Total operating costs
  const totalMonthlyCostUsd = firestoreMonthlyCostUsd + geminiMonthlyCostUsd + vercelHostingCostUsd + cloudflareR2CostUsd;
  const totalMonthlyCostUzs = totalMonthlyCostUsd * UZS_USD_RATE;

  // 3. Calculations: Business & Revenue
  const projectedSubscribers = Math.round(dau * (conversionRate / 100));
  
  // Weighted Average Revenue Per User (ARPU) in UZS
  const weightedArpuUzs = ((planMix / 100) * BIANNUAL_PRICE_MO_UZS) + ((1 - planMix / 100) * MONTHLY_PRICE_UZS);
  
  // Gross revenues
  const monthlyRevenueUzs = projectedSubscribers * weightedArpuUzs;
  const monthlyRevenueUsd = monthlyRevenueUzs / UZS_USD_RATE;

  // Gross profit & profit margins
  const netProfitUsd = Math.max(0, monthlyRevenueUsd - totalMonthlyCostUsd);
  const netProfitUzs = netProfitUsd * UZS_USD_RATE;
  
  const profitMargin = monthlyRevenueUsd > 0 ? (netProfitUsd / monthlyRevenueUsd) * 100 : 0;

  // Determine system status
  const isReadsExceeded = projectedReads > FIRESTORE_READS_LIMIT;
  const isWritesExceeded = projectedWrites > FIRESTORE_WRITES_LIMIT;
  const isGeminiExceeded = projectedGeminiCalls > GEMINI_REQUESTS_LIMIT;
  const anyExceeded = isReadsExceeded || isWritesExceeded || isGeminiExceeded;

  return (
    <div className="space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft size={13} weight="bold" /> Back to Admin
        </Link>
      </div>

      {/* Hero Stats */}
      <div className="grid grid-cols-3 gap-4 max-md:grid-cols-1">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Total Registered Users</p>
          <p className="mt-1.5 text-3xl font-black text-foreground">{initialUsers}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Practice Sessions</p>
          <p className="mt-1.5 text-3xl font-black text-foreground">{initialSessions}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Feedback Inbox</p>
          <p className="mt-1.5 text-3xl font-black text-foreground">{initialFeedback}</p>
        </div>
      </div>

      {/* Main split grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left pane: Slider controls & inputs */}
        <div className="lg:col-span-5 space-y-6 rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 border-b border-border/50 pb-4">
            <Calculator size={20} className="text-brand-primary" weight="duotone" />
            <h2 className="text-base font-bold text-foreground">Controls &amp; Variables</h2>
          </div>

          {/* Slider 1: DAU */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-sm font-semibold">
              <span className="text-foreground">Daily Active Users (DAU)</span>
              <span className="text-brand-primary font-black font-mono bg-brand-primary/10 px-2 py-0.5 rounded-lg text-xs">
                {dau.toLocaleString()} users
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="10000"
              step="50"
              value={dau}
              onChange={(e) => setDau(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-brand-primary focus:outline-none"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>10</span>
              <span>1,000</span>
              <span>5,000</span>
              <span>10,000</span>
            </div>
          </div>

          {/* Slider 2: Conversion Rate */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-sm font-semibold">
              <span className="text-foreground">Pro Conversion Rate</span>
              <span className="text-emerald-600 font-black font-mono bg-emerald-50 px-2 py-0.5 rounded-lg text-xs border border-emerald-100">
                {conversionRate.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min="1.0"
              max="20.0"
              step="0.5"
              value={conversionRate}
              onChange={(e) => setConversionRate(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-emerald-500 focus:outline-none"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>1.0%</span>
              <span>5.0% (Avg)</span>
              <span>12.0% (High)</span>
              <span>20.0%</span>
            </div>
          </div>

          {/* Slider 3: Plan Mix (6-Month vs Monthly) */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-sm font-semibold">
              <span className="text-foreground">Plan Mix (6-Month Plan)</span>
              <span className="text-violet-600 font-black font-mono bg-violet-50 px-2 py-0.5 rounded-lg text-xs border border-violet-100">
                {planMix}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={planMix}
              onChange={(e) => setPlanMix(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-violet-500 focus:outline-none"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>0% (All Monthly)</span>
              <span>50%</span>
              <span>100% (All 6-Mo)</span>
            </div>
          </div>

          {/* Slider 4: Gemini Calls per User */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-sm font-semibold">
              <span className="text-foreground">AI Queries / User / Day</span>
              <span className="text-blue font-black font-mono bg-blue/10 px-2 py-0.5 rounded-lg text-xs">
                {geminiCalls.toFixed(1)} calls
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="10"
              step="0.5"
              value={geminiCalls}
              onChange={(e) => setGeminiCalls(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-lg appearance-none cursor-pointer accent-blue focus:outline-none"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
              <span>0.5 (Light)</span>
              <span>2.0 (Avg)</span>
              <span>5.0 (Active)</span>
              <span>10.0 (Heavy)</span>
            </div>
          </div>

          {/* Pricing assumptions card */}
          <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5 text-foreground font-semibold">
              <Info size={14} weight="fill" className="text-muted-foreground/80" />
              <span>Revenue Benchmark Constants</span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Monthly Plan:</span>
                <span className="font-bold text-foreground">99,000 UZS / mo</span>
              </div>
              <div className="flex justify-between">
                <span>6-Month Plan:</span>
                <span className="font-bold text-foreground">500,000 UZS (83,333 UZS / mo)</span>
              </div>
              <div className="flex justify-between">
                <span>Estimated conversion rate:</span>
                <span className="font-bold text-foreground">{conversionRate}% of DAU</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right pane: Results & Projections */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Status Box */}
          <div className={`rounded-2xl border p-5 flex items-start gap-4 transition-colors duration-300 ${
            anyExceeded 
              ? "border-amber-200 bg-amber-50/40 text-amber-900" 
              : "border-emerald-200 bg-emerald-50/40 text-emerald-950"
          }`}>
            {anyExceeded ? (
              <>
                <Warning size={24} weight="fill" className="text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold">Action Required: Limits Exceeded</h3>
                  <p className="mt-1 text-xs text-amber-800/80 leading-relaxed">
                    At {dau.toLocaleString()} DAU, your traffic exceeds the daily free tier capabilities of Firebase Spark or Gemini AI Studio. You must upgrade to Firebase Blaze (Pay-As-You-Go) and utilize paid API billing setup.
                  </p>
                </div>
              </>
            ) : (
              <>
                <CheckCircle size={24} weight="fill" className="text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold">Safe Zone: Covered by Free Tier</h3>
                  <p className="mt-1 text-xs text-emerald-800/80 leading-relaxed">
                    Your projected volume of {dau.toLocaleString()} DAU operates fully within Firebase Spark&apos;s free daily tier and Gemini&apos;s free usage caps. Your estimated operating cost is <strong>$0.00</strong>.
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Business & Profitability Summary */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border/50 pb-4">
              <div className="flex items-center gap-2">
                <TrendUp size={20} className="text-emerald-500" weight="duotone" />
                <h2 className="text-base font-bold text-foreground">Monthly Business Model</h2>
              </div>
              <span className="text-[11px] font-semibold text-muted-foreground uppercase bg-secondary px-2.5 py-0.5 rounded-full">
                {projectedSubscribers} Pro Subs
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              
              {/* Gross Revenue */}
              <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Gross Monthly Revenue</p>
                <p className="text-2xl font-black text-foreground font-mono">
                  {monthlyRevenueUzs.toLocaleString()} <span className="text-xs font-semibold text-muted-foreground">so&apos;m</span>
                </p>
                <p className="text-[10px] text-muted-foreground font-mono">
                  ≈ ${monthlyRevenueUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })} USD
                </p>
              </div>

              {/* Total Costs */}
              <div className="p-4 rounded-xl border border-border bg-muted/10 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Pay-As-You-Go Costs</p>
                <p className="text-2xl font-black text-foreground font-mono">
                  {totalMonthlyCostUzs.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-xs font-semibold text-muted-foreground">so&apos;m</span>
                </p>
                <p className="text-[10px] text-muted-foreground font-mono">
                  ≈ ${totalMonthlyCostUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </p>
              </div>

              {/* Net Profit */}
              <div className="p-4 rounded-xl border border-border/80 bg-brand-primary/5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-brand-primary">Gross Monthly Profit</p>
                <p className="text-2xl font-black text-brand-primary font-mono">
                  {netProfitUzs.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="text-xs font-semibold text-brand-primary/80">so&apos;m</span>
                </p>
                <p className="text-[10px] text-brand-primary/80 font-mono">
                  ≈ ${netProfitUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </p>
              </div>

              {/* Gross Margin */}
              <div className="p-4 rounded-xl border border-border/80 bg-brand-primary/5 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-brand-primary">Profit Margin</p>
                <p className="text-2xl font-black text-brand-primary font-mono">
                  {profitMargin.toFixed(1)}%
                </p>
                <p className="text-[10px] text-muted-foreground">
                  High efficiency due to cheap AI API costs
                </p>
              </div>

            </div>
          </div>

          {/* Limits Progress Grid */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-border/50 pb-4">
              <Database size={20} className="text-violet-500" weight="duotone" />
              <h2 className="text-base font-bold text-foreground">Infrastructure Load Limits</h2>
            </div>

            {/* Reads limit progress */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-foreground">Firestore Daily Reads</span>
                <span className="font-mono text-muted-foreground">
                  <strong className="text-foreground">{projectedReads.toLocaleString()}</strong> / {FIRESTORE_READS_LIMIT.toLocaleString()} ({readsLimitPct.toFixed(0)}%)
                </span>
              </div>
              <div className="w-full bg-secondary h-2.5 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-300 rounded-full ${readsLimitPct > 100 ? "bg-red-500" : readsLimitPct > 80 ? "bg-amber-500" : "bg-violet-500"}`}
                  style={{ width: `${Math.min(100, readsLimitPct)}%` }}
                />
              </div>
            </div>

            {/* Writes limit progress */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-foreground">Firestore Daily Writes</span>
                <span className="font-mono text-muted-foreground">
                  <strong className="text-foreground">{projectedWrites.toLocaleString()}</strong> / {FIRESTORE_WRITES_LIMIT.toLocaleString()} ({writesLimitPct.toFixed(0)}%)
                </span>
              </div>
              <div className="w-full bg-secondary h-2.5 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-300 rounded-full ${writesLimitPct > 100 ? "bg-red-500" : writesLimitPct > 80 ? "bg-amber-500" : "bg-violet-500"}`}
                  style={{ width: `${Math.min(100, writesLimitPct)}%` }}
                />
              </div>
            </div>

            {/* Gemini API limit progress */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-foreground">Gemini AI Studio Requests</span>
                <span className="font-mono text-muted-foreground">
                  <strong className="text-foreground">{projectedGeminiCalls.toLocaleString()}</strong> / {GEMINI_REQUESTS_LIMIT.toLocaleString()} ({geminiLimitPct.toFixed(0)}%)
                </span>
              </div>
              <div className="w-full bg-secondary h-2.5 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-300 rounded-full ${geminiLimitPct > 100 ? "bg-red-500" : geminiLimitPct > 80 ? "bg-amber-500" : "bg-blue"}`}
                  style={{ width: `${Math.min(100, geminiLimitPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Detailed Costs Breakdown */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-border/50 pb-4">
              <Coins size={20} className="text-brand-primary" weight="duotone" />
              <h2 className="text-base font-bold text-foreground">Detailed Infrastructure Costs (Monthly)</h2>
            </div>

            <div className="divide-y divide-border/50 text-xs">
              <div className="flex justify-between py-2">
                <span className="font-semibold text-foreground flex items-center gap-1">
                  <Cpu size={14} className="text-blue" />
                  Gemini API (2.0 Flash)
                </span>
                <span className="font-mono text-foreground">${geminiMonthlyCostUsd.toFixed(2)} / mo</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="font-semibold text-foreground flex items-center gap-1">
                  <Database size={14} className="text-violet-500" />
                  Firestore Operations (Exceeding limit)
                </span>
                <span className="font-mono text-foreground">${firestoreMonthlyCostUsd.toFixed(2)} / mo</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="font-semibold text-foreground flex items-center gap-1">
                  <HardDrive size={14} className="text-amber-500" />
                  Cloudflare R2 Storage &amp; Bandwidth
                </span>
                <span className="font-mono text-foreground">${cloudflareR2CostUsd.toFixed(2)} / mo</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="font-semibold text-foreground flex items-center gap-1">
                  <HardDrive size={14} className="text-muted-foreground" />
                  Vercel Pro hosting baseline
                </span>
                <span className="font-mono text-foreground">${vercelHostingCostUsd.toFixed(2)} / mo</span>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground leading-relaxed pt-2 space-y-1">
              <p>
                * Cloudflare R2 includes 10 GB free storage and 10 million class B read requests/mo, making it virtually free; we list a $2.00 projection overhead for margin.
              </p>
              <p>
                * Currency calculations assume an average conversion rate of <strong>$1 USD = {UZS_USD_RATE} UZS</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
