import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { phoneMicPlugin } from './server/phoneMicPlugin';

interface YtSearchResult {
  videoId: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

function extractVideoRenderers(node: unknown, out: YtSearchResult[], seen: Set<string>): void {
  if (!node || typeof node !== 'object' || out.length >= 12) return;
  if (Array.isArray(node)) {
    for (const item of node) extractVideoRenderers(item, out, seen);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    const vr = obj.videoRenderer as Record<string, unknown>;
    const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const titleObj = vr.title as { runs?: { text?: string }[]; simpleText?: string } | undefined;
      const title =
        titleObj?.runs?.map((r) => r.text ?? '').join('') || titleObj?.simpleText || videoId;
      const ownerObj = vr.ownerText as { runs?: { text?: string }[] } | undefined;
      const channel = ownerObj?.runs?.[0]?.text || 'YouTube';
      const lenObj = vr.lengthText as { simpleText?: string } | undefined;
      const duration = lenObj?.simpleText || 'LIVE';
      const thumbObj = vr.thumbnail as { thumbnails?: { url?: string }[] } | undefined;
      const thumbnail =
        thumbObj?.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
      out.push({ videoId, title, channel, duration, thumbnail });
    }
    return;
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') extractVideoRenderers(val, out, seen);
  }
}

function youtubeSearchPlugin(): Plugin {
  return {
    name: 'mrt-youtube-karaoke-search',
    configureServer(server) {
      server.middlewares.use('/api/yt-search', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://localhost');
          const rawQ = (url.searchParams.get('q') ?? '').trim();
          if (!rawQ) {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ results: [] }));
            return;
          }
          const query = rawQ.toLowerCase().includes('karaoke') ? rawQ : `${rawQ} karaoke`;
          const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=vi&gl=VN`;

          const response = await fetch(ytUrl, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
            },
          });
          const html = await response.text();
          const match = html.match(/var ytInitialData\s*=\s*(\{.+?\});<\/script>/s);
          const results: YtSearchResult[] = [];
          if (match?.[1]) {
            const parsed = JSON.parse(match[1]);
            extractVideoRenderers(parsed, results, new Set<string>());
          }

          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ results }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              results: [],
              error: err instanceof Error ? err.message : 'Search failed',
            })
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), youtubeSearchPlugin(), phoneMicPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
