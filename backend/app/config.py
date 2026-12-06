import os
from typing import List
from pydantic_settings import BaseSettings
from dotenv import load_dotenv

load_dotenv()


class Settings(BaseSettings):
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "info")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./adaptive_learning.db")
    HOST: str = os.getenv("HOST", "127.0.0.1")
    PORT: int = int(os.getenv("PORT", "8000"))
    CORS_ORIGINS: str = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173",
    )

    # Groq AI Configuration
    AI_PROVIDER: str = os.getenv("AI_PROVIDER", "groq")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

    # Adaptive Logic & Knowledge Graph Thresholds
    WEAK_THRESHOLD: float = float(os.getenv("WEAK_THRESHOLD", "0.50"))
    DEVELOPING_THRESHOLD: float = float(os.getenv("DEVELOPING_THRESHOLD", "0.65"))
    STRONG_THRESHOLD: float = float(os.getenv("STRONG_THRESHOLD", "0.80"))

    # Subject Generation Quotas & Limits
    SUBJECT_GEN_DAILY_QUOTA: int = int(os.getenv("SUBJECT_GEN_DAILY_QUOTA", "5"))
    SUBJECT_GEN_RATE_LIMIT_SECONDS: int = int(os.getenv("SUBJECT_GEN_RATE_LIMIT_SECONDS", "15"))
    SUBJECT_GEN_MAX_TOPICS: int = int(os.getenv("SUBJECT_GEN_MAX_TOPICS", "5"))
    SUBJECT_GEN_MAX_CONCEPTS_PER_TOPIC: int = int(os.getenv("SUBJECT_GEN_MAX_CONCEPTS_PER_TOPIC", "4"))
    SUBJECT_GEN_MIN_QUESTIONS_PER_CONCEPT: int = int(os.getenv("SUBJECT_GEN_MIN_QUESTIONS_PER_CONCEPT", "5"))

    # Voice Upload Limits
    MAX_AUDIO_UPLOAD_BYTES: int = int(os.getenv("MAX_AUDIO_UPLOAD_BYTES", str(15 * 1024 * 1024)))

    # Local Auth Secret
    SECRET_KEY: str = os.getenv("SECRET_KEY", "prayasnex-local-dev-secret-change-in-prod")

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
