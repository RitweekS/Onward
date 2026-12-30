import { z } from "zod";
import { localDate, shiftDate, type Data, type Goal } from "./model";
export const stages = [
  "Learn",
  "Recall",
  "Implement",
  "Apply",
  "Revise",
] as const;
export const revisionOffsets = [1, 3, 7, 14, 30] as const;
const topicSchema = z.object({
  id: z.string().max(100),
  title: z.string().min(1).max(180),
  track: z.string().min(1).max(80),
  completed: z.array(z.enum(stages)).max(5),
  learnedOn: z.union([z.iso.date(), z.literal("")]),
  revised: z
    .array(
      z
        .number()
        .int()
        .refine((n) => revisionOffsets.includes(n as 1)),
    )
    .max(5),
});
export const planSchema = z.object({
  version: z.literal(1),
  phases: z
    .array(
      z.object({
        title: z.string().min(1).max(100),
        topics: z.array(topicSchema).max(100),
      }),
    )
    .length(3),
  allocation: z
    .array(
      z.object({
        track: z.string().min(1).max(80),
        hours: z.number().min(0).max(168),
      }),
    )
    .min(1)
    .max(12),
  routine: z
    .array(
      z.object({ day: z.string().min(1).max(20), focus: z.string().max(500) }),
    )
    .length(7),
});
export type PlanContent = z.infer<typeof planSchema>;
export type PlanTopic = z.infer<typeof topicSchema>;
const tracks = ["Backend", "System Design", "DSA", "Frontend", "Career"];
const curriculum = [
  [
    "Fundamentals",
    [
      "HTTP|REST|Authentication|PostgreSQL|ACID|Transactions|Indexing|Query optimization",
      "Networking|Scalability|Load balancing|Caching|CDN|CAP theorem",
      "Arrays|Strings|Binary search|Linked lists|Stacks|Queues",
      "JavaScript internals|React|Next.js|Browser fundamentals",
      "Resume|LinkedIn|Project explanations|Initial job applications",
    ],
  ],
  [
    "Advanced Engineering",
    [
      "Redis|Kafka|Concurrency|Background jobs|Testing|Microservices",
      "Distributed systems|Replication|Sharding|Rate limiting|Messaging|Reliability",
      "Trees|Heaps|Graphs|Recursion|Backtracking",
      "Performance optimization|Rendering|Scalable architecture",
      "Mock interviews|Referrals|Job applications",
    ],
  ],
  [
    "Interview Readiness",
    [
      "Production scenarios|Architecture decisions|Engineering trade-offs",
      "End-to-end system design problems",
      "Dynamic programming|Mixed problems|Timed practice",
      "Senior-level interview questions",
      "Interviews|Feedback analysis|Applications|Salary negotiation",
    ],
  ],
] as const;
export function careerContent(): PlanContent {
  return {
    version: 1,
    phases: curriculum.map(([title, groups], phase) => ({
      title,
      topics: groups.flatMap((group, track) =>
        group.split("|").map((title, index) => ({
          id: `${phase}-${track}-${index}`,
          title,
          track: tracks[track],
          completed: [],
          learnedOn: "",
          revised: [],
        })),
      ),
    })),
    allocation: [6, 5, 5, 2, 2].map((hours, i) => ({
      track:
        tracks[i] === "Frontend"
          ? "Frontend revision"
          : tracks[i] === "Career"
            ? "Interview preparation and applications"
            : tracks[i],
      hours,
    })),
    routine: [
      "Backend and DSA",
      "System Design and DSA",
      "Backend and DSA",
      "System Design and DSA",
      "Backend and frontend revision",
      "Practical implementation and interview preparation",
      "Revision, weekly assessment, planning and rest",
    ].map((focus, i) => ({
      day: [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ][i],
      focus,
    })),
  };
}
export function makeCareerPlan(
  start = localDate(),
  id = "career-plan-90-v1",
): Goal {
  return {
    id,
    title: "90-Day Career Transformation Plan",
    why: "Prepare for Full-Stack SDE-2 opportunities and switch to a company offering better compensation and career growth.",
    kind: "plan",
    date: start,
    status: "Active",
    parent: "",
    note: JSON.stringify(careerContent()),
  };
}
export function readPlan(goal: Goal): PlanContent | null {
  try {
    const result = planSchema.safeParse(JSON.parse(goal.note));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
export function seedCareerPlan(data: Data): Data {
  if (data.settings.careerPlanSeeded) return data;
  const next = structuredClone(data);
  if (!next.goals.some((g) => g.id === "career-plan-90-v1"))
    next.goals.push(makeCareerPlan());
  next.settings.careerPlanSeeded = true;
  return next;
}
export function supports(
  goalId: string,
  targetId: string,
  goals: Goal[],
): boolean {
  const seen = new Set<string>();
  while (goalId && !seen.has(goalId)) {
    if (goalId === targetId) return true;
    seen.add(goalId);
    goalId = goals.find((g) => g.id === goalId)?.parent ?? "";
  }
  return false;
}
export function revisionDates(topic: PlanTopic) {
  return topic.learnedOn
    ? revisionOffsets.map((offset) => ({
        offset,
        date: shiftDate(topic.learnedOn, offset),
        done: topic.revised.includes(offset),
      }))
    : [];
}
export function planDay(start: string, today = localDate()) {
  // UTC date-only arithmetic avoids DST affecting the day count.
  return Math.floor((Date.parse(today) - Date.parse(start)) / 86400000) + 1;
}
