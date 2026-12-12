import sqlite3
import os
import sys

appdata = os.environ.get("APPDATA")
if not appdata:
    print("APPDATA env var not found")
    sys.exit(1)

db_path = os.path.join(appdata, "SDES_V3", "sdes_v3.db")
print(f"Reading DB from: {db_path}")

if not os.path.exists(db_path):
    print("Database file does not exist")
    sys.exit(1)

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

try:
    cursor.execute("SELECT key, value FROM system_settings ORDER BY key ASC")
    rows = cursor.fetchall()
    print("--- SYSTEM SETTINGS ---")
    for row in rows:
        key_lower = (row[0] or "").lower()
        val = "***REDACTED***" if any(s in key_lower for s in ("key", "token", "secret", "password")) else row[1]
        print(f"{row[0]}: {val}")
except Exception as e:
    print("Error querying database:", e)
finally:
    conn.close()
