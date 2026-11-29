-- GABAY analytics - hand-written SQL checks (Stage 13)
-- ====================================================
-- One query per metric, written independently of the application code, so the
-- Analytics page can be checked against the database. Coordinator / School Head
-- scope (all learners). PostgreSQL syntax.
--
-- Parameters: :school_year ('2025-2026'), :grade (NULL or e.g. '3'), :section (NULL or name),
--             :today, :today_plus_30, :date_from, :date_to (dates)
--
-- Run them all and compare with the app:
--     cd Backend
--     python -m app.scripts.analytics_check --school-year 2025-2026
--
-- For a TEACHER's scope, add to every "base" CTE:
--     AND EXISTS (SELECT 1 FROM learner_assignments a
--                 WHERE a.learner_id = learners.id AND a.user_id = :teacher_id
--                   AND a.school_year = learners.school_year)
--
-- Goal STATUS counts (met / on track / below aim ...) are computed by the Stage 11
-- rules (aim line, median of the last 3 points) and are not stored, so they have no
-- SQL check here; the automated tests check them against progress_analysis instead.
-- Each query below starts with a "-- name:" line used by the check script.

-- name: active_learners
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM base;

-- name: learners_by_grade
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT l.grade_level, count(*) FROM learners l JOIN base b ON b.id = l.id
GROUP BY l.grade_level ORDER BY l.grade_level;

-- name: iep_finalized
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM base b
WHERE EXISTS (SELECT 1 FROM ieps i WHERE i.learner_id = b.id AND i.school_year = :school_year AND i.status = 'finalized');

-- name: iep_draft_only
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM base b
WHERE EXISTS (SELECT 1 FROM ieps i WHERE i.learner_id = b.id AND i.school_year = :school_year AND i.status = 'draft')
  AND NOT EXISTS (SELECT 1 FROM ieps i WHERE i.learner_id = b.id AND i.school_year = :school_year AND i.status = 'finalized');

-- name: iep_none
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM base b
WHERE NOT EXISTS (SELECT 1 FROM ieps i WHERE i.learner_id = b.id AND i.school_year = :school_year
                  AND i.status IN ('draft', 'finalized'));

-- name: reviews_due_30d
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM ieps i JOIN base b ON b.id = i.learner_id
WHERE i.school_year = :school_year AND i.status = 'finalized'
  AND i.annual_review_date BETWEEN :today AND :today_plus_30;

-- name: goals_total
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM iep_goals g
JOIN ieps i ON i.id = g.iep_id AND i.school_year = :school_year AND i.status = 'finalized'
JOIN base b ON b.id = i.learner_id;

-- name: goals_by_domain
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT coalesce(g.domain, 'other') AS domain, count(*) FROM iep_goals g
JOIN ieps i ON i.id = g.iep_id AND i.school_year = :school_year AND i.status = 'finalized'
JOIN base b ON b.id = i.learner_id
GROUP BY coalesce(g.domain, 'other') ORDER BY 1;

-- name: ilaw_per_month
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT to_char(e.activity_date, 'YYYY-MM') AS month, count(*) FROM ilaw_entries e
JOIN base b ON b.id = e.learner_id
WHERE e.activity_date BETWEEN :date_from AND :date_to
GROUP BY to_char(e.activity_date, 'YYYY-MM') ORDER BY 1;

-- name: progress_per_month
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT to_char(p.recorded_on, 'YYYY-MM') AS month, count(*) FROM progress_records p
JOIN base b ON b.id = p.learner_id
WHERE p.recorded_on BETWEEN :date_from AND :date_to
GROUP BY to_char(p.recorded_on, 'YYYY-MM') ORDER BY 1;

-- name: ilaw_linked
WITH base AS (
  SELECT id FROM learners
  WHERE status = 'active' AND school_year = :school_year
    AND (CAST(:grade AS TEXT) IS NULL OR grade_level = CAST(:grade AS TEXT))
    AND (CAST(:section AS TEXT) IS NULL OR lower(section) = lower(CAST(:section AS TEXT)))
)
SELECT count(*) FROM ilaw_entries e JOIN base b ON b.id = e.learner_id
WHERE e.activity_date BETWEEN :date_from AND :date_to
  AND EXISTS (SELECT 1 FROM ilaw_alignments a WHERE a.entry_id = e.id AND a.status = 'confirmed');
