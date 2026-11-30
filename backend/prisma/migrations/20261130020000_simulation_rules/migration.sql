INSERT INTO "DetectionRule" ("id", "name", "metric", "operator", "threshold", "windowSecs", "severity", "updatedAt")
VALUES
  ('api-5xx', 'HTTP 5xx rate', 'error_rate_pct', '>', 5, 60, 'HIGH', CURRENT_TIMESTAMP),
  ('app-cpu', 'Application CPU', 'cpu_pct', '>', 85, 60, 'HIGH', CURRENT_TIMESTAMP),
  ('db-pool', 'Connection pool utilization', 'db_pool_pct', '>', 90, 60, 'CRITICAL', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
