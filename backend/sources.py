from typing import List, Tuple
from urllib.parse import urlparse


CURATED_SOURCES: dict[str, List[str]] = {
    "Hackathon": [
        "https://unstop.com/hackathons",
        "https://mlh.io/seasons/2026/events",
        "https://devpost.com/hackathons",
    ],
    "Internship": [
        "https://unstop.com/internships",
        "https://www.ycombinator.com/internships",
    ],
    "Grant": [
        "https://www.ycombinator.com/rfs",
        "https://unstop.com/competitions",
        "https://merge.club/grants",
    ],
    "Scholarship": [
        "https://unstop.com/scholarships",
        "https://bold.org/scholarships/computer-science/",
    ],
    "Startup Program": [
        "https://www.ycombinator.com/rfs",
        "https://www.ycombinator.com/apply",
    ],
}

DEFAULT_CATEGORIES = ["Hackathon", "Internship", "Grant", "Startup Program"]


def _normalize_url(raw_url: str) -> str:
    cleaned = raw_url.strip()
    if not cleaned:
        return ""
    if not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    if not parsed.netloc:
        return ""
    return cleaned


def select_target_sources(
    categories: List[str],
    custom_urls: List[str],
    max_curated: int = 3,
) -> List[Tuple[str, str]]:
    """Return a deduplicated list of (url, category) targets for TinyFish."""
    targets: List[Tuple[str, str]] = []
    seen: set[str] = set()

    for raw in custom_urls:
        url = _normalize_url(raw)
        if url and url not in seen:
            seen.add(url)
            targets.append((url, "Custom"))

    active_categories = categories if categories else DEFAULT_CATEGORIES
    per_category_limit = 2 if len(active_categories) <= 2 else 1

    curated_added = 0
    for cat in active_categories:
        urls = CURATED_SOURCES.get(cat, [])
        for url in urls[:per_category_limit]:
            if curated_added >= max_curated:
                break
            if url not in seen:
                seen.add(url)
                targets.append((url, cat))
                curated_added += 1

    return targets
