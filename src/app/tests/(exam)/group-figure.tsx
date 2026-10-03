"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * A question group's own picture, drawn under its instructions the way the
 * paper prints it. `CdQuestions` provides it for reading groups whose renderer
 * has no place for `group.imageUrl` (everything but map / diagram labelling);
 * both group headings — `CdHeading` and the shared renderer's — read it. Outside
 * a provider (drills, listening) it is null and renders nothing.
 */
export const GroupFigureContext = createContext<ReactNode>(null);

export function GroupFigure({ className }: { className?: string }) {
  const figure = useContext(GroupFigureContext);
  return figure ? <div className={className}>{figure}</div> : null;
}
