# GABAY analytics - metric definitions

Generated from `Backend/app/services/analytics_definitions.py` by `python -m app.scripts.write_metrics_doc`. Do not edit by hand.

**Status: proposed by the developer; to be confirmed with the SNED Coordinator.**

## Base population

Learners the signed-in user may see (Coordinator and School Head: all learners; Teacher: learners assigned to them for the learner's current school year) whose status is 'active' and whose school year is the selected one, narrowed by the grade and section filters.

Hand-written SQL for each metric: `docs/analytics_sql_checks.sql` (compare with `python -m app.scripts.analytics_check --school-year YYYY-YYYY`).

## Caseload & IEP coverage

| Metric | Key | Definition | Formula |
|---|---|---|---|
| Active learners | `active_learners` | Number of learners in the base population. | COUNT(learners in base population) |
| Learners by grade | `learners_by_grade` | Base population grouped by grade level. | COUNT(*) GROUP BY learners.grade_level |
| Finalized IEP | `iep_finalized` | Learners who have an IEP for the selected school year with status 'finalized'. | COUNT(DISTINCT learner) WHERE EXISTS finalized IEP for the year |
| Draft IEP only | `iep_draft_only` | Learners with a draft IEP for the year and no finalized one. | COUNT(learner) WHERE EXISTS draft IEP AND NOT EXISTS finalized IEP |
| No IEP | `iep_none` | Learners with no IEP of any status for the year. | active_learners - iep_finalized - iep_draft_only |
| IEP coverage | `iep_coverage_pct` | Share of active learners with a finalized IEP (empty when there are no learners). | iep_finalized / active_learners x 100, 1 decimal |
| Annual reviews due (30 days) | `reviews_due_30d` | Finalized IEPs of base learners whose annual review date is between today and today + 30 days. | COUNT(finalized IEPs) WHERE annual_review_date BETWEEN today AND today + 30 |

## Goal progress

| Metric | Key | Definition | Formula |
|---|---|---|---|
| Goals tracked | `goals_total` | Goals of the finalized IEPs (selected year) of base learners. | COUNT(iep_goals) JOIN finalized ieps |
| Goals by status | `goals_by_status` | The same goals grouped by their progress status as of today (Stage 11 rules: aim line from baseline to target, median of the last 3 points, 30-day 'no recent data' window). | progress_analysis.goal_status per goal, then counted |
| Goals by domain | `goals_by_domain_status` | The same goals grouped by domain and status. | COUNT(*) GROUP BY iep_goals.domain, status |
| On track or met | `on_track_or_met_pct` | Share of goals that are on track or met, among goals that have a baseline and at least one data point. | (met + on_track) / (met + on_track + below_aim + no_recent_data) x 100, 1 decimal |
| Goals below aim | `goals_below_aim` | Goals whose status is 'below aim line'. | goals_by_status['below_aim'] |

## Activity over time

| Metric | Key | Definition | Formula |
|---|---|---|---|
| ILAW activities per month | `ilaw_per_month` | ILAW entries of base learners per calendar month of the activity date, within the date range. | COUNT(ilaw_entries) GROUP BY month(activity_date) |
| Progress records per month | `progress_per_month` | Progress records (data points, tests, work samples, observations, grades) of base learners per calendar month of the recorded date, within the date range. | COUNT(progress_records) GROUP BY month(recorded_on) |
| ILAW entries linked to a goal | `ilaw_linked_pct` | Share of ILAW entries in the date range that have at least one CONFIRMED goal link. | COUNT(entries with confirmed alignment) / COUNT(entries) x 100 |
