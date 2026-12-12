ALTER TABLE fixture_position_games
  DROP CONSTRAINT fixture_position_games_check1,
  ADD CONSTRAINT fixture_position_games_stage_schedule_check CHECK (
    (planned_date IS NULL OR jornada_no IS NOT NULL)
    AND (stage <> 'groups' OR (jornada_no IS NULL) = (planned_date IS NULL))
  );
