import type { freelancers, projects } from "@tfn/db";

type Freelancer = typeof freelancers.$inferSelect;
type Project = typeof projects.$inferSelect;

export function computeFitScore(project: Project, freelancer: Freelancer) {
  const requiredSkills = new Set(project.requiredSkills.map((skill) => skill.toLowerCase()));
  const freelancerSkills = new Set(freelancer.skills.map((skill) => skill.toLowerCase()));
  const overlap = [...requiredSkills].filter((skill) => freelancerSkills.has(skill));
  const skillScore = requiredSkills.size ? overlap.length / requiredSkills.size : 0;

  const rateScore =
    project.budgetMaxCents && freelancer.hourlyRateCents
      ? Math.min(1, project.budgetMaxCents / Math.max(freelancer.hourlyRateCents * 40, 1))
      : 0.5;
  const ratingScore = Math.min(1, freelancer.ratingAvg / 5);
  const availabilityScore = freelancer.availability === "available" ? 1 : freelancer.availability === "limited" ? 0.6 : 0.2;

  const score = skillScore * 0.55 + rateScore * 0.15 + ratingScore * 0.15 + availabilityScore * 0.15;

  return {
    score: Number(score.toFixed(4)),
    signals: {
      skillOverlap: overlap,
      skillScore,
      rateScore,
      ratingScore,
      availabilityScore,
    },
  };
}
