import os

# Isolate automated pytest runs from the live Neon PostgreSQL database
os.environ["DATABASE_URL"] = "sqlite:///./test_adaptive.db"
