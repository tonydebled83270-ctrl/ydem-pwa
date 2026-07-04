-- ============================================================
-- YDEM — Absences (Lot D)
-- Traçabilité légale des absences journalières
-- ============================================================

CREATE TABLE IF NOT EXISTS public.absences (
  id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid         NOT NULL REFERENCES public.users(id),
  worksite_id   uuid         NOT NULL REFERENCES public.worksites(id),
  date          date         NOT NULL,
  type          text         NOT NULL CHECK (type IN ('maladie', 'conge', 'formation', 'autre')),
  note          text,
  recorded_by   uuid         REFERENCES public.users(id),
  created_at    timestamptz  NOT NULL DEFAULT now(),
  UNIQUE (user_id, worksite_id, date)
);

ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "absences_select" ON public.absences FOR SELECT USING (true);
CREATE POLICY "absences_insert" ON public.absences FOR INSERT WITH CHECK (true);
CREATE POLICY "absences_delete" ON public.absences FOR DELETE USING (true);
