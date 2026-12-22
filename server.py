#!/usr/bin/env python3
"""Mini serveur local pour le générateur de donjon DCC.

Sert le dossier du projet sur http://127.0.0.1:<port>/ et ouvre index.html
dans le navigateur par défaut. Usage : python server.py [port] [--no-browser]
"""

import errno
import http.server
import os
import sys
import threading
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_PORT = 8000
MAX_PORT_TRIES = 20


class Handler(http.server.SimpleHTTPRequestHandler):
    # MIME types explicites : sur Windows, le registre peut associer .js à
    # text/plain, ce qui empêche le chargement des modules ES.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".woff2": "font/woff2",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def create_server(start_port):
    handler = Handler
    last_error = None
    for port in range(start_port, start_port + MAX_PORT_TRIES):
        try:
            return http.server.ThreadingHTTPServer(("127.0.0.1", port), handler), port
        except OSError as exc:
            last_error = exc
            if exc.errno in (errno.EADDRINUSE, errno.EACCES, 10048, 10013):
                continue
            raise
    raise last_error


def main():
    args = sys.argv[1:]
    no_browser = "--no-browser" in args
    args = [a for a in args if a != "--no-browser"]

    port = DEFAULT_PORT
    if args:
        try:
            port = int(args[0])
            if not (1 <= port <= 65535):
                raise ValueError
        except ValueError:
            print(f"Port invalide : {args[0]}")
            return 1

    os.chdir(ROOT)

    try:
        httpd, actual_port = create_server(port)
    except OSError as exc:
        print(f"Impossible de démarrer le serveur : {exc}")
        return 1

    url = f"http://127.0.0.1:{actual_port}/index.html"
    if actual_port != port:
        print(f"Le port {port} est occupé, utilisation du port {actual_port}.")

    print("=" * 58)
    print("  Générateur de donjon DCC — serveur local")
    print(f"  Page     : {url}")
    print(f"  Dossier  : {ROOT}")
    print("  Arrêt    : Ctrl+C dans cette fenêtre")
    print("=" * 58)

    if not no_browser:
        timer = threading.Timer(0.4, lambda: webbrowser.open(url))
        timer.daemon = True
        timer.start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServeur arrêté.")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
