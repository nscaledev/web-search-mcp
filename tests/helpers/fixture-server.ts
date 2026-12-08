import http from 'node:http';
import type { AddressInfo } from 'node:net';

export const ARTICLE_MARKER = 'Quokkas are small marsupials found on Rottnest Island';

export const ARTICLE_HTML = `<!doctype html>
<html>
  <head>
    <title>Fixture article</title>
    <style>.hidden { display: none; }</style>
    <script>window.SCRIPT_MARKER_SHOULD_BE_STRIPPED = true;</script>
  </head>
  <body>
    <nav>Navigation links that are not the main content</nav>
    <main>
      <article>
        <h1>All about quokkas</h1>
        <p>${ARTICLE_MARKER}, off the coast of Western Australia.</p>
        <p>They are herbivorous and mainly nocturnal, and they are known for appearing to smile in photographs.</p>
        <p>The island population is protected, and visitors are not allowed to feed or handle the animals.</p>
      </article>
    </main>
    <footer>Footer text</footer>
  </body>
</html>`;

export const DUCKDUCKGO_HTML = `<!doctype html>
<html><body>
  <div class="result">
    <h2 class="result__title">
      <a href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fquokka-facts&amp;rut=abc">Quokka facts and habitat</a>
    </h2>
    <a class="result__snippet">Quokka facts: the quokka is a small marsupial living on Rottnest Island.</a>
  </div>
  <div class="result">
    <h2 class="result__title">
      <a href="https://example.org/quokka-diet">What do quokka animals eat?</a>
    </h2>
    <a class="result__snippet">The quokka diet consists of grasses and leaves.</a>
  </div>
  <div class="result">
    <h2 class="result__title"><a href="https://example.net/quokka-photos">Quokka photos</a></h2>
  </div>
</body></html>`;

export interface FixtureServer {
  baseUrl: string;
  close: () => Promise<void>;
}

/** Serves deterministic pages on 127.0.0.1 so tests never touch the internet. */
export async function startFixtureServer(): Promise<FixtureServer> {
  const server = http.createServer((req, res) => {
    switch (req.url) {
      case '/article':
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(ARTICLE_HTML);
        return;
      case '/thin':
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<html><body><p>Too short.</p></body></html>');
        return;
      default:
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

/** Silences the app's chatty console logging for the duration of a test file. */
export function silenceConsole(): () => void {
  const saved = { log: console.log, warn: console.warn, error: console.error };
  console.log = () => {};
  console.warn = () => {};
  console.error = () => {};
  return () => Object.assign(console, saved);
}
