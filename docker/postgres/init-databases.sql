-- Created on first container boot only (empty data volume).
SELECT 'CREATE DATABASE crypto_tracker_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'crypto_tracker_test')\gexec
