import React, { useState } from 'react';

interface ArticleResult {
  id: string;
  text: string;
  score: number;
  metadata: Record<string, any>;
}

export default function ArticlesSearchDesk() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ArticleResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeArticle, setActiveArticle] = useState<ArticleResult | null>(null);

  const triggerSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    try {
      // Direct call routing targeting your clean 42-line backend endpoint
      const response = await fetch(`http://localhost:8000/api/articles/search?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      setResults(data);
      setActiveArticle(null);
    } catch (err) {
      console.error("Text database query failed:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '32px', maxWidth: '1400px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      {/* Header zone with clean, product-free naming layout */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '28px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
        <span style={{ fontSize: '28px', marginRight: '14px' }}>📰</span>
        <div>
          <h1 style={{ fontSize: '24px', color: '#0f172a', fontWeight: '700', margin: 0 }}>Russian Intelligence Market Desk</h1>
          <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '14px' }}>Isolated unstructured text archive repository maps</p>
        </div>
      </div>

      {/* Standalone Input bar completely stripping away year, month and value parameters */}
      <form onSubmit={triggerSearch} style={{ display: 'flex', gap: '16px', marginBottom: '32px' }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Crawl textual corporate documentation archive metrics (e.g., SIBUR expansion)..."
          style={{ flex: 1, padding: '14px 18px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '16px', outline: 'none' }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{ backgroundColor: '#00b37e', color: 'white', padding: '14px 32px', borderRadius: '8px', border: 'none', fontSize: '16px', fontWeight: '600', cursor: 'pointer', transition: 'background-color 0.2s' }}
        >
          {loading ? 'Querying...' : 'Query Archive'}
        </button>
      </form>

      {/* Grid view containing layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '450px 1fr', gap: '32px', alignItems: 'start' }}>
        
        {/* Left Hand side array list match entries tracking cards column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '700px', overflowY: 'auto', paddingRight: '8px' }}>
          {results.length === 0 && !loading && (
            <div style={{ padding: '32px', border: '1px dashed #cbd5e1', borderRadius: '12px', textAlign: 'center', color: '#94a3b8', backgroundColor: '#f8fafc' }}>
              No search terms queried yet. Provide a corporate term string above to target vector mappings.
            </div>
          )}

          {results.map((item) => (
            <div
              key={item.id}
              onClick={() => setActiveArticle(item)}
              style={{
                padding: '20px',
                borderRadius: '10px',
                border: activeArticle?.id === item.id ? '2px solid #00b37e' : '1px solid #e2e8f0',
                backgroundColor: 'white',
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                transition: 'all 0.2s'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontWeight: '600', fontSize: '14px', color: '#334155' }}>ID: {item.id}</span>
                <span style={{ fontSize: '12px', padding: '4px 10px', borderRadius: '20px', backgroundColor: '#e2f7f1', color: '#00875a', fontWeight: '600' }}>
                  Dist Score: {item.score}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '14px', color: '#475569', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: '1.5' }}>
                {item.text}
              </p>
            </div>
          ))}
        </div>

        {/* Right Hand side document viewing monitor pane */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '32px', backgroundColor: '#f8fafc', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)', minHeight: '400px' }}>
          {activeArticle ? (
            <div>
              <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '16px', marginBottom: '24px' }}>
                <h2 style={{ margin: '0 0 8px 0', fontSize: '18px', color: '#0f172a', fontWeight: '600' }}>Document Verification Transcript View</h2>
                {activeArticle.metadata?.title && (
                  <div style={{ fontSize: '14px', color: '#64748b', marginBottom: '4px' }}><strong>Title:</strong> {activeArticle.metadata.title}</div>
                )}
                <div style={{ fontSize: '14px', color: '#64748b' }}><strong>Source Target Chunk:</strong> {activeArticle.metadata?.source || 'Generic Data Stream Node'}</div>
              </div>
              
              <div style={{ fontSize: '16px', color: '#334155', lineHeight: '1.7', whiteSpace: 'pre-wrap', backgroundColor: 'white', padding: '24px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
                {activeArticle.text}
              </div>
            </div>
          ) : (
            <div style={{ color: '#94a3b8', textAlign: 'center', paddingTop: '120px' }}>
              Select an item sequence block from the tracking ledger layout column to display full text context insights.
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

