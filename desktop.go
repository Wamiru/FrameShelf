package main

import (
	"bytes"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os/exec"
	"runtime"
	"syscall"
	"time"
)

//go:embed index.html app.mjs library.mjs discovery.mjs media-store.mjs style.css sw.js manifest.webmanifest assets media
var bundled embed.FS

const instanceHeader = "X-FrameShelf-Instance"

func addressInUse(err error) bool {
	// Windows reports WSAEADDRINUSE (10048) for a failed socket bind.
	return errors.Is(err, syscall.EADDRINUSE) ||
		(runtime.GOOS == "windows" && errors.Is(err, syscall.Errno(10048)))
}

// Older FrameShelf versions identify themselves through their bundled page.
func isFrameShelfInstance(address string) bool {
	client := &http.Client{
		Timeout:       time.Second,
		Transport:     &http.Transport{DisableKeepAlives: true},
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse },
	}
	response, err := client.Get("http://" + address + "/")
	if err != nil {
		return false
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return false
	}
	if response.Header.Get(instanceHeader) == "1" {
		return true
	}
	page, err := io.ReadAll(io.LimitReader(response.Body, 32<<10))
	return err == nil && bytes.Contains(page, []byte("<title>FrameShelf</title>")) &&
		bytes.Contains(page, []byte(`src="./app.mjs"`)) && bytes.Contains(page, []byte(`href="./manifest.webmanifest"`))
}

func appHandler() http.Handler {
	files := http.FileServer(http.FS(bundled))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := r.URL.Path
		if name == "/" {
			name = "/index.html"
		}
		if !fs.ValidPath(name[1:]) {
			http.NotFound(w, r)
			return
		}
		if _, err := fs.Stat(bundled, name[1:]); err != nil {
			http.NotFound(w, r)
			return
		}
		if len(name) >= 4 && name[len(name)-4:] == ".mjs" {
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		}
		if name == "/manifest.webmanifest" {
			w.Header().Set("Content-Type", "application/manifest+json")
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		files.ServeHTTP(w, r)
	})
}

func openBrowser(url string) {
	var command *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		command = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		command = exec.Command("open", url)
	default:
		command = exec.Command("xdg-open", url)
	}
	if err := command.Start(); err != nil {
		log.Printf("Open %s in your browser: %v", url, err)
		return
	}
	go func() { _ = command.Wait() }()
}

func main() {
	port := flag.Int("port", 4174, "local port")
	noOpen := flag.Bool("no-open", false, "do not open the browser")
	flag.Parse()
	if *port < 1 || *port > 65535 {
		log.Fatal("Port must be between 1 and 65535")
	}
	address := fmt.Sprintf("127.0.0.1:%d", *port)
	url := "http://" + address + "/"
	listener, err := net.Listen("tcp", address)
	if err != nil {
		if addressInUse(err) {
			if isFrameShelfInstance(address) {
				log.Printf("FrameShelf is already running at %s", url)
				if !*noOpen {
					openBrowser(url)
				}
				return
			}
			err = fmt.Errorf("port %d is in use by another program. Start FrameShelf with -port <number> to choose another port: %w", *port, err)
		}
		if !*noOpen {
			showLaunchError(err.Error())
		}
		log.Fatal(err)
	}
	log.Printf("FrameShelf is available at %s. Keep this window open while using it.", url)
	if !*noOpen {
		openBrowser(url)
	}
	// Restrict Host to the loopback address to prevent DNS rebinding.
	handler := appHandler()
	server := &http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address {
			http.Error(w, "Invalid host", http.StatusForbidden)
			return
		}
		w.Header().Set(instanceHeader, "1")
		handler.ServeHTTP(w, r)
	})}
	log.Fatal(server.Serve(listener))
}
