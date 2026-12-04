from dataclasses import dataclass, field
from typing import Any, Protocol


@dataclass(frozen=True)
class PolicyDecision:
    """Deterministic outcome produced by a policy engine evaluation."""

    allowed: bool
    code: str
    reason: str
    requires_manager_approval: bool = False
    auto_approved: bool = False
    metadata: dict[str, Any] = field(default_factory=dict)


class PolicyEngine(Protocol):
    """Contract for deterministic domain policy evaluators.

    All policy checks must execute deterministically in backend code and never
    rely on unvalidated user text or LLM instructions to bypass rules.
    """

    def evaluate(self, payload: Any) -> PolicyDecision: ...
