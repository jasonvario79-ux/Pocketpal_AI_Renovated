import type {SearchProvider, SearchHit, SearchOptions} from '../types';
import {hfUserAgent} from '../../../utils/hfUserAgent';
import {fetchJson, fetchJsonOrSse} from './http';

/** Keyless You.com MCP profile: you-search, you-extract, and you-discover. */
const YOU_FREE_MCP_URL = 'https://api.you.com/mcp/free';
/** Authenticated You.com Web Search API. */
const YOU_KEYED_URL = 'https://ydc-index.io/v1/search';

/** Attribution token appended to the app User-Agent, only on You.com requests. */
const YOU_UA_TOKEN = 'youdotcom-integration/a-ghorbani-pocketpal-ai';

export const YOU_FREE_LIMIT_MESSAGE =
  'You.com free search limit reached (100 searches a day). Add a You.com API key in Settings → Internet Search for higher limits.';
export const YOU_KEYED_LIMIT_MESSAGE =
  'You.com rate limit reached. Try again shortly.';

interface YouWebResult {
  title?: string;
  url?: string;
  description?: string;
  snippets?: string[];
  page_age?: string;
  contents?: {
    highlights?: string[];
  };
}

interface YouResponse {
  results?: {web?: YouWebResult[]};
}

interface YouMcpResponse {
  id?: string | number;
  error?: {message?: string};
  result?: {
    isError?: boolean;
    structuredContent?: unknown;
    content?: Array<{type?: string; text?: string}>;
  };
}

const resultToHit = (result: YouWebResult): SearchHit => ({
  title: result.title ?? '',
  url: result.url ?? '',
  snippet:
    result.description ||
    result.snippets?.[0] ||
    result.contents?.highlights?.[0] ||
    '',
  ...(result.page_age ? {publishedAt: result.page_age} : {}),
});

const parseMcpText = (text: string): SearchHit[] => {
  // Some MCP servers expose only text content instead of structuredContent.
  // Parse Markdown links as a conservative fallback; never invent a URL.
  const hits: SearchHit[] = [];
  const lines = text.split(/\r?\n/);
  const linkPattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  lines.forEach((line, index) => {
    let match: RegExpExecArray | null;
    while ((match = linkPattern.exec(line)) !== null) {
      const snippet = (lines[index + 1] ?? '')
        .replace(/^\s*(?:[-*•]|\d+[.)])?\s*/, '')
        .trim();
      hits.push({
        title: match[1].trim(),
        url: match[2],
        snippet,
      });
    }
    linkPattern.lastIndex = 0;
  });
  return hits;
};

const unwrapMcpSearch = (response: YouMcpResponse): YouResponse => {
  if (response.id !== 1) {
    throw new Error('unexpected MCP response id');
  }
  if (response.error) {
    throw new Error(response.error.message || 'You.com MCP search failed');
  }
  const result = response.result;
  if (!result || result.isError) {
    const message = result?.content?.find(
      item => item.type === 'text' && item.text,
    )?.text;
    throw new Error(message || 'You.com MCP search failed');
  }

  const structured = result.structuredContent;
  if (structured && typeof structured === 'object') {
    return structured as YouResponse;
  }

  const text = result.content
    ?.find(item => item.type === 'text' && item.text)
    ?.text?.trim();
  if (text) {
    try {
      return JSON.parse(text) as YouResponse;
    } catch {
      return {results: {web: parseMcpText(text)}};
    }
  }
  throw new Error('unexpected response');
};

export class YouProvider implements SearchProvider {
  readonly id = 'you' as const;

  constructor(private getKey: () => string) {}

  async search(
    query: string,
    opts: SearchOptions,
    signal?: AbortSignal,
  ): Promise<SearchHit[]> {
    const key = (this.getKey() ?? '').trim();
    const count = Math.max(1, Math.min(50, Math.round(opts.maxResults)));
    const headers: Record<string, string> = {
      Accept: key ? 'application/json' : 'application/json, text/event-stream',
      'User-Agent': hfUserAgent() + ' ' + YOU_UA_TOKEN,
    };

    let data: YouResponse;
    try {
      if (key) {
        headers['X-API-Key'] = key;
        headers['Content-Type'] = 'application/json';
        data = await fetchJson<YouResponse>(
          YOU_KEYED_URL,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({query, count}),
            signal,
          },
          {retryOn429: true, timeoutMs: 20000},
        );
      } else {
        headers['Content-Type'] = 'application/json';
        headers['MCP-Protocol-Version'] = '2026-07-28';
        headers['Mcp-Method'] = 'tools/call';
        headers['Mcp-Name'] = 'you-search';
        const response = await fetchJsonOrSse<YouMcpResponse>(
          YOU_FREE_MCP_URL,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: {
                name: 'you-search',
                arguments: {query, count},
                _meta: {
                  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
                  'io.modelcontextprotocol/clientInfo': {
                    name: 'pocketpal-lite',
                    version: '1.25.1',
                  },
                  'io.modelcontextprotocol/clientCapabilities': {},
                },
              },
            }),
            signal,
          },
          {
            retryOn429: true,
            timeoutMs: 20000,
            expectedJsonRpcId: 1,
          },
        );
        data = unwrapMcpSearch(response);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/\b429\b|rate.?limit|too many requests/i.test(message)) {
        throw new Error(key ? YOU_KEYED_LIMIT_MESSAGE : YOU_FREE_LIMIT_MESSAGE);
      }
      throw error;
    }

    const results = data?.results;
    if (!results || typeof results !== 'object') {
      throw new Error('unexpected response');
    }
    const web = results.web ?? [];
    if (!Array.isArray(web)) {
      throw new Error('unexpected response');
    }
    return web.map(resultToHit);
  }
}
