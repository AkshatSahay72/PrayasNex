import os

# Isolate automated pytest runs from the live Neon PostgreSQL database
TEST_DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "test_adaptive.db")
if os.path.exists(TEST_DB_PATH):
    try:
        os.remove(TEST_DB_PATH)
    except OSError:
        pass

os.environ["DATABASE_URL"] = "sqlite:///./test_adaptive.db"
