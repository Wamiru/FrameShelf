package main

import (
	"net/http"
	"net/http/httptest"
	"runtime"
	"strings"
	"syscall"
	"testing"
)

func TestAddressInUse(t *testing.T) {
	if !addressInUse(syscall.EADDRINUSE) {
		t.Fatal("address in use was not recognized")
	}
	if runtime.GOOS == "windows" && !addressInUse(syscall.Errno(10048)) {
		t.Fatal("Windows address in use was not recognized")
	}
}

func TestIdentifyRunningInstance(t *testing.T) {
	for _, test := range []struct {
		name, body, header string
		status             int
		want               bool
	}{
		{"current", "", "1", http.StatusOK, true},
		{"legacy", `<title>FrameShelf</title><script src="./app.mjs"></script><link href="./manifest.webmanifest">`, "", http.StatusOK, true},
		{"unrelated", `<title>FrameShelf</title>`, "", http.StatusOK, false},
		{"error", "", "1", http.StatusInternalServerError, false},
		{"redirect", "", "1", http.StatusFound, false},
	} {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set(instanceHeader, test.header)
				w.WriteHeader(test.status)
				_, _ = w.Write([]byte(test.body))
			}))
			defer server.Close()
			if got := isFrameShelfInstance(strings.TrimPrefix(server.URL, "http://")); got != test.want {
				t.Fatalf("identified = %v, want %v", got, test.want)
			}
		})
	}
}

func TestBundledFiles(t *testing.T) {
	for _, path := range []string{"/", "/app.mjs", "/discovery.mjs", "/media-store.mjs", "/manifest.webmanifest", "/assets/icon-192.png", "/media/quiet-orbit.mp4"} {
		request := httptest.NewRequest(http.MethodGet, path, nil)
		response := httptest.NewRecorder()
		appHandler().ServeHTTP(response, request)
		if response.Code != http.StatusOK {
			t.Errorf("%s returned %d", path, response.Code)
		}
	}
}

func TestRangeAndPrivateFiles(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/media/quiet-orbit.mp4", nil)
	request.Header.Set("Range", "bytes=0-9")
	response := httptest.NewRecorder()
	appHandler().ServeHTTP(response, request)
	if response.Code != http.StatusPartialContent || response.Body.Len() != 10 {
		t.Fatal("Invalid range response")
	}
	response = httptest.NewRecorder()
	appHandler().ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/go.mod", nil))
	if response.Code != http.StatusNotFound {
		t.Fatal("Private file was exposed")
	}
}
