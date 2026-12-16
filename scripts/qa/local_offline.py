"""Production web fixtures for the repaired date and review flows; no external network."""
import contextlib
import mimetypes
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

VIEWPORT = {"width": 390, "height": 844}


class LocalFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


@contextlib.contextmanager
def serve(build):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(LocalFiles, directory=build))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f'http://127.0.0.1:{server.server_port}/'
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def context(browser):
    return browser.new_context(viewport=VIEWPORT, is_mobile=True, has_touch=True, locale="ru-RU",
                               timezone_id="Europe/Moscow", service_workers="block")


def offline_assets(ctx, base, root):
    root = root.resolve()

    def handle(route):
        url = urlsplit(route.request.url)
        path = (root / unquote(url.path).lstrip('/')).resolve()
        if path == root:
            path = root / 'index.html'
        if url.netloc != urlsplit(base).netloc or not path.is_relative_to(root) or not path.is_file():
            route.abort()
        else:
            route.fulfill(path=path, content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream',
                          headers={"Cache-Control": "no-store"})

    ctx.route('**/*', handle)
    ctx.set_offline(True)
