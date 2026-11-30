-- 011: Admin-set semester months for the statistics dashboard
--
-- "springEnd,summerEnd" (months 1-12): Spring = January..springEnd,
-- Summer = springEnd+1..summerEnd, Fall = summerEnd+1..December.
-- Default "5,7" = Spring Jan-May, Summer Jun-Jul, Fall Aug-Dec (as before).
-- Only changes how the dashboard groups opportunities into semesters.

INSERT INTO app_settings ("Key", "Value") VALUES ('semester_bounds', '5,7')
ON CONFLICT ("Key") DO NOTHING;
