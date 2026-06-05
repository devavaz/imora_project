import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { cookies } from "next/headers";

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const uid = user.uid;
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    // ── Fetch all data in parallel ──
    const [progressSnap, sessionsSnap, coursesSnap] = await Promise.all([
      adminDb.collection("question_progress").where("user_id", "==", uid).orderBy("attempted_at", "desc").limit(2000).get(),
      adminDb.collection("practice_sessions").where("user_id", "==", uid).orderBy("completed_at", "desc").limit(500).get(),
      adminDb.collection("users").doc(uid).collection("courses").get(),
    ]);

    const allProgress = progressSnap.docs.map((d) => d.data());
    const allSessions = sessionsSnap.docs.map((d) => d.data());

    // ── 1. Skill Radar (per-topic accuracy) ──
    const topicStats: Record<string, { total: number; correct: number }> = {};
    for (const p of allProgress) {
      // Map topic strings to radar categories
      const category = mapTopicToCategory(p.topic);
      if (!topicStats[category]) topicStats[category] = { total: 0, correct: 0 };
      topicStats[category].total++;
      if (p.correct) topicStats[category].correct++;
    }

    const radarCategories = ["Algebra", "Geometry", "Reading", "Writing", "Strategy"];
    const skillRadar = radarCategories.map((name) => {
      const stats = topicStats[name];
      return {
        name,
        score: stats && stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
        max: 100,
      };
    });

    // ── 2. Band History (monthly accuracy trend as estimated IELTS band) ──
    const monthlyData: Record<string, { total: number; correct: number }> = {};
    for (const p of allProgress) {
      if (!p.attempted_at) continue;
      const month = new Date(p.attempted_at).toISOString().slice(0, 7); // "YYYY-MM"
      if (!monthlyData[month]) monthlyData[month] = { total: 0, correct: 0 };
      monthlyData[month].total++;
      if (p.correct) monthlyData[month].correct++;
    }

    // Sort by month and convert accuracy to an estimated IELTS band (0–9)
    const sortedMonths = Object.entries(monthlyData)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12); // last 12 months

    const scoreHistory = sortedMonths.map(([month, data]) => {
      const band = accuracyToBand(data.total > 0 ? data.correct / data.total : 0);
      const date = new Date(month + "-01");
      return {
        month: date.toLocaleString("en-US", { month: "short" }),
        score: band,
      };
    });

    // ── 3. Weekly Hours (study time per day this week) ──
    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const weekStart = new Date(now);
    const dayOfWeek = (now.getDay() + 6) % 7; // Mon=0
    weekStart.setDate(now.getDate() - dayOfWeek);
    weekStart.setHours(0, 0, 0, 0);

    const weeklyHoursMap: Record<string, number> = {};
    dayNames.forEach((d) => (weeklyHoursMap[d] = 0));

    for (const s of allSessions) {
      if (!s.completed_at) continue;
      const sessionDate = new Date(s.completed_at);
      if (sessionDate < weekStart) continue;

      const sessionDayIdx = (sessionDate.getDay() + 6) % 7;
      const dayName = dayNames[sessionDayIdx];
      const hours = (s.time_spent_seconds || 0) / 3600;
      weeklyHoursMap[dayName] = Math.round(((weeklyHoursMap[dayName] || 0) + hours) * 10) / 10;
    }

    const weeklyHours = dayNames.map((day) => ({ day, hours: weeklyHoursMap[day] || 0 }));

    // ── 4. Weekly XP earned ──
    let weeklyXpEarned = 0;
    for (const s of allSessions) {
      if (!s.completed_at) continue;
      if (new Date(s.completed_at) >= weekStart) {
        weeklyXpEarned += s.xp_earned || 0;
      }
    }

    // ── 5. Daily minutes today ──
    let dailyMinToday = 0;
    for (const s of allSessions) {
      if (!s.completed_at) continue;
      if (s.completed_at.startsWith(todayStr)) {
        dailyMinToday += Math.round((s.time_spent_seconds || 0) / 60);
      }
    }

    // ── 6. Heatmap (last 20 weeks of activity) ──
    const heatmapWeeks = 20;
    const heatmapStart = new Date(now);
    heatmapStart.setDate(now.getDate() - heatmapWeeks * 7);
    heatmapStart.setHours(0, 0, 0, 0);

    // Count questions per day
    const dailyCounts: Record<string, number> = {};
    for (const p of allProgress) {
      if (!p.attempted_at) continue;
      const date = p.attempted_at.split("T")[0];
      dailyCounts[date] = (dailyCounts[date] || 0) + 1;
    }
    for (const s of allSessions) {
      if (!s.completed_at) continue;
      const date = s.completed_at.split("T")[0];
      dailyCounts[date] = (dailyCounts[date] || 0) + (s.total_questions || 1);
    }

    // Build heatmap grid (20 weeks × 7 days)
    const heatmapData: number[][] = [];
    for (let w = 0; w < heatmapWeeks; w++) {
      const week: number[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(heatmapStart);
        date.setDate(heatmapStart.getDate() + w * 7 + d);
        const dateStr = date.toISOString().split("T")[0];
        const count = dailyCounts[dateStr] || 0;
        // Map count to level: 0=none, 1=light, 2=medium, 3=heavy
        let level = 0;
        if (count >= 20) level = 3;
        else if (count >= 10) level = 2;
        else if (count >= 1) level = 1;
        week.push(level);
      }
      heatmapData.push(week);
    }

    // ── 7. Practice stats (overall) ──
    const totalQuestions = allProgress.length;
    const correctAnswers = allProgress.filter((p) => p.correct).length;
    const accuracy = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;
    const totalTimeSeconds = allSessions.reduce((sum, s) => sum + (s.time_spent_seconds || 0), 0);
    const avgTimePerQuestion = totalQuestions > 0 ? Math.round(totalTimeSeconds / totalQuestions) : 0;
    const totalHours = Math.round(totalTimeSeconds / 3600);

    // ── 8. Current estimated IELTS band ──
    // Use the last 50 questions for a recent accuracy estimate
    const recentProgress = [...allProgress]
      .sort((a, b) => (b.attempted_at || "").localeCompare(a.attempted_at || ""))
      .slice(0, 50);
    const recentCorrect = recentProgress.filter((p) => p.correct).length;
    const recentAccuracy = recentProgress.length > 0 ? recentCorrect / recentProgress.length : 0;
    const currentScore = recentProgress.length > 0 ? accuracyToBand(recentAccuracy) : 0;

    // ── 9. This week's sessions count ──
    let weekSessions = 0;
    let weekQuestions = 0;
    let weekCorrect = 0;
    for (const s of allSessions) {
      if (!s.completed_at) continue;
      if (new Date(s.completed_at) >= weekStart) {
        weekSessions++;
        weekQuestions += s.total_questions || 0;
        weekCorrect += s.correct_count || 0;
      }
    }

    // ── 10. Course progress ──
    const courseProgress = coursesSnap.docs.map((d) => {
      const data = d.data();
      return {
        courseSlug: data.courseSlug,
        completedLessons: data.completedLessons?.length || 0,
        lastLessonSlug: data.lastLessonSlug,
      };
    });

    return NextResponse.json({
      skillRadar,
      scoreHistory,
      weeklyHours,
      weeklyXpEarned,
      dailyMinToday,
      heatmapData,
      currentScore,
      practiceStats: {
        totalQuestions,
        correctAnswers,
        accuracy,
        avgTimePerQuestion,
        totalHours,
      },
      weekStats: {
        sessions: weekSessions,
        questions: weekQuestions,
        correct: weekCorrect,
        accuracy: weekQuestions > 0 ? Math.round((weekCorrect / weekQuestions) * 100) : 0,
      },
      courseProgress,
    });
  } catch (error) {
    console.error("Profile stats error:", error);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

/**
 * Map a practice accuracy ratio (0–1) to an estimated IELTS band (0–9, in 0.5
 * steps). Treats accuracy like a raw-correct proportion over 40 questions and
 * reuses a reasonable monotonic conversion table — directional, not official.
 */
function accuracyToBand(accuracy: number): number {
  const scaled = Math.round(Math.max(0, Math.min(1, accuracy)) * 40);
  const table: [number, number][] = [
    [39, 9.0],
    [37, 8.5],
    [35, 8.0],
    [32, 7.5],
    [30, 7.0],
    [26, 6.5],
    [23, 6.0],
    [18, 5.5],
    [16, 5.0],
    [13, 4.5],
    [10, 4.0],
    [8, 3.5],
    [6, 3.0],
    [4, 2.5],
    [3, 2.0],
    [2, 1.5],
    [1, 1.0],
  ];
  for (const [min, band] of table) {
    if (scaled >= min) return band;
  }
  return 0;
}

/** Map practice topic strings to radar categories */
function mapTopicToCategory(topic: string | undefined | null): string {
  if (!topic) return "Strategy";
  const t = topic.toLowerCase();
  if (t.includes("math") || t.includes("algebra") || t.includes("linear") || t.includes("equation")) return "Algebra";
  if (t.includes("geometry") || t.includes("triangle") || t.includes("circle") || t.includes("volume") || t.includes("angle")) return "Geometry";
  if (t.includes("reading") || t.includes("english reading") || t.includes("passage") || t.includes("inference")) return "Reading";
  if (t.includes("writing") || t.includes("grammar") || t.includes("punctuation") || t.includes("sentence")) return "Writing";
  return "Strategy";
}
