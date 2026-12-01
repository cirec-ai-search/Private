from elasticsearch import AsyncElasticsearch
from app.core.config import settings

es: AsyncElasticsearch = None

ARTICLE_INDEX = "chemical_articles"

INDEX_MAPPING = {
    "mappings": {
        "properties": {
            "article_id":   {"type": "integer"},
            "title":        {"type": "text", "analyzer": "english"},
            "summary":      {"type": "text", "analyzer": "english"},
            "content":      {"type": "text", "analyzer": "english"},
            "category":     {"type": "keyword"},
            "tags":         {"type": "keyword"},
            "is_published": {"type": "boolean"},
            "created_at":   {"type": "date"},
        }
    },
    "settings": {
        "analysis": {
            "analyzer": {
                "english": {"type": "english"}
            }
        },
        "number_of_shards": 1,
        "number_of_replicas": 0
    }
}


async def init_elasticsearch():
    global es
    es = AsyncElasticsearch(hosts=[settings.ELASTICSEARCH_URL])

    exists = await es.indices.exists(index=ARTICLE_INDEX, ignore_unavailable=True)
    if not exists:
        await es.indices.create(index=ARTICLE_INDEX, body=INDEX_MAPPING)


async def index_article(article_id: int, title: str, summary: str, content: str,
                         category: str, tags: list, is_published: bool, created_at):
    await es.index(
        index=ARTICLE_INDEX,
        id=str(article_id),
        document={
            "article_id": article_id,
            "title": title,
            "summary": summary or "",
            "content": content,
            "category": category or "",
            "tags": tags or [],
            "is_published": is_published,
            "created_at": created_at.isoformat() if created_at else None,
        },
        refresh="wait_for"
    )


async def delete_article_from_index(article_id: int):
    await es.delete(index=ARTICLE_INDEX, id=str(article_id), ignore=[404])


async def keyword_search(query: str, size: int = 10) -> list:
    resp = await es.search(
        index=ARTICLE_INDEX,
        query={
            "bool": {
                "must": [{"term": {"is_published": True}}],
                "should": [
                    {"match": {"title":   {"query": query, "boost": 3}}},
                    {"match": {"summary": {"query": query, "boost": 2}}},
                    {"match": {"content": {"query": query, "boost": 1}}},
                    {"term":  {"tags":    query.lower()}},
                ],
                "minimum_should_match": 1,
            }
        },
        size=size,
        _source=["article_id", "title", "summary", "category"]
    )
    results = []
    for hit in resp["hits"]["hits"]:
        src = hit["_source"]
        results.append({
            "article_id": src["article_id"],
            "title": src["title"],
            "summary": src.get("summary"),
            "category": src.get("category"),
            "score": hit["_score"],
        })
    return results
