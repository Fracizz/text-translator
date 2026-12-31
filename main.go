package main

import (
	"io/fs"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path"
	"strings"
	"time"
)

func proxy(endpoint string) http.Handler {
	upstream, err := url.Parse("https://opencode.ai" + endpoint)
	if err != nil {
		log.Fatal(err)
	}
	relay := &httputil.ReverseProxy{Rewrite: func(p *httputil.ProxyRequest) {
		u := *upstream
		p.Out.URL = &u
		p.Out.Host = u.Host
		p.Out.Header = make(http.Header)
		for _, k := range []string{"Authorization", "Content-Type", "X-Opencode-Session", "Accept"} {
			if v := p.In.Header.Get(k); v != "" {
				p.Out.Header.Set(k, v)
			}
		}
		p.Out.Header.Set("User-Agent", "text-translator/1.1.0")
	}}
	return relay
}

func main() {
	http.Handle("POST /api/opencodeGo", proxy("/inference/go/openai/v1/chat/completions"))
	http.Handle("GET /api/models", proxy("/console/api/v1/models"))
	files := os.DirFS("web")
	http.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		name := strings.Trim(path.Clean(r.URL.Path), "/")
		if name == "" || name == "zh" {
			name = "index.html"
		} else if path.Ext(name) == "" {
			if _, e := fs.Stat(files, name+".html"); e == nil {
				name += ".html"
			} else {
				name += "/index.html"
			}
		}
		http.ServeFileFS(w, r, files, name)
	})
	_, certErr := os.Stat("tls/server.crt")
	_, keyErr := os.Stat("tls/server.key")
	if !os.IsNotExist(certErr) || !os.IsNotExist(keyErr) {
		go func() {
			s := http.Server{Addr: ":8443", ReadHeaderTimeout: 15 * time.Second}
			log.Fatal(s.ListenAndServeTLS("tls/server.crt", "tls/server.key"))
		}()
	}
	s := http.Server{Addr: ":8080", ReadHeaderTimeout: 15 * time.Second}
	log.Fatal(s.ListenAndServe())
}
