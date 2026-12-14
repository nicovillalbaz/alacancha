ALTER TABLE match_records ADD COLUMN live_started_at timestamptz;
ALTER TABLE match_records ADD CONSTRAINT match_record_live_open CHECK (
  live_started_at IS NULL OR (approval_id IS NULL AND status IN ('capturing','submitted'))
);
CREATE INDEX match_records_live_by_organization ON match_records(organization_id,match_id) WHERE live_started_at IS NOT NULL;

ALTER TABLE match_record_outbox DROP CONSTRAINT match_record_outbox_kind_check;
ALTER TABLE match_record_outbox ADD CONSTRAINT match_record_outbox_kind_check CHECK (
  kind IN ('match.provisional','match.submitted','match.official','match.corrected','match.live')
);
CREATE UNIQUE INDEX match_outbox_live_revision ON match_record_outbox(organization_id,match_id,revision) WHERE kind='match.live';

ALTER TABLE match_record_events ADD COLUMN replaces_event_id uuid REFERENCES match_record_events(id);
