-- Optional PostGIS & Trigram enhancement for PostgreSQL servers with extensions enabled.
-- Civic Voice runs cleanly without these extensions using indexed lat/lng bounding boxes + Haversine SQL.
-- Run manually if using PostGIS Docker image: psql $DATABASE_URL -f prisma/sql/postgis_optional.sql

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE "Complaint" ADD COLUMN IF NOT EXISTS geom geography(Point, 4326);

UPDATE "Complaint"
SET geom = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
WHERE geom IS NULL;

CREATE INDEX IF NOT EXISTS complaint_geom_gix ON "Complaint" USING GIST (geom);
CREATE INDEX IF NOT EXISTS complaint_title_trgm_idx ON "Complaint" USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS complaint_desc_trgm_idx ON "Complaint" USING GIN (description gin_trgm_ops);
