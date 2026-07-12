"use client";

import { useMemo } from "react";
import { useCurriculum } from "@/data/courses/use-curriculum";
import { usePro } from "@/hooks/usePro";
import {
  canAccess,
  isFreeCourse,
  selectFreeCourseKeys,
} from "@/lib/pro/access";

/**
 * Free course set for the live curriculum + whether a given course is open.
 */
export function useFreeCourses() {
  const { data: sections = [], isLoading } = useCurriculum();
  const { isPro, loading: proLoading } = usePro();

  const freeKeys = useMemo(
    () => selectFreeCourseKeys(sections),
    [sections],
  );

  const canOpenCourse = (skill: string, courseSlug: string) =>
    canAccess(isPro, isFreeCourse(freeKeys, skill, courseSlug));

  return {
    freeKeys,
    isPro,
    loading: isLoading || proLoading,
    canOpenCourse,
    isFree: (skill: string, courseSlug: string) =>
      isFreeCourse(freeKeys, skill, courseSlug),
  };
}
