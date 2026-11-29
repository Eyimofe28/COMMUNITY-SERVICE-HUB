-- 007: Opportunity type (replaces guessing icons from the title)
--
-- Faculty now choose a type from a fixed list on the Create / Edit form; each
-- type has one icon used on every page. The list lives in
-- utils/opportunityTypes.js (backend) and src/utils/opportunityTypes.js
-- (frontend). The column is plain text checked by the API rather than a
-- database CHECK, so adding a type later needs no migration.
--
-- Existing opportunities get a type guessed from their titles with the same
-- keywords the form uses to suggest one (\m = start of a word); anything that
-- matches nothing stays 'other'. Faculty can correct a type when they edit.

ALTER TABLE opportunity
    ADD COLUMN "Type" varchar(20) NOT NULL DEFAULT 'other';

UPDATE opportunity SET "Type" = CASE
    WHEN "Title" ~* '\m(health|blood|wellness|fitness|medical|hospital|nursing|mental|clinic)' THEN 'health'
    WHEN "Title" ~* '\m(food|meal|pantry|donat|canned|clothing|coat|toy drive|soup)' THEN 'food'
    WHEN "Title" ~* '\m(tutor|mentor|reading|homework|literacy|stem|teach|study|math|science)' THEN 'tutoring'
    WHEN "Title" ~* '\m(clean|litter|recycl|garden|tree|park|beautif|environment|trash)' THEN 'environment'
    WHEN "Title" ~* '\m(campus|facilit|maintenance|move-in|dorm|residence)' THEN 'campus'
    WHEN "Title" ~* '\m(event|festival|fair|office|administrat|homecoming|usher|registration|conference)' THEN 'events'
    WHEN "Title" ~* '\m(community|volunteer|outreach|neighborhood|church|senior|elderly|youth|habitat|shelter)' THEN 'outreach'
    ELSE 'other'
END;

CREATE INDEX opportunity_type_idx ON opportunity ("Type");
