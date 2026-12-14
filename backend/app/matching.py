import json
from math import isfinite, sqrt
from urllib.error import URLError
from urllib.request import Request, urlopen

from . import config

MIN_SIMILARITY = 0.45


class EmbeddingUnavailable(Exception):
    pass


def paper_text(paper):
    keywords = "; ".join(f"{keyword.zh} / {keyword.en}" for keyword in paper.keywords)
    return "\n".join(
        [
            "Instruct: Given an academic paper, retrieve expertise profiles suitable for peer review.",
            f"Query: {paper.title_zh} / {paper.title_en}",
            keywords,
            paper.abstract_zh[:800],
            paper.abstract_en[:800],
        ]
    )


def expert_text(expert):
    return "; ".join(f"{keyword.zh} / {keyword.en}" for keyword in expert.keywords)


def embed(texts):
    """Request local embeddings in batches, then normalize for cosine similarity."""
    vectors = []
    dimension = None
    try:
        for start in range(0, len(texts), 16):
            batch = texts[start : start + 16]
            request = Request(
                "http://127.0.0.1:11434/api/embed",
                data=json.dumps(
                    {"model": config.OLLAMA_EMBEDDING_MODEL, "input": batch}
                ).encode(),
                headers={"Content-Type": "application/json"},
            )
            with urlopen(request, timeout=30) as response:
                embeddings = json.load(response)["embeddings"]
            if not isinstance(embeddings, list) or len(embeddings) != len(batch):
                raise ValueError("Wrong number of embeddings")
            for vector in embeddings:
                if not isinstance(vector, list) or not vector:
                    raise ValueError("Empty embedding")
                if dimension is None:
                    dimension = len(vector)
                if len(vector) != dimension:
                    raise ValueError("Inconsistent embedding dimensions")
                norm = sqrt(sum(value * value for value in vector))
                if not isfinite(norm) or norm == 0:
                    raise ValueError("Invalid embedding norm")
                vectors.append([value / norm for value in vector])
    except (URLError, OSError, ValueError, TypeError, KeyError, OverflowError) as exc:
        raise EmbeddingUnavailable from exc
    return vectors


def cosine(left, right):
    return max(-1.0, min(1.0, sum(a * b for a, b in zip(left, right, strict=True))))
