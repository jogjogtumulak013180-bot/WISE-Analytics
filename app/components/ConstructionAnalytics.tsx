"use client";

import AnalyticsPanel from "./AnalyticsPanel";
import ScheduleAndProgress from "./ScheduleAndProgress";

/**
 * Client wrapper so the construction capability page (a Server Component) can
 * render AnalyticsPanel without passing a function prop across the RSC
 * boundary. The S-curve tracker is the only item that needs the schedule
 * form above the KPIs.
 */
export default function ConstructionAnalytics({
  group,
  item,
}: {
  group: string;
  item: string;
}) {
  return (
    <AnalyticsPanel
      pillar="construction"
      group={group}
      item={item}
      matchSubPillar={false}
      renderExtra={
        item === "schedule-gantt-scurve"
          ? ({ projectId, refresh }) => (
              <ScheduleAndProgress projectId={projectId} refresh={refresh} />
            )
          : undefined
      }
    />
  );
}
