INSERT INTO "DetectionRule" ("id", "name", "metric", "operator", "threshold", "windowSecs", "severity", "updatedAt")
VALUES ('redis-memory-utilization', 'Redis memory utilization', 'redis_memory_pct', '>', 85, 60, 'MEDIUM', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
