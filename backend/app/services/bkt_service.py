import math
from typing import Dict


class BKTService:
    """
    Local Bayesian Knowledge Tracing (BKT) engine for continuous learner state estimation
    s_{l,t} = [p_{l,t}(c_1), ..., p_{l,t}(c_n)] (Paper Section IV-C).
    """

    DEFAULT_P_L0 = 0.15  # Prior probability of knowing the concept
    DEFAULT_P_T = 0.25   # Transition probability (learning rate per attempt)
    DEFAULT_P_G = 0.20   # Guess probability (correct despite not knowing)
    DEFAULT_P_S = 0.10   # Slip probability (incorrect despite knowing)

    @classmethod
    def update_mastery(
        cls,
        prior_mastery: float,
        observation_score: float,
        p_t: float = DEFAULT_P_T,
        p_g: float = DEFAULT_P_G,
        p_s: float = DEFAULT_P_S,
    ) -> float:
        """
        Updates P(L_t) given a continuous or binary observation score in [0.0, 1.0].
        Uses soft Bayes rule interpolation for continuous voice/academic scores.
        """
        p_l = max(0.01, min(0.99, prior_mastery if prior_mastery > 0 else cls.DEFAULT_P_L0))
        obs = max(0.0, min(1.0, observation_score))

        # Posterior if observed correct (obs = 1)
        num_correct = p_l * (1.0 - p_s)
        den_correct = num_correct + (1.0 - p_l) * p_g
        p_l_given_correct = num_correct / max(den_correct, 1e-9)

        # Posterior if observed incorrect (obs = 0)
        num_incorrect = p_l * p_s
        den_incorrect = num_incorrect + (1.0 - p_l) * (1.0 - p_g)
        p_l_given_incorrect = num_incorrect / max(den_incorrect, 1e-9)

        # Soft interpolation for continuous academic scores (e.g., voice responses)
        p_l_given_obs = obs * p_l_given_correct + (1.0 - obs) * p_l_given_incorrect

        # Apply learning transition P(T)
        p_l_next = p_l_given_obs + (1.0 - p_l_given_obs) * p_t
        return round(max(0.01, min(0.99, p_l_next)), 4)

    @classmethod
    def binary_entropy(cls, p: float) -> float:
        """Computes binary Shannon entropy H(p) in bits."""
        p = max(1e-6, min(1.0 - 1e-6, p))
        return -(p * math.log2(p) + (1.0 - p) * math.log2(1.0 - p))

    @classmethod
    def expected_information_gain(cls, p_mastery: float, difficulty: str = "medium") -> float:
        """
        Estimates I(q; s_t): expected reduction in mastery entropy from asking question q.
        """
        diff_params: Dict[str, tuple[float, float]] = {
            "easy": (0.30, 0.08),    # higher guess, lower slip
            "medium": (0.20, 0.10),
            "hard": (0.12, 0.15),    # lower guess, higher slip
        }
        p_g, p_s = diff_params.get(difficulty, (cls.DEFAULT_P_G, cls.DEFAULT_P_S))
        p_l = max(0.01, min(0.99, p_mastery))

        p_correct = p_l * (1.0 - p_s) + (1.0 - p_l) * p_g
        p_incorrect = 1.0 - p_correct

        p_l_corr = (p_l * (1.0 - p_s)) / max(p_correct, 1e-9)
        p_l_inc = (p_l * p_s) / max(p_incorrect, 1e-9)

        h_before = cls.binary_entropy(p_l)
        h_after = p_correct * cls.binary_entropy(p_l_corr) + p_incorrect * cls.binary_entropy(p_l_inc)
        return round(max(0.0, h_before - h_after), 4)
